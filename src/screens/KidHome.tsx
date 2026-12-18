import { useEffect, useRef } from "react";
import type { View } from "../App";
import BuddyAvatar from "../components/BuddyAvatar";
import CoachCharacter from "../components/CoachCharacter";
import { KidBg } from "../components/Ui";
import { buddyVoice } from "../lib/buddy";
import { coachFor } from "../lib/coaches";
import { COURSE_LESSONS, bookById } from "../lib/content/course/lessons";
import { gradeDef, passageAt, weeksIn, type GradeId } from "../lib/content/fluency";
import { PASSES_NEEDED, TOTAL_LISTS, listByNumber } from "../lib/content/spelling/lists";
import { READS_PER_DAY } from "../lib/store";
import { SUBJECTS, subjectById } from "../lib/content";
import { dueReviews, nextUnit, todaysPlan, totalDueReviews } from "../lib/engine";
import { pick, todayISO } from "../lib/rand";
import { speak } from "../lib/speech";
import { useStore } from "../lib/store";
import type { Kid } from "../lib/types";

const GREETINGS = [
  (n: string) => `Hi ${n}! I missed you! Ready to close some rings?`,
  (n: string) => `${n}! My favorite human! Let's learn something amazing today!`,
  (n: string) => `There she is! Okay ${n}, which mission are we crushing first?`,
  (n: string) => `Good to see you, ${n}! Your brain is looking extra strong today!`,
];

function Ring({ filled, color }: { filled: boolean; color: string }) {
  return (
    <div
      className={`w-12 h-12 rounded-full border-[5px] flex items-center justify-center text-lg font-black transition-all ${filled ? "" : "glow-pulse"}`}
      style={{
        borderColor: color,
        background: filled ? color : "transparent",
        color: filled ? "white" : color,
      }}
    >
      {filled ? "✓" : ""}
    </div>
  );
}

export default function KidHome({ kid, go }: { kid: Kid; go: (v: View) => void }) {
  const { state } = useStore();
  const today = todayISO();
  const day = kid.days[today] ?? { blocks: 0, masteredBlocks: 0, minutes: 0, bucksEarned: 0 };
  const target = state.settings.blocksPerDay;
  const plan = todaysPlan(kid, target);
  const reviewsDue = totalDueReviews(kid);
  const allDone = day.blocks >= target;

  // buddy greets her by name (once per visit)
  const greeted = useRef(false);
  useEffect(() => {
    if (kid.buddy && !greeted.current) {
      greeted.current = true;
      speak(pick(GREETINGS)(kid.name), buddyVoice(kid.buddy));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <KidBg from={kid.color} className="p-5 pb-16">
      {/* header */}
      <div className="flex items-center justify-between max-w-3xl mx-auto">
        <button onClick={() => go({ name: "picker" })} className="w-12 h-12 rounded-2xl bg-white/90 text-xl btn-soft shrink-0">
          ⬅️
        </button>
        <div className="flex items-center gap-3">
          {kid.buddy ? (
            <button onClick={() => go({ name: "buddy", kidId: kid.id })} title="Edit your buddy">
              <BuddyAvatar buddy={kid.buddy} size={58} mood="idle" />
            </button>
          ) : (
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-2xl"
              style={{ background: kid.color + "22", border: `3px solid ${kid.color}` }}
            >
              {kid.emoji}
            </div>
          )}
          <div>
            <div className="font-black text-2xl text-gray-800">Hi, {kid.name}!</div>
            {kid.streak.count > 1 && (
              <div className="text-xs font-bold text-orange-500">🔥 {kid.streak.count}-day streak</div>
            )}
          </div>
        </div>
        <button
          onClick={() => go({ name: "store", kidId: kid.id })}
          className="btn-chunky bg-amber-400 px-5 py-3 text-xl text-amber-900"
          style={{ ["--btn-shadow" as string]: "#d97706" }}
        >
          ⚡ {kid.bucks}
        </button>
      </div>

      {/* rings */}
      <div className="card max-w-3xl mx-auto mt-5 p-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="font-black text-gray-800 text-2xl">
              {allDone ? "🎉 Done — go play!" : "Close your rings!"}
            </div>
            <div className="flex gap-2 mt-2 flex-wrap">
              <span className="text-sm font-black px-3 py-1.5 rounded-2xl bg-violet-100 text-violet-700">⏱️ {Math.round(day.minutes)} min</span>
              <span className="text-sm font-black px-3 py-1.5 rounded-2xl bg-amber-100 text-amber-700">⚡ {day.bucksEarned} today</span>
            </div>
          </div>
          <div className="flex gap-2.5">
            {Array.from({ length: target }, (_, i) => (
              <Ring key={i} filled={i < day.blocks} color={kid.color} />
            ))}
          </div>
        </div>
      </div>

      {/* build-your-buddy CTA */}
      {!kid.buddy && (
        <button
          onClick={() => go({ name: "buddy", kidId: kid.id })}
          className="card max-w-3xl mx-auto mt-4 p-5 w-full flex items-center justify-between btn-soft block"
          style={{ border: "4px dashed #a78bfa" }}
        >
          <div className="text-left">
            <div className="font-black text-violet-700 text-xl">🛠️ Build your buddy!</div>
            <div className="text-sm font-semibold text-gray-500">
              Make your very own coach — they talk and cheer you on!
            </div>
          </div>
          <span className="text-5xl">🧸</span>
        </button>
      )}

      {/* review nudge */}
      {reviewsDue > 0 && (
        <div className="max-w-3xl mx-auto mt-4 bg-sky-100 border-4 border-sky-200 rounded-[26px] p-4">
          <div className="font-black text-sky-800 text-lg">
            🔁 {reviewsDue} skill{reviewsDue > 1 ? "s" : ""} ready for review!
          </div>
        </div>
      )}

      {/* today's plan */}
      <div className="max-w-3xl mx-auto mt-6">
        <h2 className="font-black text-gray-700 text-2xl mb-3">Today's Plan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SUBJECTS.map((s) => {
            const prog = kid.subjects[s.id];
            const next = nextUnit(kid, s.id);
            const inPlan = plan.includes(s.id);
            const due = dueReviews(kid, s.id).length;
            const courseLine = courseSummary(kid);
            const readLine = readingSummary(kid);
            const spellLine = spellingSummary(kid);
            const lvl = s.levels[prog.level - 1];
            return (
              <div
                key={s.id}
                className="card card-glow p-4 relative overflow-hidden"
                style={{
                  // each subject gets its own wash and glow, so the plan reads
                  // as seven different places rather than seven white boxes
                  background: `linear-gradient(168deg, #ffffff 0%, ${s.soft} 78%, ${s.soft} 100%)`,
                  borderTop: `8px solid ${s.color}`,
                  ["--glow" as string]: `${s.color}55`,
                  ["--glow-ring" as string]: `${s.color}1f`,
                  ["--glow-edge" as string]: `${s.color}22`,
                }}
              >
                {inPlan && !allDone && (
                  <span className="absolute top-3 right-3 text-[11px] font-black px-2.5 py-1 rounded-xl" style={{ background: s.soft, color: s.color }}>
                    TODAY
                  </span>
                )}
                <div className="flex items-center gap-2">
                  <div style={{ color: s.color }}><CoachCharacter subject={s.id} size={72} /></div>
                  <div className="min-w-0">
                    <div className="font-black text-gray-800 text-xl leading-tight">{s.name}</div>
                    <div className="text-xs font-bold" style={{ color: s.color }}>with {coachFor(s.id).name}</div>
                    <div className="mt-1 inline-block text-[11px] font-black px-2 py-0.5 rounded-lg" style={{ background: s.soft, color: s.color }}>
                      LEVEL {prog.level}
                    </div>
                  </div>
                </div>
                <div className="text-sm font-bold text-gray-600 mt-2 min-h-[20px]">
                  {!prog.placed
                    ? "🧭 First: find your level!"
                    : next
                      ? `Next: ${next.unit.emoji} ${next.unit.title}`
                      : "🏆 Top level mastered!"}
                </div>

                {/* daily fluency + weekly spelling live on the reading card */}
                {s.id === "reading" && (
                  <div className="space-y-2 mt-2">
                    <button
                      onClick={() => go({ name: "reading", kidId: kid.id })}
                      className="w-full rounded-2xl p-3 btn-soft flex items-center gap-2.5 text-left"
                      style={{ background: s.soft, border: `3px solid ${s.color}33` }}
                    >
                      <span className="text-2xl shrink-0">📖</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-black text-[15px] text-gray-800 leading-tight">
                          {readLine.title}
                        </span>
                        <span className="block text-[12px] font-bold" style={{ color: s.color }}>
                          {readLine.sub}
                        </span>
                      </span>
                      <span className="font-black text-lg shrink-0" style={{ color: s.color }}>›</span>
                    </button>
                    <button
                      onClick={() => go({ name: "spelling", kidId: kid.id })}
                      className="w-full rounded-2xl p-3 btn-soft flex items-center gap-2.5 text-left"
                      style={{ background: "#f5f3ff", border: "3px solid #7c3aed33" }}
                    >
                      <span className="text-2xl shrink-0">✏️</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-black text-[15px] text-gray-800 leading-tight">
                          {spellLine.title}
                        </span>
                        <span className="block text-[12px] font-bold text-violet-600">{spellLine.sub}</span>
                      </span>
                      <span className="font-black text-lg shrink-0 text-violet-600">›</span>
                    </button>
                  </div>
                )}

                {/* the course book and the hands-on labs sit under the math card */}
                {s.id === "math" && (
                  <div className="space-y-2 mt-2">
                    <button
                      onClick={() => go({ name: "course", kidId: kid.id })}
                      className="w-full rounded-2xl p-3 btn-soft flex items-center gap-2.5 text-left"
                      style={{ background: s.soft, border: `3px solid ${s.color}33` }}
                    >
                      <span className="text-2xl shrink-0">📘</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-black text-[15px] text-gray-800 leading-tight">
                          {courseLine.title}
                        </span>
                        <span className="block text-[12px] font-bold" style={{ color: s.color }}>
                          {courseLine.sub}
                        </span>
                      </span>
                      <span className="font-black text-lg shrink-0" style={{ color: s.color }}>›</span>
                    </button>
                    <button
                      onClick={() => go({ name: "mathlab", kidId: kid.id })}
                      className="w-full rounded-2xl p-3 btn-soft flex items-center gap-2.5 text-left"
                      style={{ background: "#eef2ff", border: "3px solid #6366f133" }}
                    >
                      <span className="text-2xl shrink-0">🧪</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-black text-[15px] text-gray-800 leading-tight">Math Labs</span>
                        <span className="block text-[12px] font-bold text-indigo-600">
                          Money · tally marks · measuring
                        </span>
                      </span>
                      <span className="font-black text-lg shrink-0 text-indigo-600">›</span>
                    </button>
                  </div>
                )}
                <div className="flex gap-2 mt-3">
                  {!prog.placed ? (
                    <button
                      onClick={() => go({ name: "session", kidId: kid.id, subject: s.id, mode: "placement" })}
                      className="flex-1 btn-chunky py-3 text-base"
                      style={{ background: s.color, ["--btn-shadow" as string]: s.color + "aa" }}
                    >
                      Find my level
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => go({ name: "session", kidId: kid.id, subject: s.id, mode: "learn" })}
                        className="flex-1 btn-chunky py-3 text-base"
                        style={{ background: s.color, ["--btn-shadow" as string]: s.color + "aa" }}
                      >
                        {s.id === "math" ? "Mission! 🚀" : "Learn ▶"}
                      </button>
                      {due > 0 && (
                        <button
                          onClick={() => go({ name: "session", kidId: kid.id, subject: s.id, mode: "review" })}
                          className="btn-soft py-3 px-4 text-base"
                          style={{ background: s.soft, color: s.color }}
                        >
                          🔁 {due}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    onClick={() => go({ name: "map", kidId: kid.id, subject: s.id })}
                    className="btn-soft py-3 px-4 text-base bg-gray-100 text-gray-500"
                  >
                    🗺️
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* afternoon */}
      <div className="max-w-3xl mx-auto mt-6">
        <button
          onClick={() => go({ name: "workshops", kidId: kid.id })}
          className="card w-full p-5 flex items-center justify-between btn-soft"
        >
          <div className="text-left">
            <div className="font-black text-gray-800 text-xl">🏕️ Afternoon Quests</div>
            <div className="text-sm font-semibold text-gray-500">
              Lemonade stands, TED talks, kindness missions…
            </div>
          </div>
          <span className="text-4xl">➡️</span>
        </button>
      </div>
    </KidBg>
  );
}

/** One line describing where the kid is in the course-book track. */
function courseSummary(kid: Kid): { title: string; sub: string } {
  const c = kid.course;
  if (!c) return { title: "Course Book", sub: "Start Math 1, lesson by lesson" };
  const book = bookById(c.book);
  const total = COURSE_LESSONS[c.book].length;
  const done = c.done.filter((k) => k.startsWith(`${c.book}:`)).length;
  const lesson = COURSE_LESSONS[c.book].find((l) => l.n === c.lesson);
  return {
    title: `${book.title} · Lesson ${Math.min(c.lesson, total)}`,
    sub: lesson ? `${lesson.title} · ${done}/${total} done` : `${done}/${total} done`,
  };
}

/** Where the kid is in the daily fluency routine, for the home card. */
function readingSummary(kid: Kid): { title: string; sub: string } {
  const f = kid.fluency;
  if (!f?.placed) return { title: "Daily Reading", sub: `Pick a grade · ${READS_PER_DAY} reads a day` };
  const grade = f.grade as GradeId;
  const def = gradeDef(grade);
  const total = weeksIn(grade);
  const p = passageAt(grade, Math.min(f.week, total));
  const reads = (f.days[todayISO()] ?? []).filter((a) => a.grade === grade && a.week === f.week).length;
  const ticks = "●".repeat(reads) + "○".repeat(Math.max(0, READS_PER_DAY - reads));
  return {
    title: `${def.label} · Week ${Math.min(f.week, total)} of ${total}`,
    sub: reads >= READS_PER_DAY
      ? `${ticks} done for today! 🎉`
      : `${ticks} ${p?.skill ?? ""} · ${reads}/${READS_PER_DAY} reads`,
  };
}

/** Where the kid is in the spelling wall chart, for the home card. */
function spellingSummary(kid: Kid): { title: string; sub: string } {
  const sp = kid.spelling;
  if (!sp) return { title: "Spelling", sub: `Week 1 of ${TOTAL_LISTS} · spell it right twice to pass` };
  const list = listByNumber(Math.min(sp.list, TOTAL_LISTS));
  const passes = sp.passes[sp.list] ?? 0;
  const stars = "⭐".repeat(passes) + "☆".repeat(Math.max(0, PASSES_NEEDED - passes));
  return {
    title: `Week ${Math.min(sp.list, TOTAL_LISTS)} · ${list?.title ?? ""}`,
    sub: `${stars}  ${sp.passed.length}/${TOTAL_LISTS} weeks passed`,
  };
}
