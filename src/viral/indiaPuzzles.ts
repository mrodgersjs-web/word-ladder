/**
 * 28 dictionary-verified Rungaroo India daily & campaign word-ladder puzzles.
 * Zero external dependencies. Classic-mode challenge deep-link catalog.
 */

import type { LadderLength } from "./types.ts";

export interface IndiaPuzzleEntry {
  day: number;
  id: string;
  slug: string;
  wordLength: LadderLength;
  startWord: string;
  targetWord: string;
  par: number;
  theme: string;
  cityBattle: string;
}

export const INDIA_PUZZLES_28: readonly IndiaPuzzleEntry[] = [
  { day: 1, id: "IN-PUZ-01", slug: "in_d01_cold_warm", wordLength: 4, startWord: "COLD", targetWord: "WARM", par: 4, theme: "Morning Chai Warm-Up", cityBattle: "Bengaluru vs Mumbai" },
  { day: 2, id: "IN-PUZ-02", slug: "in_d02_head_tail", wordLength: 4, startWord: "HEAD", targetWord: "TAIL", par: 5, theme: "Cricket Coin Toss", cityBattle: "Mumbai vs Chennai" },
  { day: 3, id: "IN-PUZ-03", slug: "in_d03_fast_goal", wordLength: 4, startWord: "FAST", targetWord: "GOAL", par: 5, theme: "Bengaluru Metro Sprint", cityBattle: "Bengaluru vs Delhi NCR" },
  { day: 4, id: "IN-PUZ-04", slug: "in_d04_seed_leaf", wordLength: 4, startWord: "SEED", targetWord: "LEAF", par: 4, theme: "Assam & Darjeeling Tea Break", cityBattle: "Kolkata vs Bengaluru" },
  { day: 5, id: "IN-PUZ-05", slug: "in_d05_train_crown", wordLength: 5, startWord: "TRAIN", targetWord: "CROWN", par: 4, theme: "Express Rail Challenge (Daily 5)", cityBattle: "Delhi NCR vs Mumbai" },
  { day: 6, id: "IN-PUZ-06", slug: "in_d06_mind_gold", wordLength: 4, startWord: "MIND", targetWord: "GOLD", par: 3, theme: "CAT / UPSC Verbal Sprint", cityBattle: "Pune vs Hyderabad" },
  { day: 7, id: "IN-PUZ-07", slug: "in_d07_plant_drink", wordLength: 5, startWord: "PLANT", targetWord: "DRINK", par: 4, theme: "Sunday Filter Coffee & Chai (Daily 5)", cityBattle: "Chennai vs Bengaluru" },
  { day: 8, id: "IN-PUZ-08", slug: "in_d08_boat_land", wordLength: 4, startWord: "BOAT", targetWord: "LAND", par: 5, theme: "Mumbai Harbor Ferry", cityBattle: "Mumbai vs Kochi" },
  { day: 9, id: "IN-PUZ-09", slug: "in_d09_milk_cake", wordLength: 4, startWord: "MILK", targetWord: "CAKE", par: 4, theme: "Irani Cafe Chai Break", cityBattle: "Pune vs Mumbai" },
  { day: 10, id: "IN-PUZ-10", slug: "in_d10_water_power", wordLength: 5, startWord: "WATER", targetWord: "POWER", par: 5, theme: "Monsoon Hydro Grid (Daily 5)", cityBattle: "Hyderabad vs Bengaluru" },
  { day: 11, id: "IN-PUZ-11", slug: "in_d11_rain_sand", wordLength: 4, startWord: "RAIN", targetWord: "SAND", par: 4, theme: "Goa Coastal Escape", cityBattle: "Mumbai vs Bengaluru" },
  { day: 12, id: "IN-PUZ-12", slug: "in_d12_stone_scale", wordLength: 5, startWord: "STONE", targetWord: "SCALE", par: 5, theme: "Jaipur Heritage Architecture (Daily 5)", cityBattle: "Jaipur vs Delhi NCR" },
  { day: 13, id: "IN-PUZ-13", slug: "in_d13_team_play", wordLength: 4, startWord: "TEAM", targetWord: "PLAY", par: 4, theme: "Cricket Match Night Strategy", cityBattle: "Ahmedabad vs Mumbai" },
  { day: 14, id: "IN-PUZ-14", slug: "in_d14_east_west", wordLength: 4, startWord: "EAST", targetWord: "WEST", par: 4, theme: "Kolkata to Mumbai Pan-India Finale", cityBattle: "Kolkata vs Mumbai" },
  { day: 15, id: "IN-PUZ-15", slug: "in_d15_chai_gold", wordLength: 4, startWord: "CHAI", targetWord: "GOLD", par: 5, theme: "Morning Masala Chai Challenge", cityBattle: "Mumbai vs Bengaluru" },
  { day: 16, id: "IN-PUZ-16", slug: "in_d16_king_rule", wordLength: 4, startWord: "KING", targetWord: "RULE", par: 4, theme: "Chennai Chess Grandmaster Duel", cityBattle: "Chennai vs Bengaluru" },
  { day: 17, id: "IN-PUZ-17", slug: "in_d17_peak_base", wordLength: 4, startWord: "PEAK", targetWord: "BASE", par: 5, theme: "Himalayan Trek Weekend", cityBattle: "Delhi NCR vs Chandigarh" },
  { day: 18, id: "IN-PUZ-18", slug: "in_d18_star_moon", wordLength: 4, startWord: "STAR", targetWord: "MOON", par: 5, theme: "ISRO Chandrayaan Space Quiz", cityBattle: "Bengaluru vs Thiruvananthapuram" },
  { day: 19, id: "IN-PUZ-19", slug: "in_d19_lamp_fire", wordLength: 4, startWord: "LAMP", targetWord: "FIRE", par: 4, theme: "Evening Chai & Diya Sprint", cityBattle: "Jaipur vs Ahmedabad" },
  { day: 20, id: "IN-PUZ-20", slug: "in_d20_rich_fame", wordLength: 4, startWord: "RICH", targetWord: "FAME", par: 4, theme: "Bengaluru Startup Pitch Warm-Up", cityBattle: "Bengaluru vs Gurugram" },
  { day: 21, id: "IN-PUZ-21", slug: "in_d21_code_live", wordLength: 4, startWord: "CODE", targetWord: "LIVE", par: 3, theme: "Friday Prod Deploy Sprint", cityBattle: "Hyderabad vs Bengaluru" },
  { day: 22, id: "IN-PUZ-22", slug: "in_d22_smoke_spark", wordLength: 5, startWord: "SMOKE", targetWord: "SPARK", par: 4, theme: "Bengaluru Builder Brain-Starter (Daily 5)", cityBattle: "Bengaluru vs Pune" },
  { day: 23, id: "IN-PUZ-23", slug: "in_d23_dream_crown", wordLength: 5, startWord: "DREAM", targetWord: "CROWN", par: 6, theme: "UPSC & CAT Marathon Ladder (Daily 5)", cityBattle: "Delhi NCR vs Lucknow" },
  { day: 24, id: "IN-PUZ-24", slug: "in_d24_flour_bread", wordLength: 5, startWord: "FLOUR", targetWord: "BREAD", par: 6, theme: "Sunday Irani Bakery Classic (Daily 5)", cityBattle: "Mumbai vs Pune" },
  { day: 25, id: "IN-PUZ-25", slug: "in_d25_shark_whale", wordLength: 5, startWord: "SHARK", targetWord: "WHALE", par: 3, theme: "Founder Pitch Night Duel (Daily 5)", cityBattle: "Mumbai vs Delhi NCR" },
  { day: 26, id: "IN-PUZ-26", slug: "in_d26_short_sharp", wordLength: 5, startWord: "SHORT", targetWord: "SHARP", par: 3, theme: "60-Second Standup Speed-Run (Daily 5)", cityBattle: "Hyderabad vs Chennai" },
  { day: 27, id: "IN-PUZ-27", slug: "in_d27_shine_spark", wordLength: 5, startWord: "SHINE", targetWord: "SPARK", par: 4, theme: "Evening Commute Brain Reset (Daily 5)", cityBattle: "Kolkata vs Bengaluru" },
  { day: 28, id: "IN-PUZ-28", slug: "in_d28_bloom_bread", wordLength: 5, startWord: "BLOOM", targetWord: "BREAD", par: 4, theme: "Monsoon Harvest Finale (Daily 5)", cityBattle: "Kochi vs Bengaluru" },
];

export function findIndiaPuzzle(slugOrId: string | null | undefined): IndiaPuzzleEntry | null {
  if (!slugOrId) return null;
  const norm = String(slugOrId).trim().toLowerCase();
  for (const p of INDIA_PUZZLES_28) {
    if (p.slug === norm || p.id.toLowerCase() === norm) return p;
  }
  return null;
}

export function getTodayIndiaPuzzle(now: Date = new Date()): IndiaPuzzleEntry {
  const istMs = now.getTime() + 5.5 * 3600 * 1000;
  const istDay = Math.floor(istMs / 86400000);
  const idx = ((istDay % INDIA_PUZZLES_28.length) + INDIA_PUZZLES_28.length) % INDIA_PUZZLES_28.length;
  return INDIA_PUZZLES_28[idx]!;
}

export function getIstDateIso(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface IndiaDailyInvite {
  puzzle: IndiaPuzzleEntry;
  url: string;
  text: string;
  href: string;
}

export function buildIndiaChallengeWhatsAppInvite(
  puzzle: IndiaPuzzleEntry,
  refCode: string | null,
  baseUrl = "https://www.rungaroo.com/",
): IndiaDailyInvite {
  let target: URL;
  try {
    target = new URL(baseUrl);
  } catch {
    target = new URL("https://www.rungaroo.com/");
  }
  target.searchParams.set("c", puzzle.slug);
  if (refCode) {
    target.searchParams.set("ref", refCode);
    target.searchParams.set("utm_source", "whatsapp");
    target.searchParams.set("utm_medium", "friends_invite");
  }
  const url = target.toString();
  const text = [
    `🪜 Rungaroo India Challenge · Day ${puzzle.day}`,
    `${puzzle.startWord} → ${puzzle.targetWord} (Par ${puzzle.par} · ${puzzle.cityBattle})`,
    `Can you climb it in ${puzzle.par} rungs?`,
    url,
  ].join("\n");
  return {
    puzzle,
    url,
    text,
    href: `https://wa.me/?text=${encodeURIComponent(text)}`,
  };
}
