/**
 * Rungaroo I22 Viral Product Kit — Shared Domain Types.
 * Zero runtime dependencies. Kids-mode COPPA hard-blocked by design.
 */

export type GameMode = "classic" | "kids";
export type LadderLength = 4 | 5;
export type ShareCardFormat = "story_9_16" | "og_16_9";
export type ShareChannel =
  | "native"
  | "whatsapp"
  | "sms"
  | "instagram_story"
  | "instagram_reel"
  | "creator"
  | "youtube"
  | "tiktok"
  | "x"
  | "copy_link"
  | "download_png"
  | "pwa";

export interface PuzzleOutcome {
  puzzleNo: number;
  dateIso: string;
  mode: GameMode;
  wordLength: LadderLength;
  theme: string;
  startWord: string;
  targetWord: string;
  moves: string[];
  par: number;
  solved: boolean;
  rungo: boolean;
  hintsUsed: number;
  undosUsed: number;
  elapsedSeconds: number;
  streakDays: number;
  pointsEarned: number;
}

export type TileCellState = "anchor" | "hit" | "changed" | "neutral" | "goal" | "miss";

export interface FingerprintRow {
  rowIndex: number;
  changedCol: number;
  cells: TileCellState[];
}

export interface PathFingerprint {
  id: string;
  rowsBottomToTop: FingerprintRow[];
  emojiRowsTopToBottom: string[];
  headline: string;
  dareLine: string;
  parDelta: number;
  isNearMiss: boolean;
}

export interface ChallengePayload {
  v: 1;
  p: number;
  m: GameMode;
  l: LadderLength;
  s: string;
  t: string;
  mv: number;
  par: number;
  sec: number;
  rg: 0 | 1;
  ok: 0 | 1;
  fp: string;
  st: number;
  ref: string;
  chk: string;
}

export interface ChallengeDecodeResult {
  ok: boolean;
  payload?: ChallengePayload;
  error?: string;
}

export interface ChallengeComparison {
  verdict: "beat" | "tied" | "trailed" | "incomplete";
  moveDelta: number;
  timeDeltaSeconds: number;
  headline: string;
  subline: string;
}

export interface LandingChallengeInfo {
  hasChallenge: boolean;
  isSigned: boolean;
  bannerKicker: string | null;
  bannerText: string | null;
  hudTargetText: string | null;
  startWord: string | null;
  targetWord: string | null;
  wordLength: LadderLength | null;
  puzzleNo: number | null;
  challengerMoves: number | null;
  challengerPar: number | null;
  challengerTimeSec: number | null;
  challengerFp: string | null;
  refCode: string | null;
  utmSource: string | null;
  campaignTag: string | null;
  payload: ChallengePayload | null;
}

export interface ShareCardOptions {
  format: ShareCardFormat;
  baseUrl?: string;
  refCode?: string;
  channel?: ShareChannel;
  includeChallengeUrl?: boolean;
}

export interface ShareCardArtifact {
  format: ShareCardFormat;
  width: number;
  height: number;
  svg: string;
  shareText: string;
  challengeUrl: string;
  fingerprint: PathFingerprint;
  filename: string;
}

export interface WhatsAppShareBundle {
  href: string;
  text: string;
  challengeUrl: string;
  fingerprint: PathFingerprint;
  refCode: string | null;
}

export type ReferralEventType =
  | "invite_created"
  | "whatsapp_share_clicked"
  | "share_card_exported"
  | "challenge_link_copied"
  | "challenge_link_opened"
  | "referred_puzzle_started"
  | "referred_puzzle_solved"
  | "pwa_launch"
  | "pwa_install_prompted"
  | "pwa_installed";

export interface ReferralEvent {
  type: ReferralEventType;
  ts: string;
  puzzleNo: number;
  mode: "classic";
  refCode: string;
  channel: ShareChannel;
  fingerprintId?: string;
  campaignTag?: string;
}

export interface ViralTelemetryEvent {
  name: string;
  params: Record<string, string | number>;
}

export type TelemetrySink = (name: string, params: Record<string, string | number>) => void;

export interface KFactorSnapshot {
  uniqueReferrers: number;
  totalInvitesSent: number;
  uniqueLinksOpened: number;
  referredStarts: number;
  referredSolves: number;
  invitesPerUser: number;
  openToStartRate: number;
  inviteToSolveRate: number;
  kFactor: number;
  meetsTargetK12: boolean;
}

export interface PersistedStreakState {
  streak: number;
  bestStreak: number;
  lastSolvedDate: string;
  totalSolved: number;
  updatedAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MobileLayoutSnapshot {
  viewportWidth: number;
  viewportHeight: number;
  scrollWidth: number;
  isInGame: boolean;
  headerRect: ViewportRect;
  playerChipRect: ViewportRect | null;
  toastRect: ViewportRect;
  consentRect: ViewportRect | null;
  dailyPrimaryCtaRect: ViewportRect;
  footerButtonsRect: ViewportRect | null;
  safeAreaTop?: number;
  safeAreaBottom?: number;
}

export interface LayoutAuditViolation {
  code:
    | "HORIZONTAL_OVERFLOW"
    | "TOAST_OVERLAPS_PLAYER_CHIP"
    | "TOAST_OVERLAPS_CONSENT"
    | "TOAST_OUT_OF_VIEWPORT"
    | "CTA_BELOW_FOLD"
    | "TOUCH_TARGET_TOO_SMALL"
    | "CONSENT_OVERLAPS_FOOTER";
  message: string;
}

export interface LayoutAuditResult {
  passed: boolean;
  viewport: string;
  violations: LayoutAuditViolation[];
}
