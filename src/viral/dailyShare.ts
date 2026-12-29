/**
 * Wordle-style daily share grid, friend challenge links, and local streak snapshot.
 * Spoiler-free: share text never includes start, target, or intermediate words.
 */

import type { StorageLike } from "./types.ts";

export const SHARE_GRID_URL =
  "https://www.rungaroo.com/?utm_source=share&utm_medium=social&utm_campaign=rg_share&utm_content=grid";

export const EMBED_CREDIT_URL =
  "https://www.rungaroo.com/?utm_source=embed&utm_medium=iframe&utm_campaign=rg_embed&utm_content=credit_link";

export const EMBED_PAGE_URL = "https://www.rungaroo.com/embed/";

export const EMBED_SNIPPET =
  '<iframe src="https://www.rungaroo.com/embed/" title="Rungaroo daily word ladder" width="360" height="640" style="border:0;max-width:100%;" loading="lazy"></iframe>';

export const DAILY_STREAK_KEY = "rg_daily_streak_v1";

export interface DailyStreakSnapshot {
  current: number;
  max: number;
  lastDate: string;
}

export interface ShareGridInput {
  puzzleNo: number;
  dateLabel: string;
  wordLength: 4 | 5;
  steps: number;
  par: number;
}

export interface FriendChallengeLanding {
  steps: number;
  wordLength: 4 | 5 | null;
}

function safeInt(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
}

export function shareGridEmojis(steps: number, par: number): string {
  const n = safeInt(steps);
  const p = safeInt(par);
  let out = "";
  for (let i = 1; i <= n; i++) out += i <= p ? "🟩" : "🟨";
  return out;
}

export function resultVsPar(steps: number, par: number): string {
  const delta = safeInt(steps) - safeInt(par);
  if (delta === 0) return "On par";
  if (delta < 0) return `${-delta} under par`;
  return `${delta} over par`;
}

export function buildShareGridText(input: ShareGridInput): string {
  const steps = safeInt(input.steps);
  const par = safeInt(input.par);
  return [
    `Rungaroo #${safeInt(input.puzzleNo, 1)} · ${input.dateLabel}`,
    `Daily ${input.wordLength} · ${steps}/${par} · ${resultVsPar(steps, par)}`,
    shareGridEmojis(steps, par),
    SHARE_GRID_URL,
  ].join("\n");
}

export function shareGridLeaksWords(text: string, words: string[]): string[] {
  const hay = text.toUpperCase();
  return words
    .map((w) => w.trim().toUpperCase())
    .filter((w) => w.length >= 4 && hay.includes(w));
}

export function buildFriendChallengeUrl(steps: number, wordLength?: 4 | 5, baseUrl = "https://www.rungaroo.com/"): string {
  const n = Math.max(1, safeInt(steps, 1));
  const url = new URL(baseUrl, "https://www.rungaroo.com/");
  url.search = "";
  url.searchParams.set("challenge", String(n));
  url.searchParams.set("utm_source", "challenge");
  url.searchParams.set("utm_medium", "link");
  url.searchParams.set("utm_campaign", "rg_challenge");
  if (wordLength === 4 || wordLength === 5) url.searchParams.set("len", String(wordLength));
  return url.toString();
}

export function parseFriendChallenge(urlString: string): FriendChallengeLanding | null {
  try {
    const url = new URL(urlString, "https://www.rungaroo.com/");
    const raw = url.searchParams.get("challenge");
    if (!raw || !/^\d{1,2}$/.test(raw)) return null;
    const steps = parseInt(raw, 10);
    if (steps < 1 || steps > 50) return null;
    const lenRaw = url.searchParams.get("len");
    const wordLength = lenRaw === "5" ? 5 : lenRaw === "4" ? 4 : null;
    return { steps, wordLength };
  } catch {
    return null;
  }
}

export function friendChallengeBanner(steps: number): string {
  return `Your friend solved this in ${safeInt(steps, 1)} steps. Can you beat it?`;
}

export function readDailyStreak(storage: StorageLike): DailyStreakSnapshot {
  try {
    const raw = storage.getItem(DAILY_STREAK_KEY);
    if (!raw) return { current: 0, max: 0, lastDate: "" };
    const parsed = JSON.parse(raw) as Partial<DailyStreakSnapshot>;
    return {
      current: safeInt(parsed.current),
      max: Math.max(safeInt(parsed.current), safeInt(parsed.max)),
      lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : "",
    };
  } catch {
    return { current: 0, max: 0, lastDate: "" };
  }
}

export function writeDailyStreak(storage: StorageLike, snapshot: DailyStreakSnapshot): DailyStreakSnapshot {
  const next: DailyStreakSnapshot = {
    current: safeInt(snapshot.current),
    max: Math.max(safeInt(snapshot.current), safeInt(snapshot.max)),
    lastDate: snapshot.lastDate || "",
  };
  try {
    storage.setItem(DAILY_STREAK_KEY, JSON.stringify(next));
  } catch {
    // Quota or private-mode failures must never block play.
  }
  return next;
}

export function persistDailyStreak(
  storage: StorageLike,
  profile: { streak?: number; bestStreak?: number; lastDaily?: string },
): DailyStreakSnapshot {
  const stored = readDailyStreak(storage);
  const current = Math.max(safeInt(profile.streak), stored.current);
  const max = Math.max(safeInt(profile.bestStreak), stored.max, current);
  return writeDailyStreak(storage, {
    current: safeInt(profile.streak) || stored.current,
    max,
    lastDate: profile.lastDaily || stored.lastDate,
  });
}
