import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  EMBED_CREDIT_URL,
  EMBED_SNIPPET,
  SHARE_GRID_URL,
  buildFriendChallengeUrl,
  buildShareGridText,
  friendChallengeBanner,
  parseFriendChallenge,
  readDailyStreak,
  resultVsPar,
  shareGridEmojis,
  shareGridLeaksWords,
  persistDailyStreak,
  writeDailyStreak,
} from "../src/viral/dailyShare.ts";

function memoryStorage() {
  const mem = new Map<string, string>();
  return {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };
}

describe("Wordle-style share grid, par, streaks, challenge links, and embed", () => {
  it("builds a spoiler-free emoji grid with puzzle number, date, and steps vs par", () => {
    const text = buildShareGridText({
      puzzleNo: 19,
      dateLabel: "Dec 29, 2026",
      wordLength: 4,
      steps: 5,
      par: 4,
    });
    assert.equal(shareGridEmojis(5, 4), "🟩🟩🟩🟩🟨");
    assert.equal(resultVsPar(4, 4), "On par");
    assert.equal(resultVsPar(3, 4), "1 under par");
    assert.ok(text.includes("Rungaroo #19 · Dec 29, 2026"));
    assert.ok(text.includes("5/4"));
    assert.ok(text.includes("1 over par"));
    assert.ok(text.includes("🟩🟩🟩🟩🟨"));
    assert.ok(text.includes(SHARE_GRID_URL));
    assert.deepEqual(shareGridLeaksWords(text, ["COLD", "CORD", "CARD", "WARD", "WARM"]), []);
  });

  it("builds the requested challenge URL and recipient banner copy", () => {
    const url = buildFriendChallengeUrl(6, 5);
    assert.ok(url.startsWith("https://www.rungaroo.com/?"));
    assert.ok(url.includes("challenge=6"));
    assert.ok(url.includes("utm_source=challenge"));
    assert.ok(url.includes("utm_medium=link"));
    assert.ok(url.includes("utm_campaign=rg_challenge"));
    const parsed = parseFriendChallenge(url);
    assert.deepEqual(parsed, { steps: 6, wordLength: 5 });
    assert.equal(friendChallengeBanner(6), "Your friend solved this in 6 steps. Can you beat it?");
    assert.equal(parseFriendChallenge("https://www.rungaroo.com/?challenge=nope"), null);
  });

  it("keeps current and max streak in localStorage only", () => {
    const storage = memoryStorage();
    writeDailyStreak(storage, { current: 2, max: 4, lastDate: "2026-12-28" });
    const synced = persistDailyStreak(storage, { streak: 3, bestStreak: 4, lastDaily: "2026-12-29" });
    assert.equal(synced.current, 3);
    assert.equal(synced.max, 4);
    assert.equal(readDailyStreak(storage).lastDate, "2026-12-29");
  });

  it("ships the embed page, credit link, snippet, and new GA4 event names without changing the measurement id", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    const embed = fs.readFileSync(path.join(root, "embed", "index.html"), "utf8");
    assert.ok(html.includes('var GA_ID = "G-1YW2JEB88B"'));
    assert.ok(html.includes('gtag("event", "page_view"'));
    assert.ok(html.includes("share_click"));
    assert.ok(html.includes("challenge_create"));
    assert.ok(html.includes("challenge_open"));
    assert.ok(html.includes("embed_copy"));
    assert.ok(html.includes("Challenge a friend"));
    assert.ok(html.includes("Embed this"));
    assert.ok(html.includes(SHARE_GRID_URL) || html.includes("utm_campaign=rg_share"));
    assert.ok(embed.includes("Daily word ladder by Rungaroo"));
    assert.ok(embed.includes(EMBED_CREDIT_URL.replace(/&/g, "&amp;")) || embed.includes(EMBED_CREDIT_URL));
    assert.ok(embed.includes("/?embed=1"));
    assert.ok(html.includes("Rungaroo: Free Daily Word Ladder Puzzle, 4 and 5 Letters"));
    assert.ok(EMBED_SNIPPET.includes("https://www.rungaroo.com/embed/"));
    assert.ok(!html.includes("googletagmanager.com/gtag/js?id=G-") || html.includes("G-1YW2JEB88B"));
  });
});
