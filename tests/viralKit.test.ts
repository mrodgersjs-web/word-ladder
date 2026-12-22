import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, it } from "node:test";
import {
  assertSpoilerFree,
  auditMobileLayout,
  buildChallengeUrl,
  buildPathFingerprint,
  buildWhatsAppShareBundle,
  compareChallengeAttempt,
  computeSafeToastRect,
  createChallengePayload,
  createMemoryStorage,
  INDIA_PUZZLES_28,
  findIndiaPuzzle,
  createRungarooViralRuntime,
  decodeChallengeToken,
  deriveSaltedRefCode,
  encodeChallengeToken,
  formatBadgeProgress,
  formatDuration,
  generateShareCard,
  inferChannelFromRef,
  isPwaLaunch,
  parseChallengeFromUrl,
  parseLandingChallengeInfo,
  rectsOverlap,
  ReferralTracker,
  renderShareCardToPngBlob,
  StreakStore,
} from "../src/viral/index.ts";
import type { MobileLayoutSnapshot, PuzzleOutcome, ReferralEvent } from "../src/viral/types.ts";

const CLASSIC_WIN: PuzzleOutcome = {
  puzzleNo: 12,
  dateIso: "2026-12-22",
  mode: "classic",
  wordLength: 4,
  theme: "Winter warm-up",
  startWord: "COLD",
  targetWord: "WARM",
  moves: ["CORD", "CARD", "WARD", "WARM"],
  par: 4,
  solved: true,
  rungo: false,
  hintsUsed: 0,
  undosUsed: 0,
  elapsedSeconds: 47,
  streakDays: 6,
  pointsEarned: 100,
};

const NEAR_MISS_WIN: PuzzleOutcome = {
  ...CLASSIC_WIN,
  moves: ["CORD", "CORN", "CARN", "CARD", "WARD", "WARM"],
  par: 5,
  elapsedSeconds: 83,
  streakDays: 12,
};

const KIDS_WIN: PuzzleOutcome = {
  ...CLASSIC_WIN,
  mode: "kids",
  theme: "Farm Friends",
  startWord: "DUCK",
  targetWord: "FARM",
  moves: ["DARK", "FARK", "FARM"],
  par: 6,
  rungo: true,
  streakDays: 3,
};

describe("1-Tap WhatsApp Emoji Ladder Share Card (I22)", () => {
  it("builds a spoiler-free wa.me/?text=... URL with emoji grid, Path ID, streak, and challenge deep link", () => {
    const wa = buildWhatsAppShareBundle(CLASSIC_WIN, { refCode: "r_ABCD1234" });

    assert.ok(wa.href.startsWith("https://wa.me/?text="));
    const decoded = decodeURIComponent(wa.href.slice("https://wa.me/?text=".length));
    assert.equal(decoded, wa.text);
    assert.ok(wa.text.includes("Rungaroo #12 (4L)"));
    assert.ok(wa.text.includes("COLD → WARM"));
    assert.ok(wa.text.includes("🔥 6d streak"));
    assert.ok(wa.text.includes(wa.fingerprint.id));
    assert.ok(wa.text.includes("🟩🟩🟩🟩"));
    assert.ok(wa.challengeUrl.includes("?c="));
    assert.ok(wa.challengeUrl.includes("ref=r_ABCD1234"));
    assert.ok(wa.challengeUrl.includes("utm_source=whatsapp"));

    // Strictly spoiler-free: no intermediate move word may leak
    assert.deepEqual(assertSpoilerFree(wa.text, CLASSIC_WIN), {
      safe: true,
      leakedWords: [],
    });
  });

  it("frames 1-over-par near misses positively and builds Story + OG SVG cards", async () => {
    const fp = buildPathFingerprint(NEAR_MISS_WIN);
    assert.equal(fp.isNearMiss, true);
    assert.match(fp.headline, /1 Over Par/i);

    const og = generateShareCard(CLASSIC_WIN, { format: "og_16_9", refCode: "r_WXYZ9876" });
    const story = generateShareCard(CLASSIC_WIN, { format: "story_9_16", refCode: "r_WXYZ9876" });
    assert.equal(og.width, 1200);
    assert.equal(og.height, 630);
    assert.equal(story.width, 1080);
    assert.equal(story.height, 1920);
    assert.ok(og.svg.includes("#103C3A"));
    assert.ok(story.svg.includes("RUNGAROO™"));
    assert.equal(assertSpoilerFree(og.svg, CLASSIC_WIN).safe, true);
    assert.equal(assertSpoilerFree(story.svg, CLASSIC_WIN).safe, true);

    let drawn = false;
    const mockCanvas = {
      width: 1200,
      height: 630,
      getContext: () => ({
        drawImage: () => {
          drawn = true;
        },
      }),
      toBlob: (cb: (b: Blob | null) => void) => {
        cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
      },
    } as unknown as HTMLCanvasElement;
    const mockImage: {
      onload: (() => void) | null;
      onerror: (() => void) | null;
      src: string;
    } = {
      onload: null,
      onerror: null,
      set src(_v: string) {
        queueMicrotask(() => mockImage.onload?.());
      },
    };
    const blob = await renderShareCardToPngBlob(og, {
      createCanvas: () => mockCanvas,
      createImage: () => mockImage as unknown as HTMLImageElement,
    });
    assert.equal(drawn, true);
    assert.equal(blob.type, "image/png");
    assert.equal(formatDuration(65), "1:05");
  });

  it("hard-strips refCode and UTM tracking from Kids mode WhatsApp/share links", () => {
    const wa = buildWhatsAppShareBundle(KIDS_WIN, { refCode: "r_SHOULDDROP" });
    assert.equal(wa.refCode, null);
    assert.ok(!wa.challengeUrl.includes("ref="));
    assert.ok(!wa.challengeUrl.includes("utm_source="));
  });
});

describe("?ref= Salted Attribution & Friend Challenge Deep Links", () => {
  it("derives deterministic zero-PII salted anonymous ref codes", () => {
    const a = deriveSaltedRefCode("0123456789abcdef0123456789abcdef");
    const b = deriveSaltedRefCode("0123456789abcdef0123456789abcdef");
    const c = deriveSaltedRefCode("fedcba9876543210fedcba9876543210");
    assert.match(a, /^r_[A-Z0-9]{8}$/);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it("round-trips signed ?c=&ref= links, rejects tampering, and pre-fills opponent rungs", () => {
    const url = buildChallengeUrl(CLASSIC_WIN, {
      refCode: "r_PLAYER01",
      channel: "whatsapp",
    });
    assert.ok(url.length < 280);

    const landing = parseLandingChallengeInfo(url, "classic");
    assert.equal(landing.hasChallenge, true);
    assert.equal(landing.isSigned, true);
    assert.equal(landing.startWord, "COLD");
    assert.equal(landing.targetWord, "WARM");
    assert.equal(landing.challengerMoves, 4);
    assert.equal(landing.challengerPar, 4);
    assert.equal(landing.refCode, "r_PLAYER01");
    assert.match(landing.hudTargetText ?? "", /Beat friend: 4 rungs/);

    const payload = createChallengePayload(CLASSIC_WIN, "r_PLAYER01");
    const tampered = encodeChallengeToken({ ...payload, mv: 1 });
    assert.equal(decodeChallengeToken(tampered).ok, false);

    // Campaign / India Reel ?c=in_d01_cold_warm&ref=wa_bengaluru_d01 fallback
    const indiaUrl = "https://www.rungaroo.com/?c=in_d01_cold_warm&ref=wa_bengaluru_d01&rungs=4&par=4";
    const indiaLanding = parseLandingChallengeInfo(indiaUrl, "classic");
    assert.equal(indiaLanding.hasChallenge, true);
    assert.equal(indiaLanding.startWord, "COLD");
    assert.equal(indiaLanding.targetWord, "WARM");
    assert.equal(indiaLanding.challengerMoves, 4);
    assert.equal(indiaLanding.refCode, "wa_bengaluru_d01");
  });

  it("computes head-to-head challenge verdicts and blocks self-referral + Kids tracking", () => {
    const challenger = createChallengePayload(CLASSIC_WIN, "r_FRIEND99");
    assert.equal(
      compareChallengeAttempt(challenger, { ...CLASSIC_WIN, elapsedSeconds: 30 }).verdict,
      "beat",
    );
    assert.equal(compareChallengeAttempt(challenger, CLASSIC_WIN).verdict, "tied");
    assert.equal(
      compareChallengeAttempt(challenger, {
        ...CLASSIC_WIN,
        moves: ["CORD", "CORN", "CARD", "WARD", "WARM"],
      }).verdict,
      "trailed",
    );
    assert.equal(
      compareChallengeAttempt(challenger, { ...CLASSIC_WIN, solved: false }).verdict,
      "incomplete",
    );

    const senderStorage = createMemoryStorage();
    const sender = new ReferralTracker(senderStorage);
    const senderRef = sender.getOrCreateRefCode({ mode: "classic", analyticsConsent: true });
    assert.ok(senderRef && /^r_[A-Z0-9]{8}$/.test(senderRef));
    if (!senderRef) throw new Error("Expected senderRef");

    const url = buildChallengeUrl(CLASSIC_WIN, { refCode: senderRef, channel: "whatsapp" });
    assert.equal(
      sender.captureInboundUrl(url, { mode: "classic", analyticsConsent: true }).reason,
      "self_referral",
    );

    const friend = new ReferralTracker(createMemoryStorage());
    const inbound = friend.captureInboundUrl(url, { mode: "classic", analyticsConsent: true });
    assert.equal(inbound.attributed, true);
    assert.equal(inbound.refCode, senderRef);

    // Hard COPPA block in Kids mode
    const kidsTracker = new ReferralTracker(createMemoryStorage());
    assert.equal(kidsTracker.getOrCreateRefCode({ mode: "kids", analyticsConsent: true }), null);
    assert.equal(
      kidsTracker.captureInboundUrl(url, { mode: "kids", analyticsConsent: true }).reason,
      "kids_mode_blocked",
    );
    const parsedKids = parseChallengeFromUrl(
      `${buildChallengeUrl(KIDS_WIN)}&ref=r_POISON99&utm_source=tiktok`,
    );
    assert.equal(parsedKids.refCode, null);
    assert.equal(parsedKids.utmSource, null);
  });

  it("computes K-factor accurately across WhatsApp invites and referred solves", () => {
    const events: ReferralEvent[] = [];
    for (let u = 1; u <= 10; u++) {
      const refCode = `r_USR${String(u).padStart(5, "0")}`;
      for (let k = 1; k <= 4; k++) {
        events.push({
          type: "whatsapp_share_clicked",
          ts: "2026-12-22T02:30:00Z",
          puzzleNo: 10 + k,
          mode: "classic",
          refCode,
          channel: "whatsapp",
        });
      }
    }
    for (let s = 1; s <= 14; s++) {
      const refCode = `r_USR${String(((s - 1) % 10) + 1).padStart(5, "0")}`;
      const puzzleNo = 10 + Math.floor((s - 1) / 10) + 1;
      events.push(
        { type: "challenge_link_opened", ts: "2026-12-22T02:35:00Z", puzzleNo, mode: "classic", refCode, channel: "whatsapp" },
        { type: "referred_puzzle_started", ts: "2026-12-22T02:36:00Z", puzzleNo, mode: "classic", refCode, channel: "whatsapp" },
        { type: "referred_puzzle_solved", ts: "2026-12-22T02:38:00Z", puzzleNo, mode: "classic", refCode, channel: "whatsapp" },
      );
    }
    const snap = ReferralTracker.computeKFactor(events, 10);
    assert.equal(snap.kFactor, 1.4);
    assert.equal(snap.meetsTargetK12, true);
  });
});

describe("Daily Streak & Local Progress Persistence + Mobile Layout Guard", () => {
  it("persists consecutive daily streaks, survives corrupt JSON, and syncs profile stats", () => {
    const storage = createMemoryStorage();
    let fakeNow = new Date(2026, 11, 21, 12, 0, 0);
    const store = new StreakStore(storage, () => fakeNow);

    const day1 = store.recordDailySolve("classic", "2026-12-21");
    assert.equal(day1.streak, 1);
    assert.equal(day1.bestStreak, 1);

    // Same day repeat solve keeps streak at 1
    const day1Repeat = store.recordDailySolve("classic", "2026-12-21");
    assert.equal(day1Repeat.streak, 1);

    // Next day increments to 2
    fakeNow = new Date(2026, 11, 22, 12, 0, 0);
    const day2 = store.recordDailySolve("classic", "2026-12-22");
    assert.equal(day2.streak, 2);
    assert.equal(day2.bestStreak, 2);
    assert.match(store.formatBadgeLabel(day2), /2-day streak/);

    // Syncing with higher profile streak reconciles upward
    const synced = store.syncWithProfile("classic", {
      streak: 5,
      bestStreak: 9,
      lastDaily: "2026-12-22",
      solved: 14,
    });
    assert.equal(synced.streak, 5);
    assert.equal(synced.bestStreak, 9);

    // Corrupt storage recovers cleanly
    storage.setItem("rg_streak_v1_classic", "{bad json");
    assert.equal(store.read("classic").streak, 0);
  });

  it("prevents mobile toast collisions and NaN% badge regressions across 320-430px viewports", () => {
    assert.deepEqual(formatBadgeProgress(undefined, 10), {
      current: 0,
      target: 10,
      pct: 0,
      done: false,
      labelLeft: "0 / 10",
      labelRight: "0%",
    });
    assert.equal(formatBadgeProgress(Number.NaN, 25).labelRight, "0%");

    const headerRect = { x: 0, y: 0, w: 390, h: 52 };
    const chipRect = { x: 123, y: 58, w: 144, h: 32 };
    const consentRect = { x: 12, y: 722, w: 366, h: 110 };
    const safeToast = computeSafeToastRect({
      viewportWidth: 390,
      viewportHeight: 844,
      headerRect,
      playerChipRect: chipRect,
      consentRect,
      isInGame: false,
      toastWidth: 220,
      toastHeight: 40,
    });
    assert.equal(rectsOverlap(safeToast, chipRect), false);
    const audit = auditMobileLayout({
      viewportWidth: 390,
      viewportHeight: 844,
      scrollWidth: 390,
      isInGame: false,
      headerRect,
      playerChipRect: chipRect,
      toastRect: safeToast,
      consentRect,
      dailyPrimaryCtaRect: { x: 10, y: 120, w: 370, h: 68 },
      footerButtonsRect: null,
    } as MobileLayoutSnapshot);
    assert.equal(audit.passed, true);
  });

  it("runtime bridge and built viral.js bundle execute cleanly in a browser-like VM", () => {
    const rt = createRungarooViralRuntime(createMemoryStorage());
    const wa = rt.buildWhatsAppShare(CLASSIC_WIN);
    assert.ok(wa.href.startsWith("https://wa.me/?text="));
    const friendRt = createRungarooViralRuntime(createMemoryStorage());
    const landed = friendRt.captureLandingChallenge(wa.challengeUrl, "classic", true);
    assert.equal(landed.hasChallenge, true);
    assert.equal(landed.challengerMoves, 4);

    const bundlePath = path.resolve(import.meta.dirname, "..", "viral.js");
    if (fs.existsSync(bundlePath)) {
      const code = fs.readFileSync(bundlePath, "utf8");
      const mem = new Map<string, string>();
      const fakeWindow: Record<string, unknown> = {};
      const sandbox = {
        window: fakeWindow,
        globalThis: fakeWindow,
        URL,
        TextEncoder,
        TextDecoder,
        btoa,
        atob,
        localStorage: {
          getItem: (k: string) => (mem.has(k) ? mem.get(k) : null),
          setItem: (k: string, v: string) => mem.set(k, String(v)),
          removeItem: (k: string) => mem.delete(k),
        },
        crypto: globalThis.crypto,
      };
      vm.runInNewContext(code, sandbox, { filename: "viral.js" });
      const api = fakeWindow.RungarooViral as ReturnType<typeof createRungarooViralRuntime>;
      assert.ok(api && typeof api.buildWhatsAppShare === "function");
      const smokeWa = api.buildWhatsAppShare(CLASSIC_WIN);
      assert.ok(smokeWa.href.startsWith("https://wa.me/?text="));
    }
  });

  it("resolves all 28 dictionary-verified India puzzles via ?c=&ref= in Classic mode and hard-blocks Kids mode", () => {
    assert.equal(INDIA_PUZZLES_28.length, 28);
    const fourL = INDIA_PUZZLES_28.filter((p) => p.wordLength === 4).length;
    const fiveL = INDIA_PUZZLES_28.filter((p) => p.wordLength === 5).length;
    assert.equal(fourL, 17);
    assert.equal(fiveL, 11);

    for (const p of INDIA_PUZZLES_28) {
      assert.equal(findIndiaPuzzle(p.slug)?.id, p.id);
      const url = `https://www.rungaroo.com/?c=${p.slug}&ref=wa_india_d${p.day}`;
      const classic = parseLandingChallengeInfo(url, "classic");
      assert.equal(classic.hasChallenge, true);
      assert.equal(classic.startWord, p.startWord);
      assert.equal(classic.targetWord, p.targetWord);
      assert.equal(classic.challengerPar, p.par);
      assert.equal(classic.wordLength, p.wordLength);

      const kids = parseLandingChallengeInfo(url, "kids");
      assert.equal(kids.hasChallenge, false);
      assert.equal(kids.refCode, null);
    }
  });

  it("reconciles RW-1216c Friends + Pass the Ladder (pinned START->GOAL banner, backtracking, mode sync) with viral kit and validates all 28 India puzzles in live WLEngine", () => {
    const html = fs.readFileSync(path.resolve(import.meta.dirname, "..", "index.html"), "utf8");
    assert.ok(html.includes('<link rel="canonical" href="https://www.rungaroo.com/">'));
    assert.ok(html.includes('<link rel="manifest" href="/manifest.json">'));
    assert.ok(html.includes('<script src="viral.js"></script>'));
    assert.ok(html.includes('PASS_API = "https://play.rungaroo.com"'));
    assert.ok(html.includes('id="rotate-lock"'));
    assert.ok(html.includes('id="view-friends"'));
    assert.ok(html.includes('id="tab-friends"'));
    assert.ok(html.includes('id="m-pair"'));
    assert.ok(html.includes('body[data-mscreen="game"] .ga-consent,body[data-pass-game="1"] .ga-consent{display:none}'));
    // RW-1216b + RW-1216c Pass the Ladder features
    assert.ok(html.includes('class="pw-goal"'), "missing RW-1216b pinned START->GOAL turn banner");
    assert.ok(html.includes('brd.style.justifyContent = "flex-start"'), "missing RW-1216b overflow top-pin fix");
    assert.ok(html.includes("if (!this.o.pass)"), "missing RW-1216c Pass the Ladder backtracking allowance");
    assert.ok(html.includes('Switched to Kids mode for this game'), "missing RW-1216c sgToGame Kids mode sync");
    assert.ok(html.includes('Switched to Classic mode for this game'), "missing RW-1216c sgToGame Classic mode sync");
    assert.ok(html.includes('if (m === "kids") {\n      ["pass-wa-share", "pass-wa-share-m"]'), "missing Kids mode cleanup for Pass WhatsApp CTA in applyMode");

    // Backtracked Pass the Ladder path must generate a valid spoiler-free WhatsApp share card
    const backtrackedPassWin: PuzzleOutcome = {
      ...CLASSIC_WIN,
      moves: ["CORD", "COLD", "CORD", "CARD", "WARD", "WARM"],
      rungo: false,
    };
    const btShare = buildWhatsAppShareBundle(backtrackedPassWin, { refCode: "r_PASSBACK" });
    assert.ok(btShare.href.startsWith("https://wa.me/?text="));
    assert.equal(assertSpoilerFree(btShare.text, backtrackedPassWin).safe, true);

    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
    const dictScript = scripts.find((s) => s.includes("WL_KDEF") || s.includes("v4Extra"));
    const engScript = scripts.find((s) => s.includes("window.WLEngine"));
    assert.ok(dictScript && engScript);

    const fakeWindow: Record<string, unknown> = {
      location: { href: "https://www.rungaroo.com/", hash: "", search: "" },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    };
    const sandbox = {
      window: fakeWindow,
      globalThis: fakeWindow,
      localStorage: fakeWindow.localStorage,
      location: fakeWindow.location,
      Date, Math, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON, parseInt, parseFloat, isNaN, isFinite,
    };
    vm.runInNewContext(dictScript, sandbox);
    vm.runInNewContext(engScript, sandbox);

    const engine = fakeWindow.WLEngine as {
      build: string;
      isValid: (w: string, len: number) => boolean;
      rungoPath: (s: string, t: string, len: number) => string[] | null;
    };
    assert.equal(engine.build, "RW-1216c");
    for (const p of INDIA_PUZZLES_28) {
      const s = p.startWord.toLowerCase();
      const t = p.targetWord.toLowerCase();
      assert.equal(engine.isValid(s, p.wordLength), true, `${p.id} start ${s}`);
      assert.equal(engine.isValid(t, p.wordLength), true, `${p.id} target ${t}`);
      const rungo = engine.rungoPath(s, t, p.wordLength);
      assert.ok(rungo && rungo.length - 1 <= p.par, `${p.id} rungo path missing or > par`);
    }
  });

  it("infers Reel/Creator/WhatsApp channels, buffers & flushes Classic-only GA4 telemetry, enforces Kids COPPA block, and ships valid Android PWA icons", () => {
    assert.equal(inferChannelFromRef("ig_reel_s1"), "instagram_reel");
    assert.equal(inferChannelFromRef("cr_english_with_geet"), "creator");
    assert.equal(inferChannelFromRef("yt_shorts_04"), "youtube");
    assert.equal(inferChannelFromRef("wa_chai_s2"), "whatsapp");
    assert.equal(inferChannelFromRef("r_ABCD1234", "copy_link"), "copy_link");

    const rt = createRungarooViralRuntime(createMemoryStorage());
    const reelUrl = "https://www.rungaroo.com/?c=in_d15_chai_gold&ref=ig_reel_s2";
    const info = rt.captureLandingChallenge(reelUrl, "classic", false);
    assert.equal(info.hasChallenge, true);
    assert.equal(info.campaignTag, "in_d15_chai_gold");
    assert.equal(rt.getInboundAttribution()?.channel, "instagram_reel");
    assert.equal(rt.getInboundAttribution()?.campaignTag, "in_d15_chai_gold");
    assert.equal(rt.getPendingTelemetryCount(), 1);

    const emitted: Array<{ name: string; params: Record<string, string | number> }> = [];
    const sink = (name: string, params: Record<string, string | number>) => {
      emitted.push({ name, params });
    };

    // Consent false must never flush
    assert.equal(rt.flushTelemetry(sink, "classic", false), 0);
    assert.equal(emitted.length, 0);
    assert.equal(rt.getPendingTelemetryCount(), 1);

    // Consent granted in Classic mode flushes buffered landing event once
    assert.equal(rt.flushTelemetry(sink, "classic", true), 1);
    assert.equal(rt.getPendingTelemetryCount(), 0);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0]?.name, "viral_challenge_opened");
    assert.equal(emitted[0]?.params.channel, "instagram_reel");
    assert.equal(emitted[0]?.params.ref_code, "ig_reel_s2");
    assert.equal(emitted[0]?.params.campaign_tag, "in_d15_chai_gold");

    // Subsequent Classic event streams immediately to active consented sink
    rt.recordEvent("classic", "whatsapp_share_clicked", 15, "whatsapp", {
      refCode: "r_PLAYER01",
      fingerprintId: "FP-15C5",
    });
    assert.equal(emitted.length, 2);
    assert.equal(emitted[1]?.name, "viral_whatsapp_share");
    assert.equal(emitted[1]?.params.fingerprint_id, "FP-15C5");

    // Switching to Kids mode hard-blocks telemetry and purges any pending queue
    const kidsRt = createRungarooViralRuntime(createMemoryStorage());
    kidsRt.captureLandingChallenge("https://www.rungaroo.com/?c=in_d01_cold_warm&ref=cr_creator1", "classic", false);
    assert.equal(kidsRt.getPendingTelemetryCount(), 1);
    assert.equal(kidsRt.flushTelemetry(sink, "kids", true), 0);
    assert.equal(kidsRt.getPendingTelemetryCount(), 0);
    assert.equal(kidsRt.recordEvent("kids", "whatsapp_share_clicked", 1, "whatsapp"), false);
    assert.equal(emitted.length, 2);

    // Explicit decline clears buffer and detaches sink
    rt.clearTelemetry();
    rt.recordEvent("classic", "challenge_link_copied", 15, "copy_link");
    assert.equal(emitted.length, 2);

    // Android Chrome PWA icons (192x192 any, 512x512 any, 512x512 maskable)
    const root = path.resolve(import.meta.dirname, "..");
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8")) as {
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    const iconChecks = [
      ["/icon-192.png", 192, "any"],
      ["/icon-512.png", 512, "any"],
      ["/icon-maskable-512.png", 512, "maskable"],
    ] as const;
    for (const [src, sz, purpose] of iconChecks) {
      const entry = manifest.icons.find((i) => i.src === src && i.purpose === purpose);
      assert.ok(entry, `Missing manifest entry ${src} (${purpose})`);
      const buf = fs.readFileSync(path.join(root, src.slice(1)));
      assert.equal(buf.readUInt32BE(0), 0x89504e47);
      assert.equal(buf.readUInt32BE(16), sz);
      assert.equal(buf.readUInt32BE(20), sz);
    }
  });

  it("supports offline PWA service worker contract and Classic-only consent-gated PWA install/launch telemetry without skewing K-factor", () => {
    assert.equal(isPwaLaunch("https://www.rungaroo.com/?source=pwa", false), true);
    assert.equal(isPwaLaunch("https://www.rungaroo.com/", true), true);
    assert.equal(isPwaLaunch("https://www.rungaroo.com/?c=in_d01_cold_warm&ref=ig_reel_s1", false), false);

    const rt = createRungarooViralRuntime(createMemoryStorage());
    const emitted: Array<{ name: string; params: Record<string, string | number> }> = [];
    const sink = (name: string, params: Record<string, string | number>) => {
      emitted.push({ name, params });
    };

    // Classic PWA events buffer pre-consent and dedupe pwa_launch per puzzle
    assert.equal(rt.recordEvent("classic", "pwa_launch", 42, "pwa", { campaignTag: "pwa_homescreen" }), true);
    assert.equal(rt.recordEvent("classic", "pwa_launch", 42, "pwa", { campaignTag: "pwa_homescreen" }), false);
    assert.equal(rt.recordEvent("classic", "pwa_install_prompted", 42, "pwa", { campaignTag: "android_a2hs" }), true);
    assert.equal(rt.recordEvent("classic", "pwa_installed", 42, "pwa", { campaignTag: "android_a2hs" }), true);
    assert.equal(rt.getPendingTelemetryCount(), 3);

    // Must not pollute K-factor invite/referral math
    const snap = rt.getKFactorSnapshot();
    assert.equal(snap.totalInvitesSent, 0);
    assert.equal(snap.uniqueLinksOpened, 0);
    assert.equal(snap.kFactor, 0);

    // Flushes cleanly once Classic consent granted
    assert.equal(rt.flushTelemetry(sink, "classic", true), 3);
    assert.deepEqual(
      emitted.map((e) => e.name),
      ["viral_pwa_launch", "viral_pwa_install_prompted", "viral_pwa_installed"],
    );
    assert.equal(emitted[0]?.params.channel, "pwa");
    assert.equal(emitted[0]?.params.campaign_tag, "pwa_homescreen");

    // Kids mode hard-blocks all PWA telemetry (COPPA)
    const kidsRt = createRungarooViralRuntime(createMemoryStorage());
    assert.equal(kidsRt.recordEvent("kids", "pwa_launch", 42, "pwa"), false);
    assert.equal(kidsRt.recordEvent("kids", "pwa_install_prompted", 42, "pwa"), false);
    assert.equal(kidsRt.recordEvent("kids", "pwa_installed", 42, "pwa"), false);
    assert.equal(kidsRt.getPendingTelemetryCount(), 0);

    // Offline Service Worker file exists and enforces same-origin GET-only offline caching
    const root = path.resolve(import.meta.dirname, "..");
    const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
    assert.ok(sw.includes('"/index.html"') && sw.includes('"/viral.js"') && sw.includes('"/manifest.json"'));
    assert.ok(sw.includes('req.method !== "GET"'));
    assert.ok(sw.includes("url.origin !== self.location.origin"));
    assert.ok(!sw.includes("googletagmanager") && !sw.includes("clarity.ms"));
  });

  it("wires zero-tap challenge auto-launch, lose-screen WhatsApp dare, Daily streak hook, and 9:16 Story PNG export with Kids COPPA isolation", () => {
    const rt = createRungarooViralRuntime(createMemoryStorage());
    const loseOutcome: PuzzleOutcome = {
      puzzleNo: 22,
      dateIso: "2026-12-22",
      mode: "classic",
      wordLength: 4,
      theme: "Morning Chai",
      startWord: "CHAI",
      targetWord: "GOLD",
      moves: ["CHAT", "COAT", "COST", "MOST", "MOAT", "BOAT", "BOLT", "COLT"],
      par: 5,
      solved: false,
      rungo: false,
      hintsUsed: 0,
      undosUsed: 0,
      elapsedSeconds: 48,
      streakDays: 2,
      pointsEarned: 0,
    };

    const dare = rt.buildWhatsAppShare(loseOutcome, "https://www.rungaroo.com/");
    assert.ok(dare.href.startsWith("https://wa.me/?text="));
    assert.ok(dare.text.includes("CHAI → GOLD stopped me"));
    assert.ok(dare.fingerprint.emojiRowsTopToBottom[0]?.includes("🟥"));
    assert.equal(assertSpoilerFree(dare.text, loseOutcome).safe, true);

    // Friend who solves the stumped ladder gets the beat verdict
    const solvedReply: PuzzleOutcome = {
      ...loseOutcome,
      moves: ["CHAT", "COAT", "COLT", "COLD", "GOLD"],
      solved: true,
      elapsedSeconds: 29,
    };
    const h2h = rt.compareToInbound(dare.challengeUrl, "classic", solvedReply);
    assert.equal(h2h?.verdict, "beat");
    assert.ok(h2h?.headline.includes("stumped your friend"));

    // Kids mode lose outcome carries zero ref or UTM params
    const kidsDare = rt.buildWhatsAppShare({ ...loseOutcome, mode: "kids" }, "https://www.rungaroo.com/");
    assert.equal(kidsDare.refCode, null);
    assert.ok(!kidsDare.challengeUrl.includes("ref="));
    assert.ok(!kidsDare.challengeUrl.includes("utm_source="));

    // Verify index.html wires all 4 K-factor conversion surfaces cleanly
    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    assert.ok(html.includes("openChallengeGame(ui.inboundChallenge)"), "missing zero-tap challenge auto-launch");
    assert.ok(html.includes('id="l-wa-share"'), "missing lose-screen WhatsApp dare CTA");
    assert.ok(html.includes('id="l-challenge-link"'), "missing lose-screen copy dare link CTA");
    assert.ok(html.includes('id="s-story-png"'), "missing 9:16 Story PNG export button in share sheet");
    assert.ok(html.includes("Play Today's Daily · Start Streak"), "missing post-challenge Daily streak hook");
  });

  it("wires 1-tap WhatsApp invite on Pass the Ladder two-device host wait, mobile view-mode fix, WebView fallback, and Kids COPPA isolation", () => {
    const rt = createRungarooViralRuntime(createMemoryStorage());
    const emitted: Array<{ name: string; params: Record<string, string | number> }> = [];
    const sink = (name: string, params: Record<string, string | number>) => {
      emitted.push({ name, params });
    };

    const recorded = rt.recordEvent("classic", "whatsapp_share_clicked", 0, "whatsapp", {
      campaignTag: "pass_the_ladder",
      analyticsConsent: true,
    });
    assert.equal(recorded, true);
    assert.equal(rt.flushTelemetry(sink, "classic", true), 1);
    assert.equal(emitted[0]?.name, "viral_whatsapp_share");
    assert.equal(emitted[0]?.params.campaign_tag, "pass_the_ladder");

    // Kids mode must strictly reject Pass the Ladder WhatsApp telemetry
    const kidsRt = createRungarooViralRuntime(createMemoryStorage());
    assert.equal(
      kidsRt.recordEvent("kids", "whatsapp_share_clicked", 0, "whatsapp", {
        campaignTag: "pass_the_ladder",
        analyticsConsent: true,
      }),
      false,
    );
    assert.equal(kidsRt.getPendingTelemetryCount(), 0);

    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    assert.ok(html.includes('id="pass-wa-share"'), "missing desktop Pass the Ladder WhatsApp CTA");
    assert.ok(html.includes('id="pass-wa-share-m"'), "missing mobile Pass the Ladder WhatsApp CTA");
    assert.ok(html.includes('campaignTag: "pass_the_ladder"'), "missing pass_the_ladder telemetry campaignTag");
    assert.ok(html.includes('setPassJoinViewMode("wait")'), "missing mobile host-wait view-mode toggle");
    assert.ok(html.includes('setPassJoinViewMode("join")'), "missing mobile guest-join view-mode toggle");
    assert.ok(html.includes('setPassJoinViewMode("declined")'), "missing mobile declined view-mode toggle");
    assert.ok(html.includes('err.name === "AbortError"'), "missing passCopy mobile WebView navigator.share fallback");
  });

  it("wires in-app India Bonus daily challenge, IST completion persistence, post-Daily-5 hook, Friends WhatsApp invite CTA, and Kids COPPA isolation", () => {
    const store = createMemoryStorage();
    const rt = createRungarooViralRuntime(store);
    const fixedNow = new Date("2026-12-22T14:00:00Z"); // 19:30 IST
    const nextDayIst = new Date("2026-12-23T14:00:00Z");
    const todayPuz = rt.getTodayIndiaPuzzle(fixedNow);

    // Classic IST completion persistence resets cleanly on next IST day
    assert.equal(rt.isIndiaDailySolved("classic", todayPuz.slug, fixedNow), false);
    assert.equal(rt.markIndiaDailySolved("classic", todayPuz.slug, fixedNow), true);
    assert.equal(rt.isIndiaDailySolved("classic", todayPuz.slug, fixedNow), true);
    assert.equal(rt.isIndiaDailySolved("classic", todayPuz.slug, nextDayIst), false);

    // Classic WhatsApp invite carries ?c=<slug>&ref=...&utm_source=whatsapp&utm_medium=friends_invite
    const inv = rt.buildIndiaDailyInvite("classic", fixedNow, "https://www.rungaroo.com/");
    assert.ok(inv !== null);
    assert.equal(inv!.puzzle.slug, todayPuz.slug);
    assert.ok(inv!.url.includes(`c=${todayPuz.slug}`));
    assert.ok(inv!.url.includes("ref="));
    assert.ok(inv!.url.includes("utm_source=whatsapp"));
    assert.ok(inv!.url.includes("utm_medium=friends_invite"));
    assert.ok(inv!.href.startsWith("https://wa.me/?text="));
    assert.ok(inv!.text.includes(`${todayPuz.startWord} → ${todayPuz.targetWord}`));

    // Kids mode strictly blocks India daily persistence and WhatsApp invites
    const kidsStore = createMemoryStorage();
    const kidsRt = createRungarooViralRuntime(kidsStore);
    assert.equal(kidsRt.markIndiaDailySolved("kids", todayPuz.slug, fixedNow), false);
    assert.equal(kidsRt.isIndiaDailySolved("kids", todayPuz.slug, fixedNow), false);
    assert.equal(kidsRt.buildIndiaDailyInvite("kids", fixedNow, "https://www.rungaroo.com/"), null);
    assert.equal(kidsStore.getItem("rungaroo_india_daily_v1"), null);

    // Friends WhatsApp invite telemetry flushes in Classic and blocks in Kids
    const emitted: Array<{ name: string; params: Record<string, string | number> }> = [];
    assert.equal(
      rt.recordEvent("classic", "whatsapp_share_clicked", 12, "whatsapp", {
        campaignTag: "friends_wa_invite",
        analyticsConsent: true,
      }),
      true,
    );
    assert.equal(rt.flushTelemetry((name, params) => emitted.push({ name, params }), "classic", true), 1);
    assert.equal(emitted[0]?.name, "viral_whatsapp_share");
    assert.equal(emitted[0]?.params.campaign_tag, "friends_wa_invite");

    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    assert.ok(html.includes('act: "india-daily"'), "missing India Bonus menu row");
    assert.ok(html.includes("function openIndiaDaily()"), "missing openIndiaDaily launcher");
    assert.ok(html.includes("markIndiaDailySolved"), "missing India Bonus solve persistence");
    assert.ok(html.includes("Play India Bonus · "), "missing post-Daily-5 India Bonus Win CTA");
    assert.ok(html.includes('id="fr-wa-challenge"'), "missing Friends 1-tap WhatsApp Challenge CTA");
    assert.ok(html.includes('campaignTag: "friends_wa_invite"'), "missing friends_wa_invite telemetry tag");
  });

  it("gates Cloudflare Web Analytics behind Classic consent (Kids COPPA compliance), adds Privacy & Cookies revocation, desktop India Bonus switcher, and lose-screen Daily streak conversion", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

    // 1. Zero static Cloudflare beacon script tags in HTML; only dynamic cfLoad() inside Classic-only gaSync()
    assert.equal(
      /<script[^>]+cloudflareinsights\.com\/beacon\.min\.js/i.test(html),
      false,
      "static Cloudflare Insights <script> must be removed for Kids COPPA isolation",
    );
    assert.ok(html.includes("function cfLoad()"), "missing consent-gated cfLoad()");
    assert.ok(html.includes("if (cfLoaded || kid()) return;"), "cfLoad() must hard-block Kids mode");
    assert.ok(html.includes("gaLoad(); clarityLoad(); cfLoad();"), "gaSync() must invoke cfLoad() only when Classic consented");

    // 2. In-app Privacy & Cookies revocation modal in Help menu
    assert.ok(html.includes("function showPrivacy()"), "missing showPrivacy() modal");
    assert.ok(html.includes('id="priv-accept"') && html.includes('id="priv-decline"'), "missing consent accept/decline revocation controls");
    assert.ok(html.includes('["privacy", kid() ? "Privacy & Kids Safety" : "Privacy & Cookies"'), "missing Privacy entry in Help menu");

    // 3. Desktop Daily tab India Bonus switcher (#slot-in)
    assert.ok(html.includes('id="slot-in"'), "missing desktop Daily tab India Bonus switcher");
    assert.ok(html.includes('if ($("slot-in")) $("slot-in").addEventListener("click"'), "missing #slot-in click wiring");

    // 4. Stumped Reel/Challenge Lose-screen Daily streak conversion CTA (#l-daily-next)
    assert.ok(html.includes('id="l-daily-next"'), "missing Lose-screen Daily streak conversion CTA");
    assert.ok(html.includes("loseToDaily4") && html.includes("loseToDaily5"), "missing loseToDaily4/loseToDaily5 state guards");
  });

  it("prevents duplicate rungaroo.com URLs in native/X shares, wires share-sheet telemetry, completes 3-puzzle Daily funnel symmetry, and adds Classic-only Stats WhatsApp streak dare card", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

    // 1. Duplicate URL stripper + channel-specific shareUrlFor + share-sheet telemetry
    assert.ok(html.includes("function stripShareUrl("), "missing stripShareUrl() helper");
    assert.ok(html.includes("function recordShareSheetEvent("), "missing share-sheet telemetry helper");
    assert.ok(html.includes('shareUrlFor(g, "native")'), "native share must use native channel URL");
    assert.ok(html.includes('shareUrlFor(g, "x")'), "X share must use x channel URL");
    assert.ok(html.includes('campaignTag: "share_sheet_whatsapp"'), "missing share_sheet_whatsapp telemetry tag");
    assert.ok(html.includes('campaignTag: "share_sheet_copy"'), "missing share_sheet_copy telemetry tag");
    assert.ok(html.includes('recordShareSheetEvent(g, "native")') && html.includes('campaignTag: "share_sheet_" + shareId'), "missing share_sheet_native telemetry wiring");

    // 2. Classic 3-puzzle Daily funnel symmetry (Daily 4 <-> Daily 5 -> India Bonus -> Done)
    assert.ok(html.includes("daily4ToDaily5") && html.includes("daily5ToDaily4") && html.includes("dailyToIndia"), "missing symmetric 3-puzzle Daily funnel guards");
    assert.ok(html.includes('"Play the daily 4"'), "missing Daily 5 -> Daily 4 transition CTA");

    // 3. Classic-only Stats WhatsApp streak & India dare card with Kids COPPA removal
    assert.ok(html.includes("function renderStatsViral()"), "missing renderStatsViral()");
    assert.ok(html.includes('id="st-wa-share"') && html.includes('id="st-copy-dare"'), "missing Stats WhatsApp streak dare CTAs");
    assert.ok(html.includes('campaignTag: "stats_wa_streak"'), "missing stats_wa_streak telemetry tag");
  });
});
