import { useEffect, useMemo, type ReactNode } from "react";
import CoachCharacter, { useSpeaking, type CoachMood } from "./CoachCharacter";
import type { Coach } from "../lib/coaches";
import { speak } from "../lib/speech";
import type { SubjectDef, SubjectId } from "../lib/types";

/**
 * Playful page background. The subject's colour is spun into a second and
 * third hue so every screen gets its own sunrise rather than one tint fading
 * to grey, and the blobs drift in those hues.
 */
export function KidBg({
  from,
  via = "#f5f3ff",
  children,
  className = "",
}: {
  from: string;
  via?: string;
  children: ReactNode;
  className?: string;
}) {
  const alt = useMemo(() => rotateHue(from, 42), [from]);
  const alt2 = useMemo(() => rotateHue(from, -38), [from]);
  const blobs = useMemo(
    () => [
      { size: 210, top: "4%", left: "-8%", color: from, delay: "0s" },
      { size: 140, top: "60%", left: "-6%", color: alt2, delay: "1.4s" },
      { size: 240, top: "16%", left: "80%", color: alt, delay: "0.7s" },
      { size: 120, top: "76%", left: "84%", color: from, delay: "2.1s" },
      { size: 170, top: "40%", left: "38%", color: alt, delay: "3.2s" },
    ],
    [from, alt, alt2]
  );
  return (
    <div
      className={`kid-bg ${className}`}
      style={{
        background: `radial-gradient(1200px 520px at 12% -8%, ${from}66 0%, transparent 60%),
                     radial-gradient(900px 480px at 92% 4%, ${alt}55 0%, transparent 62%),
                     radial-gradient(900px 600px at 50% 108%, ${alt2}44 0%, transparent 60%),
                     linear-gradient(170deg, ${from}22 0%, ${via} 48%, #ffffff 100%)`,
      }}
    >
      {blobs.map((b, i) => (
        <span
          key={i}
          className="blob"
          style={{
            width: b.size,
            height: b.size,
            top: b.top,
            left: b.left,
            background: `radial-gradient(circle at 34% 30%, ${b.color}, ${rotateHue(b.color, 24)})`,
            opacity: 0.2,
            animationDelay: b.delay,
          }}
        />
      ))}
      {children}
    </div>
  );
}

export const PARTY = [
  "#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa",
  "#fb923c", "#22d3ee", "#f43f5e", "#84cc16", "#e879f9",
];

/** Full-screen confetti rain, for finishing something. */
export function Confetti({ count = 60 }: { count?: number }) {
  const colors = PARTY;
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 97) % 100}%`,
        color: colors[i % colors.length],
        delay: `${(i % 11) * 0.08}s`,
        dur: `${1.3 + ((i * 7) % 9) / 10}s`,
        w: 8 + ((i * 5) % 7),
        h: 10 + ((i * 3) % 10),
        round: i % 3 === 0,
      })),
    [count]
  );
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-50">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: p.left,
            background: p.color,
            width: p.w,
            height: p.round ? p.w : p.h,
            borderRadius: p.round ? "50%" : 3,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}
    </div>
  );
}

/**
 * A burst that sprays outward from wherever it is mounted — used on each
 * correct answer, so getting one right is its own small event rather than
 * something you only hear about at the end of the round.
 */
export function Burst({ count = 16, seed = 0 }: { count?: number; seed?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (seed % 7) * 0.3;
        const dist = 54 + ((i * 13 + seed) % 46);
        return {
          dx: `${Math.cos(angle) * dist}px`,
          dy: `${Math.sin(angle) * dist - 12}px`,
          rot: `${((i * 73 + seed) % 360) - 180}deg`,
          color: PARTY[(i + seed) % PARTY.length],
          delay: `${(i % 4) * 0.025}s`,
          round: i % 2 === 0,
        };
      }),
    [count, seed]
  );
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="burst-piece"
          style={{
            background: p.color,
            borderRadius: p.round ? "50%" : 3,
            animationDelay: p.delay,
            ["--dx" as string]: p.dx,
            ["--dy" as string]: p.dy,
            ["--rot" as string]: p.rot,
          }}
        />
      ))}
    </span>
  );
}

/**
 * The "+1 ⚡" that floats up when an answer lands. It sits over the right end
 * of the tile rather than above it: directly above would drift across the
 * question's picture and get lost against it.
 */
export function ScorePop({ text = "+1 ⚡", color = "#15803d" }: { text?: string; color?: string }) {
  return (
    <span
      className="score-pop pointer-events-none absolute right-5 top-1/2 z-30 font-black text-xl whitespace-nowrap rounded-full px-3 py-1"
      style={{
        color,
        background: "rgba(255,255,255,0.92)",
        boxShadow: "0 3px 10px -2px rgba(0,0,0,0.2)",
      }}
    >
      {text}
    </span>
  );
}

/** Streak badge — appears from two in a row and gets louder as it climbs. */
export function StreakBadge({ streak }: { streak: number }) {
  if (streak < 2) return null;
  const hot = streak >= 5;
  return (
    <span
      key={streak}
      className="streak-in inline-flex items-center gap-1 rounded-2xl px-3 py-1.5 font-black text-white text-sm shadow-lg"
      style={{
        background: hot
          ? "linear-gradient(135deg, #f59e0b, #ef4444, #ec4899)"
          : "linear-gradient(135deg, #fbbf24, #f97316)",
      }}
    >
      <span className="flame-flicker inline-block">🔥</span>
      {streak} in a row{hot ? "!" : ""}
    </span>
  );
}

/** A quick wash of colour over the screen when something goes right. */
export function FlashWash({ color = "#22c55e" }: { color?: string }) {
  return (
    <span
      className="flash-wash pointer-events-none fixed inset-0 z-40"
      style={{ background: `radial-gradient(circle at 50% 60%, ${color}55 0%, transparent 65%)` }}
    />
  );
}

/**
 * The animated coach talking to the kid. Speaks its line on mount and lip-syncs
 * while the audio plays.
 */
export function CoachSays({
  subject,
  coach,
  def,
  text,
  mood = "idle",
  size = 118,
  say = true,
  lang,
}: {
  subject: SubjectId;
  coach: Coach;
  def: SubjectDef;
  text: string;
  mood?: CoachMood;
  size?: number;
  /** speak the text aloud on mount */
  say?: boolean;
  lang?: string;
}) {
  const talking = useSpeaking();
  useEffect(() => {
    if (say) speak(text, coach.voice, lang ? { lang } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="flex items-start gap-2" style={{ color: def.color }}>
      <CoachCharacter subject={subject} size={size} mood={mood} />
      <div className="flex-1 min-w-0 pt-2">
        <button
          onClick={() => speak(text, coach.voice, lang ? { lang } : undefined)}
          className="bubble bg-white text-left w-full p-4 active:scale-[0.99] transition-transform"
          style={{ border: `4px solid ${def.color}33`, boxShadow: `0 6px 0 ${def.color}1f` }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span className="font-black text-xs uppercase tracking-wide" style={{ color: def.color }}>
              {coach.name}
            </span>
            <span className="text-xs">{talking ? "🔊" : "👆 tap to replay"}</span>
          </div>
          <div className="font-bold text-gray-700 leading-snug text-[17px]">{text}</div>
        </button>
      </div>
    </div>
  );
}

/** Big, chunky, kid-tappable answer tile with an A/B/C/D badge. */
export function AnswerTile({
  label,
  index,
  state,
  color,
  onClick,
}: {
  label: string;
  index: number;
  state: "idle" | "right" | "wrong" | "dim";
  color: string;
  onClick: () => void;
}) {
  const badge = ["A", "B", "C", "D", "E"][index] ?? String(index + 1);
  const cls =
    state === "right" ? "tile tile-right tile-locked" : state === "wrong" ? "tile tile-wrong tile-locked" : state === "dim" ? "tile tile-dim tile-locked" : "tile";
  const short = label.length <= 6;
  return (
    <button
      onClick={onClick}
      className={cls}
      style={state === "idle" ? { borderColor: `${color}33` } : undefined}
    >
      <span
        className="tile-badge"
        style={{ background: state === "right" ? "#16a34a" : state === "wrong" ? "#ef4444" : color }}
      >
        {state === "right" ? "✓" : state === "wrong" ? "✕" : badge}
      </span>
      <span className={`${short ? "text-[30px]" : "text-[19px]"} leading-tight text-gray-800 break-words`}>{label}</span>
    </button>
  );
}

/** Chunky primary button in a subject's color. */
export function BigButton({
  children,
  onClick,
  color,
  className = "",
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  color: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`btn-chunky px-6 py-4 text-xl ${className}`}
      style={{
        background: `linear-gradient(170deg, ${shade(color, 26)} 0%, ${color} 58%, ${shade(color, -14)} 100%)`,
        ["--btn-shadow" as string]: shade(color, -44),
      }}
    >
      {children}
    </button>
  );
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/**
 * Nudge a hex colour around the colour wheel, so one subject colour can
 * generate a whole harmonious gradient instead of fading to grey.
 */
export function rotateHue(hex: string, deg: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) / 255,
    g = ((n >> 8) & 0xff) / 255,
    b = (n & 0xff) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2,
    d = max - min;
  let h = 0;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  h = (h + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [rr, gg, bb] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to(rr)}${to(gg)}${to(bb)}`;
}
