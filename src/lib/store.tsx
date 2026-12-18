import React, { createContext, useContext, useEffect, useReducer } from "react";
import type {
  AppState,
  CourseBookId,
  FluencyProgress,
  Kid,
  Redemption,
  Reward,
  RoundResult,
  SpellingProgress,
  SubjectId,
} from "./types";
import { PASSES_NEEDED } from "./content/spelling/lists";

/** three timed reads of the same story per day — that is the fluency routine */
export const READS_PER_DAY = 3;
import { migrateBuddy } from "./buddy";
import { SUBJECTS } from "./content";
import { addDays, todayISO, uid } from "./rand";
import { RECENT_WINDOW, isMastery } from "./engine";

const KEY = "spark-academy-v1";

export const KID_THEMES = [
  { emoji: "🦄", color: "#ec4899" },
  { emoji: "🦋", color: "#8b5cf6" },
  { emoji: "🌟", color: "#f59e0b" },
  { emoji: "🐬", color: "#06b6d4" },
  { emoji: "🌈", color: "#10b981" },
  { emoji: "🍓", color: "#ef4444" },
];

export function newKid(name: string, born: number | undefined, idx: number): Kid {
  const theme = KID_THEMES[idx % KID_THEMES.length];
  const subjects = {} as Kid["subjects"];
  for (const s of SUBJECTS) {
    subjects[s.id] = { level: 1, placed: false, mastered: [], review: {}, history: [] };
  }
  return {
    id: uid(),
    name,
    emoji: theme.emoji,
    color: theme.color,
    born,
    bucks: 0,
    ledger: [],
    streak: { count: 0, last: "" },
    subjects,
    days: {},
    redemptions: [],
    workshops: [],
  };
}

const DEFAULT_REWARDS: Reward[] = [
  { id: "r1", label: "Pick what's for dinner", emoji: "🍝", cost: 60 },
  { id: "r2", label: "Stay up 30 minutes late", emoji: "🌙", cost: 75 },
  { id: "r3", label: "Ice cream trip", emoji: "🍦", cost: 100 },
  { id: "r4", label: "Movie night (your pick!)", emoji: "🎬", cost: 150 },
  { id: "r5", label: "$5 spending money", emoji: "💵", cost: 250 },
  { id: "r6", label: "Special day out with Mom or Dad", emoji: "🎡", cost: 400 },
];

const initialState: AppState = {
  version: 1,
  kids: [],
  settings: { blockMinutes: 15, blocksPerDay: 4, pin: null, rewards: DEFAULT_REWARDS },
};

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initialState;
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed.kids) return initialState;
    // ensure any newly added subjects exist on old saves
    for (const kid of parsed.kids) {
      for (const s of SUBJECTS) {
        if (!kid.subjects[s.id]) {
          kid.subjects[s.id] = { level: 1, placed: false, mastered: [], review: {}, history: [] };
        }
      }
      kid.buddy = migrateBuddy(kid.buddy);
    }
    return parsed;
  } catch {
    return initialState;
  }
}

// ---------- Actions ----------

export type Action =
  | { type: "ADD_KID"; name: string; born?: number }
  | { type: "RENAME_KID"; kidId: string; name: string }
  | { type: "REMOVE_KID"; kidId: string }
  | { type: "SET_SETTINGS"; patch: Partial<AppState["settings"]> }
  | { type: "ADD_REWARD"; reward: Reward }
  | { type: "REMOVE_REWARD"; rewardId: string }
  | { type: "SET_PLACED"; kidId: string; subject: SubjectId; level: number }
  | { type: "LESSON_DONE"; kidId: string; subject: SubjectId; unitKey: string }
  | { type: "SET_BUDDY"; kidId: string; buddy: NonNullable<Kid["buddy"]> }
  | { type: "COURSE_PLACE"; kidId: string; book: CourseBookId; lesson: number }
  | { type: "COURSE_GOTO"; kidId: string; book: CourseBookId; lesson: number }
  | { type: "COURSE_LESSON_DONE"; kidId: string; book: CourseBookId; lesson: number }
  | { type: "FLUENCY_READ"; kidId: string; grade: string; week: number; ms: number; words: number; lastWeek: boolean; nextGrade: string | null }
  | { type: "FLUENCY_GOTO"; kidId: string; grade: string; week: number }
  | { type: "FLUENCY_PLACE"; kidId: string; grade: string; week: number }
  | { type: "SPELLING_RUN"; kidId: string; list: number; correct: number; total: number; missed: string[] }
  | { type: "SPELLING_GOTO"; kidId: string; list: number }
  | {
      type: "ROUND_DONE";
      kidId: string;
      subject: SubjectId;
      unitKey: string; // "L2:animals" | "review" | "placement"
      correct: number;
      total: number;
      minutes: number;
      mode: "learn" | "review" | "placement";
      reviewedUnits?: string[];
      avgMs?: number;
      /** first-attempt tallies per skill, so each skill gets its own record */
      perSkill?: Record<string, { seen: number; correct: number; results: boolean[] }>;
    }
  | { type: "REDEEM"; kidId: string; rewardId: string }
  | { type: "RESOLVE_REDEMPTION"; kidId: string; redemptionId: string; approve: boolean }
  | { type: "WORKSHOP_DONE"; kidId: string; workshopId: string; bucks: number; title: string }
  | { type: "WORKSHOP_APPROVE"; kidId: string; workshopId: string; bucks: number; title: string }
  | { type: "RESET_ALL" };

function updateKid(state: AppState, kidId: string, fn: (k: Kid) => Kid): AppState {
  return { ...state, kids: state.kids.map((k) => (k.id === kidId ? fn(k) : k)) };
}

function earn(kid: Kid, amount: number, label: string): Kid {
  if (amount === 0) return kid;
  return {
    ...kid,
    bucks: kid.bucks + amount,
    ledger: [{ date: todayISO(), label, amount }, ...kid.ledger].slice(0, 200),
  };
}

function bumpStreak(kid: Kid): Kid {
  const today = todayISO();
  if (kid.streak.last === today) return kid;
  const yesterday = addDays(today, -1);
  const count = kid.streak.last === yesterday ? kid.streak.count + 1 : 1;
  let k = { ...kid, streak: { count, last: today } };
  if (count > 0 && count % 5 === 0) {
    k = earn(k, 25, `🔥 ${count}-day streak bonus!`);
  }
  return k;
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "ADD_KID":
      return { ...state, kids: [...state.kids, newKid(action.name, action.born, state.kids.length)] };
    case "RENAME_KID":
      return updateKid(state, action.kidId, (k) => ({ ...k, name: action.name }));
    case "REMOVE_KID":
      return { ...state, kids: state.kids.filter((k) => k.id !== action.kidId) };
    case "SET_SETTINGS":
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case "ADD_REWARD":
      return { ...state, settings: { ...state.settings, rewards: [...state.settings.rewards, action.reward] } };
    case "REMOVE_REWARD":
      return {
        ...state,
        settings: { ...state.settings, rewards: state.settings.rewards.filter((r) => r.id !== action.rewardId) },
      };
    case "SET_PLACED":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        subjects: {
          ...k.subjects,
          [action.subject]: { ...k.subjects[action.subject], placed: true, level: action.level },
        },
      }));
    case "LESSON_DONE":
      return updateKid(state, action.kidId, (k) => {
        const prog = k.subjects[action.subject];
        const lessons = prog.lessons ?? [];
        if (lessons.includes(action.unitKey)) return k;
        return {
          ...k,
          subjects: {
            ...k.subjects,
            [action.subject]: { ...prog, lessons: [...lessons, action.unitKey] },
          },
        };
      });
    case "SET_BUDDY":
      return updateKid(state, action.kidId, (k) => ({ ...k, buddy: action.buddy }));
    case "COURSE_PLACE":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        course: {
          book: action.book,
          lesson: action.lesson,
          // everything before the placement lesson counts as already known
          done: k.course?.done ?? [],
          placed: true,
        },
      }));
    case "COURSE_GOTO":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        course: {
          book: action.book,
          lesson: action.lesson,
          done: k.course?.done ?? [],
          placed: k.course?.placed ?? false,
        },
      }));
    case "COURSE_LESSON_DONE":
      return updateKid(state, action.kidId, (k) => {
        const key = `${action.book}:${action.lesson}`;
        const done = k.course?.done ?? [];
        return {
          ...k,
          course: {
            book: action.book,
            // only advance if they finished the lesson they were on; replaying
            // an earlier lesson must not drag them backwards
            lesson:
              action.lesson >= (k.course?.lesson ?? 1) ? action.lesson + 1 : k.course?.lesson ?? 1,
            done: done.includes(key) ? done : [...done, key],
            placed: k.course?.placed ?? true,
          },
        };
      });
    case "FLUENCY_READ":
      return updateKid(state, action.kidId, (k) => {
        const today = todayISO();
        const f: FluencyProgress =
          k.fluency ?? { grade: action.grade, week: action.week, days: {}, done: [], bestWcpm: 0, placed: true };
        const wcpm = action.ms > 0 ? Math.round((action.words / (action.ms / 60000)) * 10) / 10 : 0;
        const todays = [
          ...(f.days[today] ?? []),
          { grade: action.grade, week: action.week, ms: action.ms, wcpm, at: new Date().toISOString() },
        ];
        const reads = todays.filter((a) => a.grade === action.grade && a.week === action.week).length;
        const finished = reads >= READS_PER_DAY;
        const key = `${action.grade}:${action.week}`;
        const done = finished && !f.done.includes(key) ? [...f.done, key] : f.done;

        // only move forward — re-reading an earlier passage must not pull them back
        let grade = f.grade;
        let week = f.week;
        if (finished && action.grade === f.grade && action.week >= f.week) {
          if (action.lastWeek && action.nextGrade) {
            grade = action.nextGrade;
            week = 1;
          } else if (!action.lastWeek) {
            week = action.week + 1;
          }
        }
        return {
          ...k,
          fluency: { grade, week, days: { ...f.days, [today]: todays }, done, bestWcpm: Math.max(f.bestWcpm, wcpm), placed: true },
        };
      });
    case "FLUENCY_GOTO":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        fluency: {
          ...(k.fluency ?? { days: {}, done: [], bestWcpm: 0, placed: true }),
          grade: action.grade,
          week: action.week,
        } as FluencyProgress,
      }));
    case "FLUENCY_PLACE":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        fluency: {
          days: k.fluency?.days ?? {},
          done: k.fluency?.done ?? [],
          bestWcpm: k.fluency?.bestWcpm ?? 0,
          grade: action.grade,
          week: action.week,
          placed: true,
        },
      }));
    case "SPELLING_RUN":
      return updateKid(state, action.kidId, (k) => {
        const sp: SpellingProgress = k.spelling ?? { list: 1, passes: {}, passed: [], history: [] };
        const perfect = action.correct === action.total;
        const prior = sp.passes[action.list] ?? 0;
        const passes = perfect ? prior + 1 : prior;
        const nowPassed = passes >= PASSES_NEEDED && !sp.passed.includes(action.list);
        return {
          ...k,
          spelling: {
            // a passed list unlocks the next week; replaying an old list cannot
            // drag them backwards
            list: nowPassed && action.list >= sp.list ? action.list + 1 : sp.list,
            passes: { ...sp.passes, [action.list]: passes },
            passed: nowPassed ? [...sp.passed, action.list] : sp.passed,
            history: [
              { date: todayISO(), list: action.list, correct: action.correct, total: action.total, perfect, missed: action.missed },
              ...sp.history,
            ].slice(0, 300),
          },
        };
      });
    case "SPELLING_GOTO":
      return updateKid(state, action.kidId, (k) => ({
        ...k,
        spelling: { ...(k.spelling ?? { passes: {}, passed: [], history: [] }), list: action.list } as SpellingProgress,
      }));
    case "ROUND_DONE": {
      return updateKid(state, action.kidId, (kid) => {
        const prog = kid.subjects[action.subject];
        const mastered = isMastery(action.correct, action.total);
        const result: RoundResult = {
          date: todayISO(),
          subject: action.subject,
          unitKey: action.unitKey,
          correct: action.correct,
          total: action.total,
          mastered,
          minutes: action.minutes,
          mode: action.mode,
          avgMs: action.avgMs,
        };
        let newProg = { ...prog, history: [...prog.history, result].slice(-500) };

        // fold this round's first-attempt results into each skill's own record
        if (action.perSkill) {
          const skills = { ...(newProg.skills ?? {}) };
          for (const [key, got] of Object.entries(action.perSkill)) {
            const prev = skills[key] ?? { seen: 0, correct: 0, recent: [], lastWorked: todayISO() };
            skills[key] = {
              seen: prev.seen + got.seen,
              correct: prev.correct + got.correct,
              recent: [...prev.recent, ...got.results].slice(-RECENT_WINDOW),
              lastWorked: todayISO(),
            };
          }
          newProg = { ...newProg, skills };
        }

        let bucksEarned = action.correct; // 1 buck per correct answer
        let label = `${action.subject}: ${action.correct}/${action.total} correct`;

        if (action.mode === "learn" && mastered && action.unitKey !== "review") {
          if (!newProg.mastered.includes(action.unitKey)) {
            newProg = {
              ...newProg,
              mastered: [...newProg.mastered, action.unitKey],
              review: {
                ...newProg.review,
                [action.unitKey]: { due: addDays(todayISO(), 2), interval: 2 },
              },
            };
            bucksEarned += 10;
            label = `⭐ Mastered a ${action.subject} unit! +10 bonus`;
          }
          // level up when all units at this level are mastered
          const lvlUnits = (SUBJECTS.find((s) => s.id === action.subject)!.levels[newProg.level - 1] ?? { units: [] }).units;
          const allDone = lvlUnits.every((u) => newProg.mastered.includes(`L${newProg.level}:${u.id}`));
          const maxLvl = SUBJECTS.find((s) => s.id === action.subject)!.levels.length;
          if (allDone && newProg.level < maxLvl) {
            newProg = { ...newProg, level: newProg.level + 1 };
            bucksEarned += 25;
            label = `🎉 LEVEL UP in ${action.subject}! +25 bonus`;
          }
        }

        if (action.mode === "review" && action.reviewedUnits) {
          const pass = action.total > 0 && action.correct / action.total >= 0.8;
          const review = { ...newProg.review };
          for (const uk of action.reviewedUnits) {
            const r = review[uk];
            if (!r) continue;
            review[uk] = pass
              ? { due: addDays(todayISO(), r.interval * 2), interval: Math.min(60, r.interval * 2) }
              : { due: addDays(todayISO(), 1), interval: 2 };
          }
          newProg = { ...newProg, review };
          if (pass) {
            bucksEarned += 5;
            label = `🔁 Review complete in ${action.subject}! +5 bonus`;
          }
        }

        // day log
        const today = todayISO();
        const day = kid.days[today] ?? { blocks: 0, masteredBlocks: 0, minutes: 0, bucksEarned: 0 };
        const isBlock = action.mode !== "placement";
        const newDay = {
          blocks: day.blocks + (isBlock ? 1 : 0),
          masteredBlocks: day.masteredBlocks + (isBlock && mastered ? 1 : 0),
          minutes: day.minutes + action.minutes,
          bucksEarned: day.bucksEarned + bucksEarned,
        };

        let k: Kid = {
          ...kid,
          subjects: { ...kid.subjects, [action.subject]: newProg },
          days: { ...kid.days, [today]: newDay },
        };
        k = earn(k, bucksEarned, label);

        // all-rings bonus
        const target = state.settings.blocksPerDay;
        if (isBlock && day.blocks + 1 === target) {
          k = earn(k, 20, "💍 All rings closed today! +20");
        }
        if (isBlock) k = bumpStreak(k);
        return k;
      });
    }
    case "REDEEM": {
      const reward = state.settings.rewards.find((r) => r.id === action.rewardId);
      if (!reward) return state;
      return updateKid(state, action.kidId, (kid) => {
        if (kid.bucks < reward.cost) return kid;
        const redemption: Redemption = {
          id: uid(),
          date: todayISO(),
          rewardId: reward.id,
          label: `${reward.emoji} ${reward.label}`,
          cost: reward.cost,
          status: "pending",
        };
        return {
          ...earn(kid, -reward.cost, `🎁 ${reward.label}`),
          redemptions: [redemption, ...kid.redemptions],
        };
      });
    }
    case "RESOLVE_REDEMPTION":
      return updateKid(state, action.kidId, (kid) => {
        const r = kid.redemptions.find((x) => x.id === action.redemptionId);
        if (!r) return kid;
        let k: Kid = {
          ...kid,
          redemptions: kid.redemptions.map((x) =>
            x.id === action.redemptionId ? { ...x, status: action.approve ? "approved" as const : "denied" as const } : x
          ),
        };
        if (!action.approve) k = earn(k, r.cost, `↩️ Refund: ${r.label}`);
        return k;
      });
    case "WORKSHOP_DONE":
      return updateKid(state, action.kidId, (kid) => {
        if (kid.workshops.some((w) => w.id === action.workshopId && w.date === todayISO())) return kid;
        return {
          ...kid,
          workshops: [{ id: action.workshopId, date: todayISO(), status: "pending" }, ...kid.workshops],
        };
      });
    case "WORKSHOP_APPROVE":
      return updateKid(state, action.kidId, (kid) => {
        const w = kid.workshops.find((x) => x.id === action.workshopId && x.status === "pending");
        if (!w) return kid;
        const wk = kid.workshops.map((x) => (x === w ? { ...x, status: "approved" as const } : x));
        return { ...earn(kid, action.bucks ?? 0, `🏕️ Workshop: ${action.title}`), workshops: wk };
      });
    case "RESET_ALL":
      return initialState;
    default:
      return state;
  }
}

// ---------- Context ----------

const StoreCtx = createContext<{ state: AppState; dispatch: React.Dispatch<Action> }>({
  state: initialState,
  dispatch: () => {},
});

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or unavailable */
    }
  }, [state]);
  return <StoreCtx.Provider value={{ state, dispatch }}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);
