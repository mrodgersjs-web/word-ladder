/**
 * Zero-Friction Friend Challenge Invite encoder/decoder, WhatsApp deep-link builder,
 * and head-to-head comparator (I22).
 * Strict Kids-mode COPPA isolation: zero referral codes or UTM tags in Kids mode.
 */

import { findIndiaPuzzle } from "./indiaPuzzles.ts";
import { buildPathFingerprint, fnv1aHex } from "./pathFingerprint.ts";
import type {
  ChallengeComparison,
  ChallengeDecodeResult,
  ChallengePayload,
  GameMode,
  LadderLength,
  LandingChallengeInfo,
  PuzzleOutcome,
  ShareChannel,
} from "./types.ts";

const DEFAULT_BASE_URL = "https://www.rungaroo.com/";
const REF_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
const WORD_PATTERN = /^[A-Z]{4,5}$/;

function toBase64Url(utf8: string): string {
  const bytes = new TextEncoder().encode(utf8);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): string {
  const padded = token
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(token.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function computeChecksum(payloadWithoutChk: Omit<ChallengePayload, "chk">): string {
  const canonical = [
    payloadWithoutChk.v,
    payloadWithoutChk.p,
    payloadWithoutChk.m,
    payloadWithoutChk.l,
    payloadWithoutChk.s,
    payloadWithoutChk.t,
    payloadWithoutChk.mv,
    payloadWithoutChk.par,
    payloadWithoutChk.sec,
    payloadWithoutChk.rg,
    payloadWithoutChk.ok,
    payloadWithoutChk.fp,
    payloadWithoutChk.st,
    payloadWithoutChk.ref,
  ].join("|");
  return fnv1aHex(`rungaroo-ch-v1:${canonical}`, 6);
}

export function sanitizeRefCode(refCode: string | undefined, mode: GameMode): string {
  if (mode === "kids") return "";
  if (!refCode) return "";
  const trimmed = refCode.trim();
  return REF_PATTERN.test(trimmed) ? trimmed : "";
}

export function createChallengePayload(
  outcome: PuzzleOutcome,
  refCode?: string,
): ChallengePayload {
  const fp = buildPathFingerprint(outcome);
  const safeRef = sanitizeRefCode(refCode, outcome.mode);
  const core: Omit<ChallengePayload, "chk"> = {
    v: 1,
    p: Math.max(1, Math.floor(outcome.puzzleNo)),
    m: outcome.mode,
    l: outcome.wordLength,
    s: outcome.startWord.trim().toUpperCase(),
    t: outcome.targetWord.trim().toUpperCase(),
    mv: Math.max(0, Math.min(30, outcome.moves.length)),
    par: Math.max(1, Math.min(20, Math.floor(outcome.par))),
    sec: Math.max(0, Math.min(86400, Math.round(outcome.elapsedSeconds))),
    rg: outcome.rungo ? 1 : 0,
    ok: outcome.solved ? 1 : 0,
    fp: fp.id,
    st: Math.max(0, Math.min(3650, Math.floor(outcome.streakDays))),
    ref: safeRef,
  };
  return {
    ...core,
    chk: computeChecksum(core),
  };
}

export function encodeChallengeToken(payload: ChallengePayload): string {
  const modeChar = payload.m === "kids" ? "k" : "c";
  const packed = [
    payload.v,
    payload.p,
    modeChar,
    payload.l,
    payload.s,
    payload.t,
    payload.mv,
    payload.par,
    payload.sec,
    payload.rg,
    payload.ok,
    payload.fp,
    payload.st,
    payload.ref,
    payload.chk,
  ].join("|");
  return toBase64Url(packed);
}

export function decodeChallengeToken(token: string): ChallengeDecodeResult {
  if (!token || token.length > 260 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    return { ok: false, error: "Invalid challenge token format." };
  }
  let raw: string;
  try {
    raw = fromBase64Url(token);
  } catch {
    return { ok: false, error: "Malformed challenge payload." };
  }
  const parts = raw.split("|");
  if (parts.length !== 15) {
    return { ok: false, error: "Malformed challenge payload fields." };
  }

  const v = Number(parts[0]);
  const p = Number(parts[1]);
  const modeChar = parts[2];
  const m = modeChar === "k" ? "kids" : modeChar === "c" ? "classic" : null;
  const l = Number(parts[3]);
  const s = parts[4] ?? "";
  const t = parts[5] ?? "";
  const mv = Number(parts[6]);
  const par = Number(parts[7]);
  const sec = Number(parts[8]);
  const rg = Number(parts[9]);
  const ok = Number(parts[10]);
  const fp = parts[11] ?? "";
  const st = Number(parts[12]);
  const ref = parts[13] ?? "";
  const chk = parts[14] ?? "";

  if (v !== 1) return { ok: false, error: "Unsupported challenge version." };
  if (!m) return { ok: false, error: "Invalid game mode." };
  if (l !== 4 && l !== 5) return { ok: false, error: "Invalid ladder length." };
  if (!WORD_PATTERN.test(s) || s.length !== l) {
    return { ok: false, error: "Invalid start word." };
  }
  if (!WORD_PATTERN.test(t) || t.length !== l) {
    return { ok: false, error: "Invalid target word." };
  }
  if (!Number.isInteger(p) || p < 1 || p > 100000) {
    return { ok: false, error: "Invalid puzzle number." };
  }
  if (!Number.isInteger(mv) || mv < 0 || mv > 30) {
    return { ok: false, error: "Invalid move count." };
  }
  if (!Number.isInteger(par) || par < 1 || par > 20) {
    return { ok: false, error: "Invalid par." };
  }
  if (!Number.isInteger(sec) || sec < 0 || sec > 86400) {
    return { ok: false, error: "Invalid elapsed seconds." };
  }
  if ((rg !== 0 && rg !== 1) || (ok !== 0 && ok !== 1)) {
    return { ok: false, error: "Invalid boolean flags." };
  }
  if (!/^FP-[0-9A-F]{4}$/.test(fp)) {
    return { ok: false, error: "Invalid path fingerprint." };
  }
  if (!Number.isInteger(st) || st < 0 || st > 3650) {
    return { ok: false, error: "Invalid streak count." };
  }
  if (m === "kids" && ref !== "") {
    return { ok: false, error: "Kids mode challenges cannot carry referral identifiers." };
  }
  if (ref !== "" && !REF_PATTERN.test(ref)) {
    return { ok: false, error: "Invalid referral code syntax." };
  }
  if (!chk) {
    return { ok: false, error: "Missing checksum." };
  }

  const core: Omit<ChallengePayload, "chk"> = {
    v: 1,
    p,
    m,
    l: l as LadderLength,
    s,
    t,
    mv,
    par,
    sec,
    rg: rg as 0 | 1,
    ok: ok as 0 | 1,
    fp,
    st,
    ref,
  };
  const expected = computeChecksum(core);
  if (chk !== expected) {
    return { ok: false, error: "Challenge checksum mismatch." };
  }

  return { ok: true, payload: { ...core, chk } };
}

export function buildChallengeUrl(
  outcome: PuzzleOutcome,
  opts?: { baseUrl?: string; refCode?: string; channel?: ShareChannel },
): string {
  const base = opts?.baseUrl ?? DEFAULT_BASE_URL;
  const payload = createChallengePayload(outcome, opts?.refCode);
  const token = encodeChallengeToken(payload);
  const url = new URL(base);
  url.searchParams.set("c", token);
  if (outcome.mode === "classic") {
    if (payload.ref) {
      url.searchParams.set("ref", payload.ref);
    }
    if (opts?.channel) {
      url.searchParams.set("utm_source", opts.channel);
      url.searchParams.set("utm_medium", "friend_challenge");
    }
  }
  return url.toString();
}

export function parseChallengeFromUrl(urlString: string): {
  challenge: ChallengeDecodeResult;
  refCode: string | null;
  utmSource: string | null;
  campaignTag: string | null;
} {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return {
      challenge: { ok: false, error: "Invalid URL." },
      refCode: null,
      utmSource: null,
      campaignTag: null,
    };
  }
  const c = url.searchParams.get("c");
  const rawQueryRef = url.searchParams.get("ref") ?? undefined;
  const utmSource = url.searchParams.get("utm_source");

  if (!c) {
    const cleanRef = sanitizeRefCode(rawQueryRef, "classic") || null;
    return {
      challenge: { ok: false, error: "No challenge parameter present." },
      refCode: cleanRef,
      utmSource,
      campaignTag: null,
    };
  }

  const decoded = decodeChallengeToken(c);
  if (!decoded.ok || !decoded.payload) {
    // Support lightweight campaign tags like ?c=in_d01_cold_warm&ref=wa_bengaluru_d01
    const cleanTag = /^[A-Za-z0-9_-]{3,48}$/.test(c) ? c : null;
    const cleanRef = sanitizeRefCode(rawQueryRef, "classic") || null;
    return { challenge: decoded, refCode: cleanRef, utmSource, campaignTag: cleanTag };
  }
  if (decoded.payload.m === "kids") {
    return { challenge: decoded, refCode: null, utmSource: null, campaignTag: null };
  }
  const rawRef = rawQueryRef ?? decoded.payload.ref;
  const refCode = sanitizeRefCode(rawRef, "classic") || null;
  return { challenge: decoded, refCode, utmSource, campaignTag: null };
}

export function parseLandingChallengeInfo(
  urlString: string,
  mode: GameMode,
): LandingChallengeInfo {
  const empty: LandingChallengeInfo = {
    hasChallenge: false,
    isSigned: false,
    bannerKicker: null,
    bannerText: null,
    hudTargetText: null,
    startWord: null,
    targetWord: null,
    wordLength: null,
    puzzleNo: null,
    challengerMoves: null,
    challengerPar: null,
    challengerTimeSec: null,
    challengerFp: null,
    refCode: null,
    utmSource: null,
    campaignTag: null,
    payload: null,
  };

  const parsed = parseChallengeFromUrl(urlString);
  const safeRef = mode === "kids" ? null : parsed.refCode;
  const safeUtm = mode === "kids" ? null : parsed.utmSource;
  const safeCampaignTag = mode === "kids" ? null : parsed.campaignTag;

  if (parsed.challenge.ok && parsed.challenge.payload) {
    const p = parsed.challenge.payload;
    const bannerText =
      p.ok === 1
        ? `Daily #${p.p} (${p.s} → ${p.t}): Beat ${p.mv} rungs (par ${p.par})`
        : `Daily #${p.p} (${p.s} → ${p.t}): Finish the climb they missed (par ${p.par})`;
    const hudTargetText =
      p.ok === 1
        ? `Beat friend: ${p.mv} rungs (par ${p.par})`
        : `Friend missed · Beat par ${p.par}`;

    return {
      hasChallenge: true,
      isSigned: true,
      bannerKicker: `Friend Challenge · ${p.fp}`,
      bannerText,
      hudTargetText,
      startWord: p.s,
      targetWord: p.t,
      wordLength: p.l,
      puzzleNo: p.p,
      challengerMoves: p.mv,
      challengerPar: p.par,
      challengerTimeSec: p.sec,
      challengerFp: p.fp,
      refCode: p.m === "kids" ? null : safeRef,
      utmSource: p.m === "kids" ? null : safeUtm,
      campaignTag: null,
      payload: p,
    };
  }

  // Fallback for ?ref= / campaign-tag URLs (Classic mode only)
  if (mode === "classic" && (safeRef || parsed.campaignTag)) {
    let url: URL | null = null;
    try {
      url = new URL(urlString);
    } catch {
      url = null;
    }
    const rawRungs = url ? Number(url.searchParams.get("rungs")) : Number.NaN;
    const rawPar = url ? Number(url.searchParams.get("par")) : Number.NaN;
    const rungs = Number.isInteger(rawRungs) && rawRungs >= 1 && rawRungs <= 20 ? rawRungs : null;
    const par = Number.isInteger(rawPar) && rawPar >= 1 && rawPar <= 20 ? rawPar : null;

    const indiaPuz = findIndiaPuzzle(parsed.campaignTag);
    const tagMatch = parsed.campaignTag
      ? parsed.campaignTag.match(/_([a-z]{4,5})_([a-z]{4,5})$/i)
      : null;
    const sWord = indiaPuz?.startWord ?? tagMatch?.[1]?.toUpperCase() ?? null;
    const tWord = indiaPuz?.targetWord ?? tagMatch?.[2]?.toUpperCase() ?? null;
    const resolvedPar = par ?? indiaPuz?.par ?? null;
    const wLen =
      indiaPuz?.wordLength ??
      (sWord && tWord && sWord.length === tWord.length && (sWord.length === 4 || sWord.length === 5)
        ? (sWord.length as LadderLength)
        : null);

    const targetLabel = rungs
      ? `Beat friend's ${rungs} rungs${resolvedPar ? ` (par ${resolvedPar})` : ""}`
      : indiaPuz
        ? `${indiaPuz.cityBattle}: ${indiaPuz.startWord} → ${indiaPuz.targetWord} (Par ${indiaPuz.par})`
        : sWord && tWord
          ? `Solve ${sWord} → ${tWord} on today's ladder`
          : "A friend invited you to beat today's ladder!";

    return {
      ...empty,
      hasChallenge: true,
      isSigned: false,
      bannerKicker: indiaPuz ? `India Challenge · Day ${indiaPuz.day}` : "Friend Challenge",
      bannerText: targetLabel,
      hudTargetText: rungs
        ? `Beat friend: ${rungs} rungs`
        : indiaPuz
          ? `${indiaPuz.startWord} → ${indiaPuz.targetWord} · Par ${indiaPuz.par}`
          : "Friend invite active",
      startWord: sWord,
      targetWord: tWord,
      wordLength: wLen,
      challengerMoves: rungs,
      challengerPar: resolvedPar,
      refCode: safeRef,
      utmSource: safeUtm,
      campaignTag: safeCampaignTag,
    };
  }

  return empty;
}

export function compareChallengeAttempt(
  challenger: ChallengePayload,
  acceptor: PuzzleOutcome,
): ChallengeComparison {
  if (!acceptor.solved) {
    return {
      verdict: "incomplete",
      moveDelta: acceptor.moves.length - challenger.mv,
      timeDeltaSeconds: Math.round(acceptor.elapsedSeconds - challenger.sec),
      headline: `Your friend's ${challenger.mv}-rung climb still stands`,
      subline: `Retry ${challenger.s} → ${challenger.t} or send back a rematch.`,
    };
  }

  if (challenger.ok === 0) {
    return {
      verdict: "beat",
      moveDelta: -1,
      timeDeltaSeconds: Math.round(acceptor.elapsedSeconds - challenger.sec),
      headline: "You solved the ladder that stumped your friend!",
      subline: `Finished ${challenger.s} → ${challenger.t} in ${acceptor.moves.length} rungs (par ${challenger.par}).`,
    };
  }

  const moveDelta = acceptor.moves.length - challenger.mv;
  const timeDeltaSeconds = Math.round(acceptor.elapsedSeconds - challenger.sec);

  if (moveDelta < 0 || (moveDelta === 0 && timeDeltaSeconds < 0)) {
    return {
      verdict: "beat",
      moveDelta,
      timeDeltaSeconds,
      headline:
        moveDelta < 0
          ? `You beat your friend by ${Math.abs(moveDelta)} ${Math.abs(moveDelta) === 1 ? "rung" : "rungs"}!`
          : `Same rungs (${acceptor.moves.length}), faster by ${Math.abs(timeDeltaSeconds)}s!`,
      subline: `Send your ${acceptor.moves.length}-rung card back to claim the rematch.`,
    };
  }

  if (moveDelta === 0 && timeDeltaSeconds === 0) {
    return {
      verdict: "tied",
      moveDelta: 0,
      timeDeltaSeconds: 0,
      headline: `Dead heat: ${acceptor.moves.length} rungs in ${acceptor.elapsedSeconds}s`,
      subline: "Compare your Path Fingerprints to see who took the wilder route.",
    };
  }

  return {
    verdict: "trailed",
    moveDelta,
    timeDeltaSeconds,
    headline:
      moveDelta > 0
        ? `Friend leads by ${moveDelta} ${moveDelta === 1 ? "rung" : "rungs"}`
        : `Tied on rungs (${acceptor.moves.length}), ${timeDeltaSeconds}s slower`,
    subline: "Try Daily 5 or tomorrow's midnight drop to settle the score.",
  };
}
