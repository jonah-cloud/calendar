import type { WorkStep } from "./viz";

// ---------- Content model ----------

export type SubjectId =
  | "math"
  | "reading"
  | "spanish"
  | "music"
  | "science"
  | "history"
  | "geography";

export interface Question {
  prompt: string;
  /** Optional big visual line above the prompt (emoji art, notes, etc.) */
  visual?: string;
  choices: string[];
  answer: number; // index into choices
  explain?: string;
  /** Step-by-step walkthrough the animal coach gives after a wrong answer. */
  steps?: string[];
  /** Visual worked example (math) — shown one picture at a time. */
  work?: WorkStep[];
}

/** A static authored question: prompt, correct answer, wrong answers. */
export interface StaticQ {
  p: string;
  v?: string;
  a: string;
  w: string[];
  x?: string;
}

export interface UnitDef {
  id: string;
  title: string;
  emoji: string;
  /** Procedural generator (math etc). difficulty 0..1 within the unit. */
  gen?: (difficulty: number) => Question;
  /** Authored bank; questions are sampled + choices shuffled. */
  bank?: StaticQ[];
}

export interface LevelDef {
  n: number; // 1-based level number
  name: string; // "Level 2 · Explorer"
  units: UnitDef[];
}

export interface SubjectDef {
  id: SubjectId;
  name: string;
  emoji: string;
  /** tailwind-ish hues used inline */
  color: string; // main hex
  soft: string; // soft bg hex
  levels: LevelDef[];
}

// ---------- Progress / persistence model ----------

export interface RoundResult {
  date: string; // ISO date
  subject: SubjectId;
  unitKey: string; // "L2:animals" or "placement" / "review"
  correct: number;
  total: number;
  mastered: boolean;
  minutes: number;
  mode: "learn" | "review" | "placement";
  /** Average ms per answer — used to track math-fact fluency. */
  avgMs?: number;
}

/**
 * Per-skill history, kept so the parent portal can say more than "mastered or
 * not", and so practice can adapt. `recent` holds the last dozen FIRST-attempt
 * results for this skill; a retry after the coach's walkthrough is practice,
 * not a second score, so it never lands here.
 */
export interface SkillStat {
  /** first-attempt questions ever answered on this skill */
  seen: number;
  /** of those, how many were right */
  correct: number;
  /** the last 12 first-attempt results, newest last */
  recent: boolean[];
  /** ISO date of the last time this skill was worked */
  lastWorked: string;
}

export interface SubjectProgress {
  level: number; // current working level (1-based)
  placed: boolean; // has taken placement
  mastered: string[]; // unit keys "L1:counting"
  /** spaced repetition: unitKey -> { due: ISO date, interval: days } */
  review: Record<string, { due: string; interval: number }>;
  history: RoundResult[];
  /** unit keys whose interactive concept lesson has been completed */
  lessons?: string[];
  /** unit key -> how that one skill is actually going */
  skills?: Record<string, SkillStat>;
}

/** The kid-built buddy character — their personal animated guide.
 * Every body area is a variant index into that part's 20-option gallery. */
export interface BuddyConfig {
  name: string;
  /** body color hex */
  color: string;
  /** belly/accent color hex */
  accent: string;
  head: number;
  body: number;
  arms: number;
  legs: number;
  feet: number;
  ears: number;
  hair: number;
  eyes: number;
  /** multi-select accessory ids */
  accessories: string[];
  /** named voice preset id */
  voice: string;
}

/** The Good & Beautiful course-book track — five books, walked in order. */
export type CourseBookId = "math1" | "math2" | "math3" | "math4" | "math5";

export interface CourseProgress {
  /** the book they are working in right now */
  book: CourseBookId;
  /** the lesson they are ON (1-based) — this is what the map highlights */
  lesson: number;
  /** completed lessons, as "math1:14" keys, across every book */
  done: string[];
  /** has the placement check run for this track */
  placed: boolean;
}

/* ---------- daily reading fluency ---------- */

/** One timed read of one passage. Three of these on a day finish the passage. */
export interface FluencyAttempt {
  /** which grade's passage, e.g. "1" */
  grade: string;
  /** week within that grade */
  week: number;
  /** how long the read took, in milliseconds */
  ms: number;
  /** words correct per minute for this read */
  wcpm: number;
  /** ISO datetime */
  at: string;
}

export interface FluencyProgress {
  /** the grade they are reading at */
  grade: string;
  /** the week within that grade (1-based) */
  week: number;
  /** attempts keyed by ISO date — the day's three reads live here */
  days: Record<string, FluencyAttempt[]>;
  /** passages finished, as "1:14" grade:week keys */
  done: string[];
  /** best WCPM ever recorded, for the parent view */
  bestWcpm: number;
  /** has a grade been chosen yet */
  placed: boolean;
}

/* ---------- weekly spelling ---------- */

export interface SpellingRun {
  date: string;
  /** list number */
  list: number;
  correct: number;
  total: number;
  /** true when every word was spelled right */
  perfect: boolean;
  /** the words missed, so a parent can see what to work on */
  missed: string[];
}

export interface SpellingProgress {
  /** the list they are working on (1-based) */
  list: number;
  /** list number -> how many PERFECT runs so far (2 passes the list) */
  passes: Record<number, number>;
  /** lists fully passed */
  passed: number[];
  history: SpellingRun[];
}

export interface DayLog {
  blocks: number; // completed focus blocks today
  masteredBlocks: number; // blocks completed at >=90%
  minutes: number;
  bucksEarned: number;
}

export interface LedgerEntry {
  date: string;
  label: string;
  amount: number; // + earn, - spend
}

export interface Redemption {
  id: string;
  date: string;
  rewardId: string;
  label: string;
  cost: number;
  status: "pending" | "approved" | "denied";
}

export interface WorkshopDone {
  id: string;
  date: string;
  status: "pending" | "approved";
}

export interface Kid {
  id: string;
  name: string;
  emoji: string;
  color: string; // hex
  born?: number; // birth year, used for initial level guess
  buddy?: BuddyConfig;
  bucks: number;
  ledger: LedgerEntry[];
  streak: { count: number; last: string };
  subjects: Record<SubjectId, SubjectProgress>;
  /** course-book math track (optional: set after the placement check) */
  course?: CourseProgress;
  /** daily reading fluency track */
  fluency?: FluencyProgress;
  /** weekly spelling lists */
  spelling?: SpellingProgress;
  days: Record<string, DayLog>;
  redemptions: Redemption[];
  workshops: WorkshopDone[];
}

export interface Reward {
  id: string;
  label: string;
  emoji: string;
  cost: number;
}

export interface Settings {
  blockMinutes: number; // focus block length
  blocksPerDay: number; // rings to close per day
  pin: string | null; // guide dashboard pin
  rewards: Reward[];
}

export interface AppState {
  version: number;
  kids: Kid[];
  settings: Settings;
}
