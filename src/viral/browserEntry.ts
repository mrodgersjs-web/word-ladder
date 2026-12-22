/**
 * Browser bridge exposing window.RungarooViral for word-ladder/index.html.
 * Zero external dependencies. Strict Kids-mode COPPA isolation.
 */

import {
  buildChallengeUrl,
  compareChallengeAttempt,
  parseLandingChallengeInfo,
} from "./challengeInvite.ts";
import {
  INDIA_PUZZLES_28,
  buildIndiaChallengeWhatsAppInvite,
  findIndiaPuzzle,
  getIstDateIso,
  getTodayIndiaPuzzle,
  type IndiaDailyInvite,
  type IndiaPuzzleEntry,
} from "./indiaPuzzles.ts";
import { computeSafeToastRect, formatBadgeProgress } from "./mobileLayoutGuard.ts";
import { assertSpoilerFree, buildPathFingerprint } from "./pathFingerprint.ts";
import {
  createSafeBrowserStorage,
  inferChannelFromRef,
  ReferralTracker,
} from "./referralTracker.ts";
import {
  buildWhatsAppShareBundle,
  executeOneTapShare,
  formatDuration,
  generateShareCard,
} from "./shareCardGenerator.ts";
import { StreakStore } from "./streakPersistence.ts";
import type {
  ChallengeComparison,
  GameMode,
  KFactorSnapshot,
  LandingChallengeInfo,
  PersistedStreakState,
  PuzzleOutcome,
  ReferralEvent,
  ReferralEventType,
  ShareCardFormat,
  ShareChannel,
  StorageLike,
  TelemetrySink,
  ViralTelemetryEvent,
  WhatsAppShareBundle,
} from "./types.ts";

const MAX_TELEMETRY_BUFFER = 25;
const INDIA_DAILY_STORAGE_KEY = "rungaroo_india_daily_v1";

const TELEMETRY_EVENT_NAMES: Record<ReferralEventType, string> = {
  invite_created: "viral_invite_created",
  whatsapp_share_clicked: "viral_whatsapp_share",
  share_card_exported: "viral_card_exported",
  challenge_link_copied: "viral_challenge_copied",
  challenge_link_opened: "viral_challenge_opened",
  referred_puzzle_started: "viral_referred_started",
  referred_puzzle_solved: "viral_referred_solved",
  pwa_launch: "viral_pwa_launch",
  pwa_install_prompted: "viral_pwa_install_prompted",
  pwa_installed: "viral_pwa_installed",
};

export function isPwaLaunch(urlString: string, isStandalone = false): boolean {
  if (isStandalone) return true;
  try {
    const parsed = new URL(urlString, "https://www.rungaroo.com/");
    return parsed.searchParams.get("source") === "pwa";
  } catch {
    return false;
  }
}

function toTelemetryEvent(event: ReferralEvent): ViralTelemetryEvent {
  const params: Record<string, string | number> = {
    channel: event.channel,
    puzzle_no: event.puzzleNo,
    ref_code: event.refCode,
  };
  if (event.campaignTag) params.campaign_tag = event.campaignTag;
  if (event.fingerprintId) params.fingerprint_id = event.fingerprintId;
  return {
    name: TELEMETRY_EVENT_NAMES[event.type] || `viral_${event.type}`,
    params,
  };
}

export interface RungarooViralRuntime {
  version: string;
  getOrCreateRefCode(mode: GameMode): string | null;
  buildWhatsAppShare(outcome: PuzzleOutcome, baseUrl?: string): WhatsAppShareBundle;
  buildChallengeLink(outcome: PuzzleOutcome, channel?: ShareChannel, baseUrl?: string): string;
  captureLandingChallenge(url: string, mode: GameMode, consent: boolean): LandingChallengeInfo;
  compareToInbound(url: string, mode: GameMode, outcome: PuzzleOutcome): ChallengeComparison | null;
  recordEvent(
    mode: GameMode,
    type: ReferralEventType,
    puzzleNo: number,
    channel: ShareChannel,
    opts?: {
      refCode?: string;
      fingerprintId?: string;
      campaignTag?: string;
      analyticsConsent?: boolean;
    },
  ): boolean;
  flushTelemetry(sink: TelemetrySink, mode: GameMode, consent: boolean): number;
  clearTelemetry(): void;
  getPendingTelemetryCount(): number;
  inferChannelFromRef: typeof inferChannelFromRef;
  isPwaLaunch: typeof isPwaLaunch;
  getKFactorSnapshot(): KFactorSnapshot;
  getInboundAttribution(): ReturnType<ReferralTracker["readInboundAttribution"]>;
  syncStreak(
    mode: GameMode,
    profileStats?: { streak?: number; bestStreak?: number; lastDaily?: string; solved?: number },
  ): PersistedStreakState;
  recordDailyStreak(mode: GameMode, dateIso?: string): PersistedStreakState;
  readStreak(mode: GameMode): PersistedStreakState;
  formatStreakBadge(state: PersistedStreakState): string;
  shareCardPng(
    outcome: PuzzleOutcome,
    format: ShareCardFormat,
    consent: boolean,
    baseUrl?: string,
  ): ReturnType<typeof executeOneTapShare>;
  previewCardSvg(outcome: PuzzleOutcome, format: ShareCardFormat, baseUrl?: string): string;
  buildPathFingerprint: typeof buildPathFingerprint;
  assertSpoilerFree: typeof assertSpoilerFree;
  formatBadgeProgress: typeof formatBadgeProgress;
  computeSafeToastRect: typeof computeSafeToastRect;
  formatDuration: typeof formatDuration;
  indiaPuzzles: readonly IndiaPuzzleEntry[];
  getIndiaPuzzle: typeof findIndiaPuzzle;
  getTodayIndiaPuzzle: typeof getTodayIndiaPuzzle;
  isIndiaDailySolved(mode: GameMode, slug: string, now?: Date): boolean;
  markIndiaDailySolved(mode: GameMode, slug: string, now?: Date): boolean;
  buildIndiaDailyInvite(mode: GameMode, now?: Date, baseUrl?: string): IndiaDailyInvite | null;
}

export function createRungarooViralRuntime(
  storage: StorageLike = createSafeBrowserStorage(),
  defaultBaseUrl = "https://www.rungaroo.com/",
): RungarooViralRuntime {
  const tracker = new ReferralTracker(storage);
  const streaks = new StreakStore(storage);
  let pendingTelemetry: ViralTelemetryEvent[] = [];
  let activeSink: TelemetrySink | null = null;

  function enqueueTelemetry(mode: GameMode, event: ReferralEvent | undefined): void {
    if (mode === "kids" || !event) return;
    const item = toTelemetryEvent(event);
    if (activeSink) {
      try {
        activeSink(item.name, item.params);
      } catch {
        // Never allow telemetry sink errors to affect gameplay
      }
      return;
    }
    pendingTelemetry = [...pendingTelemetry, item].slice(-MAX_TELEMETRY_BUFFER);
  }

  return {
    version: "I22-india-viral-1.2",

    getOrCreateRefCode(mode) {
      return tracker.getOrCreateRefCode({ mode, analyticsConsent: true });
    },

    buildWhatsAppShare(outcome, baseUrl) {
      const refCode = tracker.getOrCreateRefCode({
        mode: outcome.mode,
        analyticsConsent: true,
      });
      return buildWhatsAppShareBundle(outcome, {
        baseUrl: baseUrl || defaultBaseUrl,
        refCode,
      });
    },

    buildChallengeLink(outcome, channel = "copy_link", baseUrl) {
      const refCode =
        tracker.getOrCreateRefCode({
          mode: outcome.mode,
          analyticsConsent: true,
        }) ?? undefined;
      return buildChallengeUrl(outcome, {
        baseUrl: baseUrl || defaultBaseUrl,
        refCode,
        channel,
      });
    },

    captureLandingChallenge(url, mode, consent) {
      const info = parseLandingChallengeInfo(url, mode);
      if (mode === "kids") {
        activeSink = null;
        pendingTelemetry = [];
        return info;
      }
      if (mode === "classic" && info.hasChallenge) {
        const inbound = tracker.captureInboundUrl(url, { mode, analyticsConsent: consent });
        if (inbound.attributed && inbound.event) {
          enqueueTelemetry(mode, inbound.event);
        }
      }
      return info;
    },

    compareToInbound(url, mode, outcome) {
      const info = parseLandingChallengeInfo(url, mode);
      if (!info.payload) return null;
      return compareChallengeAttempt(info.payload, outcome);
    },

    recordEvent(mode, type, puzzleNo, channel, opts) {
      if (mode === "kids") {
        activeSink = null;
        pendingTelemetry = [];
        return false;
      }
      const res = tracker.recordEvent(
        { mode, analyticsConsent: opts?.analyticsConsent ?? true },
        {
          type,
          puzzleNo,
          channel,
          refCode: opts?.refCode,
          fingerprintId: opts?.fingerprintId,
          campaignTag: opts?.campaignTag,
        },
      );
      if (res.recorded && res.event) {
        enqueueTelemetry(mode, res.event);
      }
      return res.recorded;
    },

    flushTelemetry(sink, mode, consent) {
      if (mode === "kids" || !consent || typeof sink !== "function") {
        activeSink = null;
        if (mode === "kids") {
          pendingTelemetry = [];
        }
        return 0;
      }
      activeSink = sink;
      const toFlush = pendingTelemetry;
      pendingTelemetry = [];
      let flushed = 0;
      for (const item of toFlush) {
        try {
          sink(item.name, item.params);
          flushed++;
        } catch {
          // Ignore sink failure
        }
      }
      return flushed;
    },

    clearTelemetry() {
      activeSink = null;
      pendingTelemetry = [];
    },

    getPendingTelemetryCount() {
      return pendingTelemetry.length;
    },

    inferChannelFromRef,
    isPwaLaunch,

    getKFactorSnapshot() {
      return ReferralTracker.computeKFactor(tracker.readEvents());
    },

    getInboundAttribution() {
      return tracker.readInboundAttribution();
    },

    syncStreak(mode, profileStats) {
      return streaks.syncWithProfile(mode, profileStats);
    },

    recordDailyStreak(mode, dateIso) {
      return streaks.recordDailySolve(mode, dateIso);
    },

    readStreak(mode) {
      return streaks.read(mode);
    },

    formatStreakBadge(state) {
      return streaks.formatBadgeLabel(state);
    },

    async shareCardPng(outcome, format, consent, baseUrl) {
      const refCode =
        tracker.getOrCreateRefCode({
          mode: outcome.mode,
          analyticsConsent: consent,
        }) ?? undefined;
      const channel: ShareChannel = format === "story_9_16" ? "instagram_story" : "whatsapp";
      const result = await executeOneTapShare(outcome, {
        format,
        baseUrl: baseUrl || defaultBaseUrl,
        refCode,
        channel,
      });
      const rec = tracker.recordEvent(
        { mode: outcome.mode, analyticsConsent: consent },
        {
          type: "share_card_exported",
          puzzleNo: outcome.puzzleNo,
          refCode,
          channel,
          fingerprintId: result.artifact.fingerprint.id,
        },
      );
      if (rec.recorded && rec.event) {
        enqueueTelemetry(outcome.mode, rec.event);
      }
      return result;
    },

    previewCardSvg(outcome, format, baseUrl) {
      const refCode =
        tracker.getOrCreateRefCode({
          mode: outcome.mode,
          analyticsConsent: true,
        }) ?? undefined;
      return generateShareCard(outcome, {
        format,
        baseUrl: baseUrl || defaultBaseUrl,
        refCode,
      }).svg;
    },

    buildPathFingerprint,
    assertSpoilerFree,
    formatBadgeProgress,
    computeSafeToastRect,
    formatDuration,
    indiaPuzzles: INDIA_PUZZLES_28,
    getIndiaPuzzle: findIndiaPuzzle,
    getTodayIndiaPuzzle,

    isIndiaDailySolved(mode, slug, now = new Date()) {
      if (mode === "kids" || !slug) return false;
      try {
        const raw = storage.getItem(INDIA_DAILY_STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw) as Record<string, string>;
        return parsed[slug] === getIstDateIso(now);
      } catch {
        return false;
      }
    },

    markIndiaDailySolved(mode, slug, now = new Date()) {
      if (mode === "kids" || !slug) return false;
      try {
        const raw = storage.getItem(INDIA_DAILY_STORAGE_KEY);
        const parsed: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
        parsed[slug] = getIstDateIso(now);
        const keys = Object.keys(parsed);
        if (keys.length > 60) {
          for (const k of keys.slice(0, keys.length - 60)) delete parsed[k];
        }
        storage.setItem(INDIA_DAILY_STORAGE_KEY, JSON.stringify(parsed));
        return true;
      } catch {
        return false;
      }
    },

    buildIndiaDailyInvite(mode, now = new Date(), baseUrl) {
      if (mode === "kids") return null;
      const puzzle = getTodayIndiaPuzzle(now);
      const refCode = tracker.getOrCreateRefCode({
        mode: "classic",
        analyticsConsent: true,
      });
      return buildIndiaChallengeWhatsAppInvite(puzzle, refCode, baseUrl || defaultBaseUrl);
    },
  };
}

if (typeof window !== "undefined") {
  (window as unknown as { RungarooViral?: RungarooViralRuntime }).RungarooViral =
    createRungarooViralRuntime();
}
