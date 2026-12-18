import { MASTERY_PCT, ROUND_SIZE, subjectById } from "./content";
import { sample, shuffle, staticQ, todayISO } from "./rand";
import type { Kid, LevelDef, Question, SkillStat, SubjectId, SubjectProgress, UnitDef } from "./types";

/* ───────────────── how one skill is going ───────────────── */

export type SkillState = "mastered" | "developing" | "struggling" | "untouched";

/** how many first-attempt results we keep per skill */
export const RECENT_WINDOW = 12;
/** below this share correct, a skill counts as not landing yet */
const STRUGGLE_PCT = 0.5;
/** ...but only once there is enough evidence to say so */
const STRUGGLE_MIN = 4;

export const skillAccuracy = (st?: SkillStat): number | null =>
  st && st.recent.length ? st.recent.filter(Boolean).length / st.recent.length : null;

/**
 * One of four plain-language states, which is what the parent portal shows:
 * not started, worked on but not landing, starting to get it, or mastered.
 *
 * Struggling deliberately outranks mastered. A skill that was mastered months
 * ago and is now being missed should come back round, not sit behind a tick.
 */
export function skillState(prog: SubjectProgress, key: string): SkillState {
  const st = prog.skills?.[key];
  if (!st || st.seen === 0) return "untouched";
  const acc = skillAccuracy(st) ?? 0;
  if (st.recent.length >= STRUGGLE_MIN && acc < STRUGGLE_PCT) return "struggling";
  if (prog.mastered.includes(key)) return "mastered";
  return "developing";
}

/** A struggling skill gets its concept lesson again before more practice. */
export const needsReteach = (prog: SubjectProgress, key: string): boolean =>
  skillState(prog, key) === "struggling";

export const SKILL_STATE_LABEL: Record<SkillState, string> = {
  mastered: "Mastered",
  developing: "Starting to get it",
  struggling: "Needs more practice",
  untouched: "Not started",
};

export const unitKey = (level: number, unitId: string) => `L${level}:${unitId}`;

export function levelOf(subject: SubjectId, n: number): LevelDef {
  const levels = subjectById(subject).levels;
  return levels[Math.min(Math.max(n, 1), levels.length) - 1];
}

export function maxLevel(subject: SubjectId): number {
  return subjectById(subject).levels.length;
}

/**
 * What to work on next at the kid's current level.
 *
 * A skill they are getting wrong comes back BEFORE anything new, with
 * `reteach` set so the session shows the concept lesson again. Otherwise it is
 * the next unmastered unit, and null once the level is complete.
 */
export function nextUnit(
  kid: Kid,
  subject: SubjectId
): { unit: UnitDef; level: number; reteach: boolean } | null {
  const prog = kid.subjects[subject];
  const lvl = levelOf(subject, prog.level);
  const slipping = lvl.units.find((u) => skillState(prog, unitKey(lvl.n, u.id)) === "struggling");
  if (slipping) return { unit: slipping, level: lvl.n, reteach: true };
  const unit = lvl.units.find((u) => !prog.mastered.includes(unitKey(lvl.n, u.id)));
  if (unit) return { unit, level: lvl.n, reteach: false };
  return null;
}

/** Which block (unit) of the current level they are on, 1-based. */
export function blockInLevel(kid: Kid, subject: SubjectId): { block: number; of: number } {
  const prog = kid.subjects[subject];
  const lvl = levelOf(subject, prog.level);
  const done = lvl.units.filter((u) => prog.mastered.includes(unitKey(lvl.n, u.id))).length;
  return { block: Math.min(done + 1, lvl.units.length), of: lvl.units.length };
}

/** How far through the whole subject (all levels' units) the kid is, 0..1 */
export function subjectCompletion(kid: Kid, subject: SubjectId): number {
  const levels = subjectById(subject).levels;
  const total = levels.reduce((n, l) => n + l.units.length, 0);
  return kid.subjects[subject].mastered.length / total;
}

/**
 * Generate a full round for a unit, pitched at how that skill is actually
 * going. A struggling skill starts well back and climbs gently, so the child
 * gets a run of wins before it asks anything hard again; a mastered one starts
 * high. The aim throughout is the ~80-85% success zone.
 */
export function buildRound(
  unit: UnitDef,
  masteredBefore: boolean,
  state: SkillState = "untouched"
): Question[] {
  const difficulty =
    state === "struggling" ? 0.15 : masteredBefore ? 0.8 : state === "developing" ? 0.35 : 0.45;
  const ramp = state === "struggling" ? 0.2 : 0.4;
  const qs: Question[] = [];
  if (unit.gen) {
    for (let i = 0; i < ROUND_SIZE; i++) {
      qs.push(unit.gen(Math.min(1, difficulty + (i / ROUND_SIZE) * ramp)));
    }
    return qs;
  }
  const bank = unit.bank ?? [];
  const picked = [...sample(bank, Math.min(bank.length, ROUND_SIZE))];
  while (picked.length < ROUND_SIZE && bank.length > 0) {
    picked.push(...sample(bank, Math.min(bank.length, ROUND_SIZE - picked.length)));
  }
  return picked.slice(0, ROUND_SIZE).map(staticQ);
}

/** Units due for spaced review today. */
export function dueReviews(kid: Kid, subject: SubjectId): string[] {
  const prog = kid.subjects[subject];
  const today = todayISO();
  return Object.entries(prog.review)
    .filter(([, r]) => r.due <= today)
    .map(([k]) => k);
}

export function totalDueReviews(kid: Kid): number {
  return (Object.keys(kid.subjects) as SubjectId[]).reduce(
    (n, s) => n + dueReviews(kid, s).length,
    0
  );
}

/** Build a mixed review round from due units. */
export function buildReviewRound(
  kid: Kid,
  subject: SubjectId
): { questions: Question[]; units: string[]; questionUnits: string[] } {
  const due = dueReviews(kid, subject);
  const subjectDef = subjectById(subject);
  const units: { unit: UnitDef; key: string }[] = [];
  for (const key of due) {
    const [lStr, uid] = key.split(":");
    const lvl = subjectDef.levels[parseInt(lStr.slice(1)) - 1];
    const u = lvl?.units.find((x) => x.id === uid);
    if (u) units.push({ unit: u, key });
  }
  if (units.length === 0) return { questions: [], units: [], questionUnits: [] };
  // keep each question paired with the skill it came from, so a review round
  // credits the right skills rather than smearing one score across all of them
  const paired: { q: Question; key: string }[] = [];
  let i = 0;
  while (paired.length < ROUND_SIZE) {
    const { unit: u, key } = units[i % units.length];
    if (u.gen) paired.push({ q: u.gen(0.7), key });
    else if (u.bank && u.bank.length)
      paired.push({ q: staticQ(u.bank[Math.floor(Math.random() * u.bank.length)]), key });
    i++;
    if (i > 100) break;
  }
  const picked = shuffle(paired).slice(0, ROUND_SIZE);
  return {
    questions: picked.map((p) => p.q),
    units: due,
    questionUnits: picked.map((p) => p.key),
  };
}

/** Placement ladder: 2 questions per level, climbing until they miss. */
export function buildPlacement(subject: SubjectId): { questions: Question[]; levels: number[] } {
  const def = subjectById(subject);
  const questions: Question[] = [];
  const levels: number[] = [];
  for (const lvl of def.levels) {
    for (let i = 0; i < 2; i++) {
      const u = lvl.units[i % lvl.units.length];
      const q = u.gen ? u.gen(0.5) : u.bank && u.bank.length ? staticQ(u.bank[Math.floor(Math.random() * u.bank.length)]) : null;
      if (q) {
        questions.push(q);
        levels.push(lvl.n);
      }
    }
  }
  return { questions, levels };
}

/**
 * Score a placement run: highest level where the kid got both questions right,
 * plus one if they did well above. Returns 1..maxLevel.
 */
export function scorePlacement(subject: SubjectId, levels: number[], correct: boolean[]): number {
  let placed = 1;
  const byLevel = new Map<number, boolean[]>();
  levels.forEach((l, i) => {
    byLevel.set(l, [...(byLevel.get(l) ?? []), correct[i]]);
  });
  for (const [lvl, results] of [...byLevel.entries()].sort((a, b) => a[0] - b[0])) {
    const right = results.filter(Boolean).length;
    if (right === results.length) placed = lvl;
    else if (right >= results.length / 2 && placed === lvl - 1) placed = lvl;
    else break;
  }
  return Math.min(placed, maxLevel(subject));
}

/** Age → starting level guess (before placement): K≈5yo → L1 … 10yo → L6 */
export function guessLevelFromAge(born?: number): number {
  if (!born) return 1;
  const age = new Date().getFullYear() - born;
  return Math.min(6, Math.max(1, age - 4));
}

export const isMastery = (correct: number, total: number) =>
  total > 0 && correct / total >= MASTERY_PCT;

/**
 * Suggested plan for today's blocks. Math and reading run every day (Alpha's
 * core); the remaining slots rotate through the other subjects by day of week
 * so every subject comes around regularly.
 */
export function todaysPlan(kid: Kid, blocks: number): SubjectId[] {
  const daily: SubjectId[] = ["math", "reading"];
  const rotating: SubjectId[] = ["spanish", "science", "history", "geography", "music"];
  const day = new Date().getDay();
  const spun = [...rotating.slice(day % rotating.length), ...rotating.slice(0, day % rotating.length)];
  return [...daily, ...spun].slice(0, Math.max(blocks, daily.length));
}

export function accuracyLastNDays(prog: SubjectProgress, days: number): number | null {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cut = cutoff.toISOString().slice(0, 10);
  const rounds = prog.history.filter((r) => r.date >= cut);
  const total = rounds.reduce((n, r) => n + r.total, 0);
  if (!total) return null;
  return rounds.reduce((n, r) => n + r.correct, 0) / total;
}
