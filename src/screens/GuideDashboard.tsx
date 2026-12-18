import { useEffect, useState } from "react";
import type { View } from "../App";
import { SUBJECTS, gradeForLevel, subjectById } from "../lib/content";
import { WORKSHOPS } from "../lib/content/workshops";
import {
  accuracyLastNDays,
  blockInLevel,
  skillAccuracy,
  skillState,
  subjectCompletion,
  unitKey,
  type SkillState,
} from "../lib/engine";
import { bookById } from "../lib/content/course/lessons";
import type { Kid, SubjectDef, SubjectProgress } from "../lib/types";
import { todayISO, uid } from "../lib/rand";
import { getPreferredVoice, listVoices, setPreferredVoice, speak } from "../lib/speech";
import { READS_PER_DAY, useStore } from "../lib/store";
import { gradeDef, passageAt, wcpmTarget, weeksIn, type GradeId } from "../lib/content/fluency";
import { PASSES_NEEDED, TOTAL_LISTS, listByNumber } from "../lib/content/spelling/lists";

export default function GuideDashboard({ go }: { go: (v: View) => void }) {
  const { state, dispatch } = useStore();
  const [unlocked, setUnlocked] = useState(!state.settings.pin);
  const [pinInput, setPinInput] = useState("");
  const [tab, setTab] = useState<"progress" | "literacy" | "approvals" | "rewards" | "voices" | "settings" | "playbook">("progress");
  const today = todayISO();

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-violet-100 p-6">
        <div className="card p-8 max-w-sm w-full text-center">
          <div className="text-4xl mb-2">🔒</div>
          <div className="font-extrabold text-xl text-gray-800 mb-4">Guide PIN</div>
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            className="border-2 border-violet-200 rounded-2xl px-4 py-3 text-center text-2xl tracking-widest w-full focus:outline-none focus:border-violet-500"
            placeholder="••••"
          />
          <button
            onClick={() => pinInput === state.settings.pin && setUnlocked(true)}
            className="btn-big w-full mt-4 bg-violet-600 text-white"
          >
            Unlock
          </button>
          <button onClick={() => go({ name: "picker" })} className="text-sm text-gray-400 mt-3">
            back
          </button>
        </div>
      </div>
    );
  }

  const pendingCount = state.kids.reduce(
    (n, k) =>
      n +
      k.redemptions.filter((r) => r.status === "pending").length +
      k.workshops.filter((w) => w.status === "pending").length,
    0
  );

  return (
    <div className="min-h-screen bg-violet-50 p-4 pb-16">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 pt-2">
          <button onClick={() => go({ name: "picker" })} className="text-2xl p-1 active:scale-90">
            ⬅️
          </button>
          <h1 className="font-extrabold text-2xl text-gray-800">🧭 Guide Dashboard</h1>
        </div>
        <p className="text-sm text-gray-500 mt-1 ml-12">
          Your job (says Alpha School): motivation and encouragement. The app handles the lessons.
        </p>

        {/* tabs */}
        <div className="flex gap-2 mt-5 flex-wrap">
          {(
            [
              ["progress", "📊 Progress"],
              ["literacy", "📖 Reading & Spelling"],
              ["approvals", `✅ Approvals${pendingCount ? ` (${pendingCount})` : ""}`],
              ["rewards", "🎁 Rewards"],
              ["voices", "🔊 Voices"],
              ["settings", "⚙️ Settings"],
              ["playbook", "📖 Playbook"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-2xl px-4 py-2 font-bold text-sm ${
                tab === key ? "bg-violet-600 text-white" : "bg-white text-gray-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* PROGRESS */}
        {tab === "progress" && <ProgressPanel />}

        {/* APPROVALS */}
        {tab === "literacy" && <LiteracyPanel />}

        {tab === "approvals" && (
          <div className="mt-5 space-y-4">
            {pendingCount === 0 && (
              <div className="card p-8 text-center text-gray-500">Nothing waiting. 🎉</div>
            )}
            {state.kids.map((kid) => (
              <div key={kid.id}>
                {kid.redemptions
                  .filter((r) => r.status === "pending")
                  .map((r) => (
                    <div key={r.id} className="card p-4 flex items-center gap-3 mb-3">
                      <div className="text-2xl">{kid.emoji}</div>
                      <div className="flex-1">
                        <div className="font-bold text-gray-800">
                          {kid.name} wants: {r.label}
                        </div>
                        <div className="text-xs text-gray-500">⚡{r.cost} · {r.date}</div>
                      </div>
                      <button
                        onClick={() => dispatch({ type: "RESOLVE_REDEMPTION", kidId: kid.id, redemptionId: r.id, approve: true })}
                        className="btn-big py-2 text-sm bg-green-500 text-white"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => dispatch({ type: "RESOLVE_REDEMPTION", kidId: kid.id, redemptionId: r.id, approve: false })}
                        className="btn-big py-2 text-sm bg-gray-200 text-gray-600"
                      >
                        Refund
                      </button>
                    </div>
                  ))}
                {kid.workshops
                  .filter((w) => w.status === "pending")
                  .map((w) => {
                    const def = WORKSHOPS.find((x) => x.id === w.id);
                    if (!def) return null;
                    return (
                      <div key={w.id + w.date} className="card p-4 flex items-center gap-3 mb-3">
                        <div className="text-2xl">{def.emoji}</div>
                        <div className="flex-1">
                          <div className="font-bold text-gray-800">
                            {kid.name} finished: {def.title}
                          </div>
                          <div className="text-xs text-gray-500">⚡{def.bucks} · {w.date}</div>
                        </div>
                        <button
                          onClick={() =>
                            dispatch({ type: "WORKSHOP_APPROVE", kidId: kid.id, workshopId: w.id, bucks: def.bucks, title: def.title })
                          }
                          className="btn-big py-2 text-sm bg-green-500 text-white"
                        >
                          Approve ⚡{def.bucks}
                        </button>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        )}

        {/* REWARDS */}
        {tab === "rewards" && <RewardsEditor />}

        {/* VOICES */}
        {tab === "voices" && <VoicePicker />}

        {/* SETTINGS */}
        {tab === "settings" && <SettingsPanel />}

        {/* PLAYBOOK */}
        {tab === "playbook" && <Playbook />}
      </div>
    </div>
  );
}

/** Average seconds per answer over the last 5 math rounds — the fact-fluency number. */
function fluency(history: { avgMs?: number }[]): string | null {
  const recent = history.filter((r) => r.avgMs).slice(-5);
  if (!recent.length) return null;
  const avg = recent.reduce((n, r) => n + (r.avgMs ?? 0), 0) / recent.length;
  return (avg / 1000).toFixed(1);
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function VoicePicker() {
  const [voices, setVoices] = useState(() => listVoices());
  const [chosen, setChosen] = useState<string | null>(getPreferredVoice());

  // voices load asynchronously in some browsers
  useEffect(() => {
    if (voices.length) return;
    const t = setInterval(() => {
      const v = listVoices();
      if (v.length) {
        setVoices(v);
        clearInterval(t);
      }
    }, 400);
    return () => clearInterval(t);
  }, [voices.length]);

  const sample = (name: string | null) =>
    speak("Hi! I'm your coach. Let's learn something amazing today!", { pitch: 1, rate: 1 });

  const choose = (name: string | null) => {
    setPreferredVoice(name);
    setChosen(name);
    setTimeout(() => sample(name), 60);
  };

  return (
    <div className="mt-5 space-y-4">
      <div className="card p-5">
        <div className="font-extrabold text-gray-800">Pick the best-sounding voice</div>
        <p className="text-sm text-gray-500 mt-1">
          Voices come from the device, so the good ones differ between a laptop, an iPad, and a
          phone. Tap any voice to hear it — the one you pick is used by every coach. Voices marked
          ⭐ are the natural-sounding ones and are usually the best choice.
        </p>
        {!voices.length && (
          <p className="text-sm font-bold text-amber-600 mt-3">
            No voices detected yet — tap anywhere on the page first, then reopen this tab.
          </p>
        )}
      </div>

      {voices.length > 0 && (
        <div className="card p-4 space-y-2">
          <button
            onClick={() => choose(null)}
            className={`w-full text-left rounded-2xl px-4 py-3 font-bold ${
              chosen === null ? "bg-violet-600 text-white" : "bg-gray-50 text-gray-700"
            }`}
          >
            🤖 Automatic — a different voice per animal
            {chosen === null && <span className="ml-2">✓</span>}
          </button>
          {voices.map((v) => (
            <button
              key={v.name}
              onClick={() => choose(v.name)}
              className={`w-full text-left rounded-2xl px-4 py-3 font-bold flex items-center gap-2 ${
                chosen === v.name ? "bg-violet-600 text-white" : "bg-gray-50 text-gray-700"
              }`}
            >
              <span>{v.premium ? "⭐" : "🔈"}</span>
              <span className="flex-1 truncate">{v.name}</span>
              {chosen === v.name && <span>✓</span>}
              <span className="text-xs opacity-70">tap to hear</span>
            </button>
          ))}
        </div>
      )}

      <div className="card p-5">
        <div className="font-extrabold text-gray-800 mb-1">Want dramatically better voices?</div>
        <p className="text-sm text-gray-500">
          On a Mac or iPad: <b>Settings → Accessibility → Spoken Content → Voices</b> and download an
          "Enhanced" or "Premium" English voice (Ava, Zoe, and Evan are excellent). On Windows:{" "}
          <b>Settings → Time &amp; Language → Speech</b> → add a Natural voice. They appear here
          after a browser restart.
        </p>
      </div>
    </div>
  );
}

function RewardsEditor() {
  const { state, dispatch } = useStore();
  const [label, setLabel] = useState("");
  const [emoji, setEmoji] = useState("🎁");
  const [cost, setCost] = useState("100");
  return (
    <div className="mt-5 space-y-3">
      {state.settings.rewards.map((r) => (
        <div key={r.id} className="card p-4 flex items-center gap-3">
          <div className="text-2xl">{r.emoji}</div>
          <div className="flex-1 font-bold text-gray-800">{r.label}</div>
          <div className="font-bold text-amber-600">⚡{r.cost}</div>
          <button
            onClick={() => dispatch({ type: "REMOVE_REWARD", rewardId: r.id })}
            className="text-red-400 font-bold px-2"
          >
            ✖
          </button>
        </div>
      ))}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <input
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          className="w-14 border-2 border-violet-200 rounded-xl px-2 py-2 text-center text-xl"
        />
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="New reward…"
          className="flex-1 min-w-[140px] border-2 border-violet-200 rounded-xl px-3 py-2"
        />
        <input
          value={cost}
          onChange={(e) => setCost(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="w-20 border-2 border-violet-200 rounded-xl px-3 py-2 text-center"
        />
        <button
          onClick={() => {
            if (!label.trim() || !cost) return;
            dispatch({ type: "ADD_REWARD", reward: { id: uid(), label: label.trim(), emoji: emoji || "🎁", cost: parseInt(cost) } });
            setLabel("");
          }}
          className="btn-big py-2 text-sm bg-violet-600 text-white"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function SettingsPanel() {
  const { state, dispatch } = useStore();
  const [newName, setNewName] = useState("");
  const [newBorn, setNewBorn] = useState("");
  const [pin, setPin] = useState(state.settings.pin ?? "");
  return (
    <div className="mt-5 space-y-4">
      <div className="card p-5">
        <div className="font-extrabold text-gray-800 mb-3">Focus blocks</div>
        <label className="block text-sm font-bold text-gray-600 mb-1">
          Block length: {state.settings.blockMinutes} minutes
        </label>
        <input
          type="range"
          min={5}
          max={25}
          step={5}
          value={state.settings.blockMinutes}
          onChange={(e) => dispatch({ type: "SET_SETTINGS", patch: { blockMinutes: parseInt(e.target.value) } })}
          className="w-full"
        />
        <label className="block text-sm font-bold text-gray-600 mb-1 mt-4">
          Blocks per day (rings): {state.settings.blocksPerDay}
        </label>
        <input
          type="range"
          min={2}
          max={6}
          value={state.settings.blocksPerDay}
          onChange={(e) => dispatch({ type: "SET_SETTINGS", patch: { blocksPerDay: parseInt(e.target.value) } })}
          className="w-full"
        />
        <p className="text-xs text-gray-400 mt-2">
          Alpha uses four ~25-minute Pomodoros. Younger kids do great with 10–15 minute blocks.
        </p>
      </div>

      <div className="card p-5">
        <div className="font-extrabold text-gray-800 mb-3">Learners</div>
        {state.kids.map((k) => (
          <div key={k.id} className="flex items-center gap-3 mb-2">
            <span className="text-xl">{k.emoji}</span>
            <input
              defaultValue={k.name}
              onBlur={(e) => e.target.value.trim() && dispatch({ type: "RENAME_KID", kidId: k.id, name: e.target.value.trim() })}
              className="flex-1 border-2 border-violet-100 rounded-xl px-3 py-2"
            />
            <button
              onClick={() => confirm(`Remove ${k.name} and all progress?`) && dispatch({ type: "REMOVE_KID", kidId: k.id })}
              className="text-red-400 font-bold px-2"
            >
              ✖
            </button>
          </div>
        ))}
        <div className="flex items-center gap-2 mt-3">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add learner…"
            className="flex-1 border-2 border-violet-200 rounded-xl px-3 py-2"
          />
          <input
            value={newBorn}
            onChange={(e) => setNewBorn(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="Birth yr"
            inputMode="numeric"
            className="w-24 border-2 border-violet-200 rounded-xl px-3 py-2"
          />
          <button
            onClick={() => {
              if (!newName.trim()) return;
              dispatch({ type: "ADD_KID", name: newName.trim(), born: newBorn ? parseInt(newBorn) : undefined });
              setNewName("");
              setNewBorn("");
            }}
            className="btn-big py-2 text-sm bg-violet-600 text-white"
          >
            Add
          </button>
        </div>
      </div>

      <div className="card p-5">
        <div className="font-extrabold text-gray-800 mb-2">Guide PIN (optional)</div>
        <div className="flex gap-2">
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="4-digit PIN"
            inputMode="numeric"
            className="flex-1 border-2 border-violet-200 rounded-xl px-3 py-2"
          />
          <button
            onClick={() => dispatch({ type: "SET_SETTINGS", patch: { pin: pin || null } })}
            className="btn-big py-2 text-sm bg-violet-600 text-white"
          >
            Save
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-2">Keeps kids out of the dashboard. Leave blank for no PIN.</p>
      </div>

      <div className="card p-5">
        <div className="font-extrabold text-red-500 mb-2">Danger zone</div>
        <button
          onClick={() => confirm("Erase EVERYTHING (all girls, all progress)?") && dispatch({ type: "RESET_ALL" })}
          className="btn-big py-2 text-sm bg-red-100 text-red-600"
        >
          Reset all data
        </button>
      </div>
    </div>
  );
}

function Playbook() {
  return (
    <div className="mt-5 card p-6 text-gray-700 space-y-4 text-sm leading-relaxed">
      <h2 className="font-extrabold text-lg text-gray-800">📖 The Playbook — how to run this at home</h2>
      <p>
        This app is modeled on <b>Alpha School's "2 Hour Learning"</b> system (MacKenzie Price,
        Austin TX). What their research and results say matters most:
      </p>
      <ol className="list-decimal ml-5 space-y-2">
        <li>
          <b>Mastery beats seat time.</b> Kids must hit <b>90%</b> before moving on — no gaps, no
          boredom. The app enforces this on every skill.
        </li>
        <li>
          <b>Work at their level, not their age.</b> The placement round puts each girl exactly
          where she should be, per subject. It's normal for levels to differ across subjects!
        </li>
        <li>
          <b>Short focused blocks.</b> Alpha runs four ~25-min Pomodoros before lunch. Set the
          block length to your girls' attention span and aim to close all rings by lunchtime.
        </li>
        <li>
          <b>Your role = Guide, not teacher.</b> Alpha's adults don't lecture — they motivate,
          celebrate, and keep energy high. Sit nearby, cheer the rings, never do the questions for
          them.
        </li>
        <li>
          <b>Engineered motivation works.</b> Bucks, streaks, and rings are the "why" that gets
          kids started; mastery and confidence become the "why" that keeps them going. Approve
          rewards fast — trust in the economy is everything.
        </li>
        <li>
          <b>Reviews make it stick.</b> Mastered skills come back on a spaced schedule (2, 4, 8…
          days). Don't skip review rounds — that's the difference between learning and cramming.
        </li>
        <li>
          <b>Afternoons are the point.</b> The whole promise of 2-hour learning is giving kids
          their time back for real life: workshops, sports, dance, building things. Guard that
          time!
        </li>
      </ol>
      <p className="text-xs text-gray-400">
        Honest note from families who've tried it: the apps alone aren't magic — the daily
        structure, the sibling energy, and a cheering guide are what make it work. That's you. 💪
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Parent view of the two literacy tracks.
 *
 * For reading, the number that matters is words per minute on the THIRD
 * read of a story — that is the fluency measure, and watching it climb
 * across stories is the signal that repeated reading is working.
 * For spelling, it's which weeks are passed and which words keep coming back.
 * ------------------------------------------------------------------ */
function LiteracyPanel() {
  const { state } = useStore();
  const today = todayISO();

  return (
    <div className="mt-5 space-y-5">
      {state.kids.map((kid) => {
        const f = kid.fluency;
        const sp = kid.spelling;
        const fGrade = f?.grade as GradeId | undefined;
        const fDef = fGrade ? gradeDef(fGrade) : undefined;
        const fTotal = fGrade ? weeksIn(fGrade) : 0;
        const passage = fGrade && f ? passageAt(fGrade, Math.min(f.week, fTotal)) : undefined;
        const goal = fDef && f ? wcpmTarget(fDef, Math.min(f.week, fTotal)) : 0;
        const todays = (f?.days[today] ?? []).filter((a) => a.grade === f?.grade && a.week === f?.week);

        // last 10 days of reading, newest first
        const recentDays = Object.entries(f?.days ?? {})
          .sort((a, b) => b[0].localeCompare(a[0]))
          .slice(0, 10);

        // words missed most often in spelling
        const missCount: Record<string, number> = {};
        for (const run of sp?.history ?? []) for (const w of run.missed) missCount[w] = (missCount[w] ?? 0) + 1;
        const stickyWords = Object.entries(missCount).sort((a, b) => b[1] - a[1]).slice(0, 8);

        return (
          <div key={kid.id} className="card p-5">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{kid.emoji}</span>
              <h3 className="font-extrabold text-xl text-gray-800">{kid.name}</h3>
            </div>

            {/* ---------- reading ---------- */}
            <div className="mt-4 rounded-2xl p-4" style={{ background: "#f0fdfa" }}>
              <div className="font-black text-sm uppercase tracking-wide text-teal-700">📖 Daily reading</div>
              {!f ? (
                <p className="text-sm font-bold text-gray-500 mt-1">Hasn't started yet.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 mt-3">
                    <Stat label="Reading at" value={fDef?.label ?? "—"} />
                    <Stat label="Week" value={`${Math.min(f.week, fTotal)}/${fTotal}`} />
                    <Stat
                      label="Best speed"
                      value={f.bestWcpm ? `${Math.round(f.bestWcpm)} wpm` : "—"}
                    />
                  </div>
                  <div
                    className="text-sm font-black mt-3 rounded-xl px-3 py-2"
                    style={{
                      background: f.bestWcpm >= goal ? "#dcfce7" : "#fff7ed",
                      color: f.bestWcpm >= goal ? "#15803d" : "#c2410c",
                    }}
                  >
                    🎯 {fDef?.label} week {Math.min(f.week, fTotal)} goal: {goal} wpm ·{" "}
                    {f.bestWcpm
                      ? f.bestWcpm >= goal
                        ? `best ${Math.round(f.bestWcpm)} wpm — at or above grade level`
                        : `best ${Math.round(f.bestWcpm)} wpm — ${Math.max(0, Math.round(goal - f.bestWcpm))} to go`
                      : "no timed reads yet"}
                  </div>
                  <div className="text-sm font-bold text-gray-600 mt-2">
                    Current: <b>{passage?.skill}</b> — Unit {passage?.unit}, {passage?.unitTitle}
                    <br />
                    Today: {todays.length}/{READS_PER_DAY} reads
                    {todays.length > 0 && ` (${todays.map((a) => (a.ms / 1000).toFixed(1) + "s").join(" → ")})`}
                  </div>

                  {recentDays.length > 0 && (
                    <table className="w-full text-sm mt-3">
                      <thead>
                        <tr className="text-left text-gray-400 font-black text-xs uppercase">
                          <th className="py-1">Day</th>
                          <th>Reads</th>
                          <th>Times</th>
                          <th>Gain</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentDays.map(([date, attempts]) => {
                          const times = attempts.map((a) => a.ms);
                          const gain = times.length > 1 ? times[0] - times[times.length - 1] : 0;
                          return (
                            <tr key={date} className="border-t border-gray-100">
                              <td className="py-1.5 font-bold text-gray-600">{date.slice(5)}</td>
                              <td className="font-bold text-gray-600">{attempts.length}</td>
                              <td className="font-bold text-gray-500 tabular-nums">
                                {times.map((t) => (t / 1000).toFixed(1)).join(" · ")}
                              </td>
                              <td className={`font-black tabular-nums ${gain > 0 ? "text-green-600" : "text-gray-400"}`}>
                                {gain > 0 ? `−${(gain / 1000).toFixed(1)}s` : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>

            {/* ---------- spelling ---------- */}
            <div className="mt-4 rounded-2xl p-4" style={{ background: "#f5f3ff" }}>
              <div className="font-black text-sm uppercase tracking-wide text-violet-700">✏️ Spelling</div>
              {!sp ? (
                <p className="text-sm font-bold text-gray-500 mt-1">Hasn't started yet.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 mt-3">
                    <Stat label="On week" value={`${Math.min(sp.list, TOTAL_LISTS)}/${TOTAL_LISTS}`} />
                    <Stat label="Weeks passed" value={String(sp.passed.length)} />
                    <Stat
                      label="This week"
                      value={`${sp.passes[sp.list] ?? 0}/${PASSES_NEEDED} ⭐`}
                    />
                  </div>
                  <div className="text-sm font-bold text-gray-600 mt-3">
                    Current list: <b>{listByNumber(Math.min(sp.list, TOTAL_LISTS))?.title}</b>
                  </div>

                  {stickyWords.length > 0 && (
                    <div className="mt-3">
                      <div className="font-black text-xs uppercase tracking-wide text-gray-400">
                        words to work on
                      </div>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {stickyWords.map(([w, c]) => (
                          <span
                            key={w}
                            className="rounded-xl px-2.5 py-1 font-bold text-sm bg-white border-2 border-red-200 text-red-600"
                          >
                            {w} <span className="text-red-400">×{c}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {sp.history.length > 0 && (
                    <table className="w-full text-sm mt-3">
                      <thead>
                        <tr className="text-left text-gray-400 font-black text-xs uppercase">
                          <th className="py-1">Day</th>
                          <th>Week</th>
                          <th>Score</th>
                          <th>Run</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sp.history.slice(0, 10).map((run, i) => (
                          <tr key={i} className="border-t border-gray-100">
                            <td className="py-1.5 font-bold text-gray-600">{run.date.slice(5)}</td>
                            <td className="font-bold text-gray-600">{run.list}</td>
                            <td className="font-bold text-gray-600">
                              {run.correct}/{run.total}
                            </td>
                            <td className="font-black">
                              {run.perfect ? <span className="text-amber-500">⭐ perfect</span> : <span className="text-gray-400">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 text-center">
      <div className="text-[11px] font-black uppercase tracking-wide text-gray-400">{label}</div>
      <div className="font-black text-xl text-gray-800">{value}</div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════ *
 * Progress: where each child is in every track, and how each individual
 * skill is actually going.
 * ══════════════════════════════════════════════════════════════════════ */

/** The course books line up one-to-one with grades 1 through 5. */
const COURSE_GRADE: Record<string, string> = {
  math1: "1st grade",
  math2: "2nd grade",
  math3: "3rd grade",
  math4: "4th grade",
  math5: "5th grade",
};

const STATE_STYLE: Record<SkillState, { dot: string; bg: string; text: string; label: string }> = {
  mastered: { dot: "#16a34a", bg: "#f0fdf4", text: "#15803d", label: "Mastered" },
  developing: { dot: "#f59e0b", bg: "#fffbeb", text: "#b45309", label: "Getting it" },
  struggling: { dot: "#ef4444", bg: "#fef2f2", text: "#b91c1c", label: "Needs practice" },
  untouched: { dot: "#d1d5db", bg: "#f9fafb", text: "#9ca3af", label: "Not started" },
};

/** The four states, counted across a set of skills. */
function tallyStates(prog: SubjectProgress, keys: string[]) {
  const out: Record<SkillState, number> = { mastered: 0, developing: 0, struggling: 0, untouched: 0 };
  for (const k of keys) out[skillState(prog, k)] += 1;
  return out;
}

function StateBar({ counts, total }: { counts: Record<SkillState, number>; total: number }) {
  const order: SkillState[] = ["mastered", "developing", "struggling", "untouched"];
  return (
    <div className="h-2.5 rounded-full overflow-hidden flex bg-gray-100">
      {order.map((k) =>
        counts[k] ? (
          <div key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: STATE_STYLE[k].dot }} />
        ) : null
      )}
    </div>
  );
}

/** Did this child do work in this subject today? */
function workedToday(prog: SubjectProgress, today: string) {
  const rounds = prog.history.filter((r) => r.date === today && r.mode !== "placement");
  const minutes = rounds.reduce((n, r) => n + r.minutes, 0);
  const correct = rounds.reduce((n, r) => n + r.correct, 0);
  const total = rounds.reduce((n, r) => n + r.total, 0);
  return { rounds: rounds.length, minutes, correct, total, done: rounds.length > 0 };
}

function SubjectRow({ kid, subject }: { kid: Kid; subject: SubjectDef }) {
  const [open, setOpen] = useState(false);
  const prog = kid.subjects[subject.id];
  const today = todayISO();
  const def = subjectById(subject.id);
  const lvl = def.levels[Math.min(prog.level, def.levels.length) - 1];
  const { block, of } = blockInLevel(kid, subject.id);
  const grade = gradeForLevel(subject.id, prog.level);
  const day = workedToday(prog, today);

  const levelKeys = lvl.units.map((u) => unitKey(lvl.n, u.id));
  const counts = tallyStates(prog, levelKeys);
  const needsWork = levelKeys.filter((k) => skillState(prog, k) === "struggling").length;

  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: `2px solid ${subject.color}22` }}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full p-3 text-left"
        style={{ background: subject.soft }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xl">{subject.emoji}</span>
          <span className="font-black text-gray-800 flex-1">{subject.name}</span>
          {day.done ? (
            <span className="text-[11px] font-black rounded-lg px-2 py-1 bg-green-100 text-green-700">
              ✓ done today
            </span>
          ) : (
            <span className="text-[11px] font-black rounded-lg px-2 py-1 bg-gray-100 text-gray-400">
              not yet today
            </span>
          )}
          <span className="font-black text-sm" style={{ color: subject.color }}>
            {open ? "▾" : "▸"}
          </span>
        </div>

        {prog.placed ? (
          <>
            <div className="text-sm font-bold text-gray-700 mt-1.5">
              Level {prog.level} · {lvl.name}
              <span className="font-black" style={{ color: subject.color }}>
                {" "}· Block {block} of {of}
              </span>
            </div>
            <div className="text-xs font-bold text-gray-500">
              {grade ? `≈ ${grade} level` : "no grade equivalent"}
              {day.done && ` · ${day.rounds} round${day.rounds === 1 ? "" : "s"}, ${day.correct}/${day.total} right`}
            </div>
            <div className="mt-2">
              <StateBar counts={counts} total={levelKeys.length} />
            </div>
            {needsWork > 0 && (
              <div className="text-[11px] font-black text-red-600 mt-1">
                ⚠ {needsWork} skill{needsWork === 1 ? "" : "s"} being re-taught
              </div>
            )}
          </>
        ) : (
          <div className="text-sm font-bold text-gray-500 mt-1.5">Not placed yet</div>
        )}
      </button>

      {open && (
        <div className="p-3 bg-white space-y-3">
          {def.levels.map((L) => {
            const keys = L.units.map((u) => unitKey(L.n, u.id));
            const c = tallyStates(prog, keys);
            const isCurrent = L.n === prog.level;
            const g = gradeForLevel(subject.id, L.n);
            return (
              <div
                key={L.n}
                className="rounded-xl p-2.5"
                style={{
                  background: isCurrent ? subject.soft : "#fff",
                  border: `2px solid ${isCurrent ? subject.color : "#eef0f4"}`,
                }}
              >
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-gray-800">
                    Level {L.n} · {L.name}
                  </span>
                  {g && <span className="text-[11px] font-bold text-gray-400">≈ {g}</span>}
                  {isCurrent && (
                    <span className="text-[10px] font-black rounded px-1.5 py-0.5 text-white" style={{ background: subject.color }}>
                      HERE
                    </span>
                  )}
                  <span className="ml-auto text-[11px] font-black text-gray-400">
                    {c.mastered}/{keys.length} mastered
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                  {L.units.map((u) => {
                    const key = unitKey(L.n, u.id);
                    const st = skillState(prog, key);
                    const style = STATE_STYLE[st];
                    const stat = prog.skills?.[key];
                    const acc = skillAccuracy(stat);
                    return (
                      <div
                        key={u.id}
                        className="rounded-lg px-2 py-1.5 flex items-center gap-2"
                        style={{ background: style.bg }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: style.dot }} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-[13px] text-gray-800 truncate">
                            {u.emoji} {u.title}
                          </span>
                          <span className="block text-[11px] font-bold" style={{ color: style.text }}>
                            {style.label}
                            {stat && acc !== null && ` · ${Math.round(acc * 100)}% of last ${stat.recent.length}`}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProgressPanel() {
  const { state } = useStore();
  const today = todayISO();

  return (
    <div className="mt-5 space-y-5">
      {/* what the colours mean */}
      <div className="card p-3 flex flex-wrap gap-x-4 gap-y-1.5 justify-center">
        {(["mastered", "developing", "struggling", "untouched"] as SkillState[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5 text-xs font-bold text-gray-600">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: STATE_STYLE[k].dot }} />
            {STATE_STYLE[k].label}
          </span>
        ))}
      </div>

      {state.kids.map((kid) => {
        const day = kid.days[today];
        const week = Object.entries(kid.days)
          .filter(([d]) => d >= addDaysISO(today, -6))
          .reduce((n, [, v]) => n + v.minutes, 0);
        const subjectsDoneToday = SUBJECTS.filter((s) => workedToday(kid.subjects[s.id], today).done).length;

        // the extra tracks, which have their own ladders
        const f = kid.fluency;
        const fGrade = f?.placed ? gradeDef(f.grade as GradeId) : undefined;
        const fTotal = f?.placed ? weeksIn(f.grade as GradeId) : 0;
        const fToday = (f?.days[today] ?? []).length;
        const sp = kid.spelling;
        const spList = sp ? listByNumber(Math.min(sp.list, TOTAL_LISTS)) : undefined;
        const spToday = (sp?.history ?? []).filter((r) => r.date === today).length;
        const course = kid.course;
        const courseBook = course ? bookById(course.book) : undefined;

        return (
          <div key={kid.id} className="card p-5">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-2xl"
                style={{ background: kid.color + "22", border: `3px solid ${kid.color}` }}
              >
                {kid.emoji}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-lg text-gray-800">{kid.name}</div>
                <div className="text-xs text-gray-500">
                  Today: {day?.blocks ?? 0}/{state.settings.blocksPerDay} blocks ·{" "}
                  {Math.round(day?.minutes ?? 0)} min · This week: {Math.round(week)} min · 🔥{" "}
                  {kid.streak.count} streak · ⚡{kid.bucks}
                </div>
                <div className="text-xs font-black mt-0.5" style={{ color: subjectsDoneToday ? "#15803d" : "#9ca3af" }}>
                  {subjectsDoneToday} of {SUBJECTS.length} subjects worked today
                </div>
              </div>
            </div>

            {/* the other ladders, which do not live on the subject map */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
              <TrackCard
                title="Daily Reading"
                emoji="📖"
                color="#0d9488"
                line={fGrade ? `${fGrade.label} · Week ${Math.min(f!.week, fTotal)} of ${fTotal}` : "Not started"}
                sub={
                  fGrade
                    ? `goal ${wcpmTarget(fGrade, Math.min(f!.week, fTotal))} wpm${f!.bestWcpm ? ` · best ${Math.round(f!.bestWcpm)}` : ""}`
                    : "pick a grade to begin"
                }
                done={fToday >= READS_PER_DAY}
                doneLabel={`${fToday}/${READS_PER_DAY} reads`}
              />
              <TrackCard
                title="Spelling"
                emoji="✏️"
                color="#7c3aed"
                line={sp ? `Week ${Math.min(sp.list, TOTAL_LISTS)} of ${TOTAL_LISTS}` : "Not started"}
                sub={spList ? spList.title : "—"}
                done={spToday > 0}
                doneLabel={spToday ? `${spToday} test${spToday === 1 ? "" : "s"}` : "no test yet"}
              />
              <TrackCard
                title="Math Course Book"
                emoji="📘"
                color="#f97316"
                line={courseBook ? `${courseBook.title} · Lesson ${course!.lesson}` : "Not started"}
                sub={courseBook ? `≈ ${COURSE_GRADE[courseBook.id] ?? "—"}` : "—"}
                done={false}
                doneLabel=""
              />
            </div>

            {/* the seven subjects */}
            <div className="space-y-2 mt-4">
              {SUBJECTS.map((s) => (
                <SubjectRow key={s.id} kid={kid} subject={s} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TrackCard({
  title, emoji, color, line, sub, done, doneLabel,
}: {
  title: string; emoji: string; color: string; line: string; sub: string; done: boolean; doneLabel: string;
}) {
  return (
    <div className="rounded-2xl p-3" style={{ background: "#fff", border: `2px solid ${color}33` }}>
      <div className="flex items-center gap-1.5">
        <span>{emoji}</span>
        <span className="font-black text-xs uppercase tracking-wide" style={{ color }}>{title}</span>
      </div>
      <div className="font-black text-sm text-gray-800 mt-1 leading-tight">{line}</div>
      <div className="text-[11px] font-bold text-gray-400">{sub}</div>
      {doneLabel && (
        <div
          className="text-[11px] font-black mt-1.5 rounded-lg px-2 py-0.5 inline-block"
          style={{ background: done ? "#dcfce7" : "#f3f4f6", color: done ? "#15803d" : "#9ca3af" }}
        >
          {done ? "✓ " : ""}{doneLabel}
        </div>
      )}
    </div>
  );
}
