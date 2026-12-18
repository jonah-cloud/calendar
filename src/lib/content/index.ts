import type { SubjectDef, SubjectId } from "../types";
import { MATH_LEVELS } from "./math";
import { READING_LEVELS } from "./reading";
import { SPANISH_LEVELS } from "./spanish";
import { MUSIC_LEVELS } from "./music";
import { SCIENCE_LEVELS } from "./science";
import { HISTORY_LEVELS } from "./history";
import { GEOGRAPHY_LEVELS } from "./geography";

export const SUBJECTS: SubjectDef[] = [
  { id: "math", name: "Math", emoji: "🔢", color: "#2563eb", soft: "#dbeafe", levels: MATH_LEVELS },
  { id: "reading", name: "Reading", emoji: "📚", color: "#db2777", soft: "#fce7f3", levels: READING_LEVELS },
  { id: "spanish", name: "Spanish", emoji: "🌮", color: "#ea580c", soft: "#ffedd5", levels: SPANISH_LEVELS },
  { id: "music", name: "Music", emoji: "🎵", color: "#7c3aed", soft: "#ede9fe", levels: MUSIC_LEVELS },
  { id: "science", name: "Science", emoji: "🔬", color: "#059669", soft: "#d1fae5", levels: SCIENCE_LEVELS },
  { id: "history", name: "History", emoji: "🏛️", color: "#a16207", soft: "#fef3c7", levels: HISTORY_LEVELS },
  { id: "geography", name: "Geography", emoji: "🌍", color: "#0891b2", soft: "#cffafe", levels: GEOGRAPHY_LEVELS },
];

export const subjectById = (id: SubjectId): SubjectDef =>
  SUBJECTS.find((s) => s.id === id)!;

/**
 * Roughly which school grade each level's content lines up with, for the
 * parent portal. Null where a grade equivalent would be made up: Spanish and
 * Music are not taught on a US grade ladder, so claiming one would be noise.
 */
const GRADE_BY_LEVEL: Record<SubjectId, (string | null)[]> = {
  math: ["Kindergarten", "1st grade", "2nd grade", "3rd grade", "4th grade", "5th grade"],
  reading: ["Kindergarten", "1st grade", "2nd grade", "3rd grade", "4th grade", "5th grade"],
  science: ["Kindergarten", "1st grade", "2nd grade", "3rd grade", "4th grade", "5th grade"],
  history: ["Kindergarten", "1st grade", "2nd grade", "3rd grade", "4th grade", "5th grade"],
  geography: ["Kindergarten", "1st grade", "2nd grade", "3rd grade", "4th grade", "5th grade"],
  spanish: [null, null, null, null, null, null],
  music: [null, null, null, null, null, null],
};

/** The grade a subject's level lines up with, or null where none applies. */
export const gradeForLevel = (subject: SubjectId, level: number): string | null =>
  GRADE_BY_LEVEL[subject]?.[level - 1] ?? null;

export const MASTERY_PCT = 0.9; // Alpha-style: 90% to master
export const REVIEW_PASS_PCT = 0.8;
export const ROUND_SIZE = 10; // 10 questions; 9/10 = mastery
