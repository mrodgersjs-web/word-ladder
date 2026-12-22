/**
 * K-Factor Referral Tracker & Salted Anonymous Token Generator (I22).
 * Zero PII, salted opaque local token, self-referral blocking, deduplication,
 * and hard COPPA Kids-mode block.
 */

import { parseChallengeFromUrl } from "./challengeInvite.ts";
import { fnv1aHex } from "./pathFingerprint.ts";
import type {
  GameMode,
  KFactorSnapshot,
  ReferralEvent,
  ReferralEventType,
  ShareChannel,
  StorageLike,
} from "./types.ts";

const STORAGE_KEY_REF_CODE = "rg_classic_ref_code_v1";
const STORAGE_KEY_REF_SALT = "rg_classic_ref_salt_v1";
const STORAGE_KEY_EVENTS = "rg_classic_k_events_v1";
const STORAGE_KEY_INBOUND = "rg_classic_inbound_ref_v1";
const MAX_STORED_EVENTS = 500;
const DOMAIN_SALT = "rungaroo-viral-salted-v1";

const ALLOWED_CHANNELS: readonly ShareChannel[] = [
  "native",
  "whatsapp",
  "sms",
  "instagram_story",
  "instagram_reel",
  "creator",
  "youtube",
  "tiktok",
  "x",
  "copy_link",
  "download_png",
  "pwa",
];

/**
 * Deterministically infers attribution channel from explicit utm_source or ref prefix
 * so Instagram Reels (`ig_*`), creator collabs (`cr_*`), YouTube (`yt_*`), and WhatsApp (`wa_*`/`r_*`)
 * are never collapsed into a single bucket.
 */
export function inferChannelFromRef(
  refCode: string | null | undefined,
  utmSource?: string | null,
): ShareChannel {
  const normUtm = (utmSource || "").trim().toLowerCase();
  if ((ALLOWED_CHANNELS as readonly string[]).includes(normUtm)) {
    return normUtm as ShareChannel;
  }
  const normRef = (refCode || "").trim().toLowerCase();
  if (normRef.startsWith("ig_reel") || normRef.startsWith("ig_")) return "instagram_reel";
  if (normRef.startsWith("cr_")) return "creator";
  if (normRef.startsWith("yt_")) return "youtube";
  if (normRef.startsWith("tt_")) return "tiktok";
  if (normRef.startsWith("wa_")) return "whatsapp";
  return "whatsapp";
}

export interface TrackerPolicy {
  mode: GameMode;
  analyticsConsent: boolean;
}

export interface RecordOutcome {
  recorded: boolean;
  reason?: "kids_mode_blocked" | "consent_required" | "duplicate_event";
  event?: ReferralEvent;
}

function randomHexBytes(byteLen: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(byteLen);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  let out = "";
  for (let i = 0; i < byteLen; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, "0");
  }
  return out;
}

/**
 * Generates a zero-PII salted anonymous referral code (`r_XXXXXXXX`)
 * using a random per-install salt mixed with the domain salt via FNV-1a.
 */
export function deriveSaltedRefCode(localSalt: string): string {
  const hashA = fnv1aHex(`${DOMAIN_SALT}:a:${localSalt}`, 8);
  const hashB = fnv1aHex(`${DOMAIN_SALT}:b:${localSalt}:${hashA}`, 8);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let token = "r_";
  for (let i = 0; i < 8; i++) {
    const hexPair = (hashA + hashB).slice(i * 2, i * 2 + 2);
    const idx = parseInt(hexPair, 16) % alphabet.length;
    token += alphabet.charAt(idx);
  }
  return token;
}

export class ReferralTracker {
  private readonly storage: StorageLike;
  private readonly nowIso: () => string;

  constructor(storage: StorageLike, nowIso: () => string = () => new Date().toISOString()) {
    this.storage = storage;
    this.nowIso = nowIso;
  }

  /**
   * Returns a salted, zero-PII anonymous ref code for Classic mode ONLY.
   * Always returns null in Kids mode. Functional challenge links do not require
   * third-party ad/analytics cookies; pass `requireConsent: true` for strict analytics calls.
   */
  getOrCreateRefCode(
    policy: TrackerPolicy,
    opts?: { requireConsent?: boolean },
  ): string | null {
    if (policy.mode === "kids") {
      return null;
    }
    if (opts?.requireConsent && !policy.analyticsConsent) {
      return null;
    }
    const existing = this.storage.getItem(STORAGE_KEY_REF_CODE);
    if (existing && /^r_[A-Z0-9]{8}$/.test(existing)) {
      return existing;
    }
    let salt = this.storage.getItem(STORAGE_KEY_REF_SALT);
    if (!salt || salt.length < 16) {
      salt = randomHexBytes(16);
      this.storage.setItem(STORAGE_KEY_REF_SALT, salt);
    }
    const created = deriveSaltedRefCode(salt);
    this.storage.setItem(STORAGE_KEY_REF_CODE, created);
    return created;
  }

  /** Purge all local referral state (e.g., if consent is withdrawn or Kids mode toggled). */
  clearAll(): void {
    this.storage.removeItem(STORAGE_KEY_REF_CODE);
    this.storage.removeItem(STORAGE_KEY_REF_SALT);
    this.storage.removeItem(STORAGE_KEY_EVENTS);
    this.storage.removeItem(STORAGE_KEY_INBOUND);
  }

  readEvents(): ReferralEvent[] {
    const raw = this.storage.getItem(STORAGE_KEY_EVENTS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ReferralEvent[]) : [];
    } catch {
      return [];
    }
  }

  readInboundAttribution(): {
    refCode: string;
    puzzleNo: number;
    channel: ShareChannel;
    campaignTag?: string;
    ts: string;
  } | null {
    const raw = this.storage.getItem(STORAGE_KEY_INBOUND);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as {
        refCode?: string;
        puzzleNo?: number;
        channel?: ShareChannel;
        campaignTag?: string;
        ts?: string;
      };
      if (parsed && typeof parsed.refCode === "string" && parsed.refCode) {
        return {
          refCode: parsed.refCode,
          puzzleNo: typeof parsed.puzzleNo === "number" ? parsed.puzzleNo : 0,
          channel: parsed.channel || inferChannelFromRef(parsed.refCode),
          ...(parsed.campaignTag ? { campaignTag: parsed.campaignTag } : {}),
          ts: parsed.ts || "",
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  recordEvent(
    policy: TrackerPolicy,
    params: {
      type: ReferralEventType;
      puzzleNo: number;
      refCode?: string;
      channel: ShareChannel;
      fingerprintId?: string;
      campaignTag?: string;
      requireConsent?: boolean;
    },
  ): RecordOutcome {
    if (policy.mode === "kids") {
      return { recorded: false, reason: "kids_mode_blocked" };
    }
    if (params.requireConsent && !policy.analyticsConsent) {
      return { recorded: false, reason: "consent_required" };
    }

    const code =
      params.refCode ||
      this.getOrCreateRefCode(policy, { requireConsent: params.requireConsent }) ||
      "r_ANON0000";
    const events = this.readEvents();

    const dedupeTypes: ReferralEventType[] = [
      "challenge_link_opened",
      "referred_puzzle_started",
      "referred_puzzle_solved",
      "pwa_launch",
    ];
    if (dedupeTypes.includes(params.type)) {
      const exists = events.some(
        (e) =>
          e.type === params.type &&
          e.refCode === code &&
          e.puzzleNo === params.puzzleNo,
      );
      if (exists) {
        return { recorded: false, reason: "duplicate_event" };
      }
    }

    const event: ReferralEvent = {
      type: params.type,
      ts: this.nowIso(),
      puzzleNo: params.puzzleNo,
      mode: "classic",
      refCode: code,
      channel: params.channel,
      ...(params.fingerprintId ? { fingerprintId: params.fingerprintId } : {}),
      ...(params.campaignTag ? { campaignTag: params.campaignTag } : {}),
    };

    const next = [...events, event].slice(-MAX_STORED_EVENTS);
    this.storage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(next));
    return { recorded: true, event };
  }

  /**
   * Captures an inbound friend challenge / ?ref= link on landing, strictly blocking Kids mode
   * and preventing self-referral attribution.
   */
  captureInboundUrl(
    urlString: string,
    policy: TrackerPolicy,
    opts?: { requireConsent?: boolean },
  ): {
    attributed: boolean;
    refCode: string | null;
    puzzleNo: number | null;
    channel?: ShareChannel;
    campaignTag?: string | null;
    event?: ReferralEvent;
    reason?: string;
  } {
    if (policy.mode === "kids") {
      return { attributed: false, refCode: null, puzzleNo: null, reason: "kids_mode_blocked" };
    }
    const parsed = parseChallengeFromUrl(urlString);
    if (parsed.challenge.ok && parsed.challenge.payload?.m === "kids") {
      return { attributed: false, refCode: null, puzzleNo: null, reason: "kids_challenge_blocked" };
    }
    const puzzleNo = parsed.challenge.ok && parsed.challenge.payload ? parsed.challenge.payload.p : 0;

    if (opts?.requireConsent && !policy.analyticsConsent) {
      return {
        attributed: false,
        refCode: null,
        puzzleNo: puzzleNo || null,
        reason: "consent_required",
      };
    }

    const refCode = parsed.refCode;
    if (!refCode) {
      return {
        attributed: false,
        refCode: null,
        puzzleNo: puzzleNo || null,
        reason: parsed.challenge.ok ? "no_ref" : "no_valid_challenge",
      };
    }

    const ownCode = this.storage.getItem(STORAGE_KEY_REF_CODE);
    if (ownCode && ownCode === refCode) {
      return {
        attributed: false,
        refCode: null,
        puzzleNo: puzzleNo || null,
        reason: "self_referral",
      };
    }

    const channel = inferChannelFromRef(refCode, parsed.utmSource);
    const campaignTag = parsed.campaignTag || undefined;
    this.storage.setItem(
      STORAGE_KEY_INBOUND,
      JSON.stringify({
        refCode,
        puzzleNo,
        channel,
        ...(campaignTag ? { campaignTag } : {}),
        ts: this.nowIso(),
      }),
    );

    const rec = this.recordEvent(policy, {
      type: "challenge_link_opened",
      puzzleNo,
      refCode,
      channel,
      fingerprintId: parsed.challenge.payload?.fp,
      campaignTag,
      requireConsent: opts?.requireConsent,
    });

    return {
      attributed: true,
      refCode,
      puzzleNo: puzzleNo || null,
      channel,
      campaignTag: campaignTag || null,
      event: rec.event,
    };
  }

  static computeKFactor(events: ReferralEvent[], activeCohortUsers?: number): KFactorSnapshot {
    const inviteEvents = events.filter(
      (e) =>
        e.type === "invite_created" ||
        e.type === "whatsapp_share_clicked" ||
        e.type === "challenge_link_copied" ||
        e.type === "share_card_exported",
    );
    const referrers = new Set(inviteEvents.map((e) => e.refCode));
    const uniqueReferrers = referrers.size;
    const totalInvitesSent = inviteEvents.length;

    const openedKeys = new Set(
      events
        .filter((e) => e.type === "challenge_link_opened")
        .map((e) => `${e.refCode}:${e.puzzleNo}`),
    );
    const startedKeys = new Set(
      events
        .filter((e) => e.type === "referred_puzzle_started")
        .map((e) => `${e.refCode}:${e.puzzleNo}`),
    );
    const solvedKeys = new Set(
      events
        .filter((e) => e.type === "referred_puzzle_solved")
        .map((e) => `${e.refCode}:${e.puzzleNo}`),
    );

    const uniqueLinksOpened = openedKeys.size;
    const referredStarts = startedKeys.size;
    const referredSolves = solvedKeys.size;

    const denominatorUsers = Math.max(1, activeCohortUsers ?? uniqueReferrers);
    const invitesPerUser = totalInvitesSent / denominatorUsers;
    const openToStartRate = uniqueLinksOpened > 0 ? referredStarts / uniqueLinksOpened : 0;
    const inviteToSolveRate = totalInvitesSent > 0 ? referredSolves / totalInvitesSent : 0;
    const kFactor = Number((invitesPerUser * inviteToSolveRate).toFixed(4));

    return {
      uniqueReferrers,
      totalInvitesSent,
      uniqueLinksOpened,
      referredStarts,
      referredSolves,
      invitesPerUser: Number(invitesPerUser.toFixed(4)),
      openToStartRate: Number(openToStartRate.toFixed(4)),
      inviteToSolveRate: Number(inviteToSolveRate.toFixed(4)),
      kFactor,
      meetsTargetK12: kFactor >= 1.2,
    };
  }
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) ?? null) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

export function createSafeBrowserStorage(): StorageLike {
  const mem = new Map<string, string>();
  return {
    getItem(k: string): string | null {
      try {
        if (typeof localStorage !== "undefined") {
          return localStorage.getItem(k);
        }
      } catch {
        // Private browsing or blocked storage fallback
      }
      return mem.has(k) ? (mem.get(k) ?? null) : null;
    },
    setItem(k: string, v: string): void {
      const str = String(v);
      mem.set(k, str);
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(k, str);
        }
      } catch {
        // Quota exceeded or blocked storage fallback
      }
    },
    removeItem(k: string): void {
      mem.delete(k);
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem(k);
        }
      } catch {
        // Ignore
      }
    },
  };
}
