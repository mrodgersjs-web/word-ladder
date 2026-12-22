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
  findIndiaPuzzle,
  getTodayIndiaPuzzle,
  type IndiaPuzzleEntry,
} from "./indiaPuzzles.ts";
import { computeSafeToastRect, formatBadgeProgress } from "./mobileLayoutGuard.ts";
import { assertSpoilerFree, buildPathFingerprint } from "./pathFingerprint.ts";
import { createSafeBrowserStorage, ReferralTracker } from "./referralTracker.ts";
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
  ReferralEventType,
  ShareCardFormat,
  ShareChannel,
  StorageLike,
  WhatsAppShareBundle,
} from "./types.ts";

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
    opts?: { refCode?: string; fingerprintId?: string; analyticsConsent?: boolean },
  ): boolean;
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
}

export function createRungarooViralRuntime(
  storage: StorageLike = createSafeBrowserStorage(),
  defaultBaseUrl = "https://www.rungaroo.com/",
): RungarooViralRuntime {
  const tracker = new ReferralTracker(storage);
  const streaks = new StreakStore(storage);

  return {
    version: "I22-india-viral-1.0",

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
      if (mode === "classic" && info.hasChallenge) {
        tracker.captureInboundUrl(url, { mode, analyticsConsent: consent });
      }
      return info;
    },

    compareToInbound(url, mode, outcome) {
      const info = parseLandingChallengeInfo(url, mode);
      if (!info.payload) return null;
      return compareChallengeAttempt(info.payload, outcome);
    },

    recordEvent(mode, type, puzzleNo, channel, opts) {
      const res = tracker.recordEvent(
        { mode, analyticsConsent: opts?.analyticsConsent ?? true },
        {
          type,
          puzzleNo,
          channel,
          refCode: opts?.refCode,
          fingerprintId: opts?.fingerprintId,
        },
      );
      return res.recorded;
    },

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
      tracker.recordEvent(
        { mode: outcome.mode, analyticsConsent: consent },
        {
          type: "share_card_exported",
          puzzleNo: outcome.puzzleNo,
          refCode,
          channel,
          fingerprintId: result.artifact.fingerprint.id,
        },
      );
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
  };
}

if (typeof window !== "undefined") {
  (window as unknown as { RungarooViral?: RungarooViralRuntime }).RungarooViral =
    createRungarooViralRuntime();
}
