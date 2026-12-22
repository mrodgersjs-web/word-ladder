/**
 * Mobile 320px / 390px / 430px Layout Guard & Badges % Polish Helper (I22).
 */

import type {
  LayoutAuditResult,
  LayoutAuditViolation,
  MobileLayoutSnapshot,
  ViewportRect,
} from "./types.ts";

export function rectsOverlap(a: ViewportRect, b: ViewportRect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function computeSafeToastRect(params: {
  viewportWidth: number;
  viewportHeight: number;
  headerRect: ViewportRect;
  playerChipRect: ViewportRect | null;
  consentRect: ViewportRect | null;
  isInGame: boolean;
  toastWidth?: number;
  toastHeight?: number;
  safeAreaTop?: number;
  safeAreaBottom?: number;
}): ViewportRect {
  const safeTop = params.safeAreaTop ?? 0;
  const safeBottom = params.safeAreaBottom ?? 0;
  const maxW = Math.min(420, Math.max(160, params.viewportWidth - 24));
  const w = Math.min(params.toastWidth ?? 200, maxW);
  const h = params.toastHeight ?? 40;
  const x = Math.round((params.viewportWidth - w) / 2);

  if (params.isInGame) {
    const headerBottom = params.headerRect.y + params.headerRect.h;
    const y = Math.round(Math.max(headerBottom + 10, 60 + safeTop));
    return { x, y, w, h };
  }

  if (params.playerChipRect) {
    const chipBottom = params.playerChipRect.y + params.playerChipRect.h;
    const candidateTopY = Math.round(chipBottom + 10);
    const candidateTop: ViewportRect = { x, y: candidateTopY, w, h };
    if (!params.consentRect || !rectsOverlap(candidateTop, params.consentRect)) {
      return candidateTop;
    }
  }

  const bottomAnchor = params.consentRect
    ? params.consentRect.y - h - 12
    : params.viewportHeight - h - 16 - safeBottom;

  return { x, y: Math.max(8 + safeTop, Math.round(bottomAnchor)), w, h };
}

export function auditMobileLayout(snapshot: MobileLayoutSnapshot): LayoutAuditResult {
  const violations: LayoutAuditViolation[] = [];

  if (snapshot.scrollWidth > snapshot.viewportWidth) {
    violations.push({
      code: "HORIZONTAL_OVERFLOW",
      message: `scrollWidth (${snapshot.scrollWidth}px) exceeds viewportWidth (${snapshot.viewportWidth}px).`,
    });
  }

  if (snapshot.playerChipRect && rectsOverlap(snapshot.toastRect, snapshot.playerChipRect)) {
    violations.push({
      code: "TOAST_OVERLAPS_PLAYER_CHIP",
      message: `Toast (${JSON.stringify(snapshot.toastRect)}) overlaps player chip (${JSON.stringify(snapshot.playerChipRect)}).`,
    });
  }

  if (snapshot.consentRect && rectsOverlap(snapshot.toastRect, snapshot.consentRect)) {
    violations.push({
      code: "TOAST_OVERLAPS_CONSENT",
      message: "Toast overlaps the cookie consent dialog.",
    });
  }

  if (
    snapshot.toastRect.x < 4 ||
    snapshot.toastRect.x + snapshot.toastRect.w > snapshot.viewportWidth - 4 ||
    snapshot.toastRect.y < 0 ||
    snapshot.toastRect.y + snapshot.toastRect.h > snapshot.viewportHeight
  ) {
    violations.push({
      code: "TOAST_OUT_OF_VIEWPORT",
      message: `Toast exceeds viewport bounds on ${snapshot.viewportWidth}x${snapshot.viewportHeight}.`,
    });
  }

  if (snapshot.dailyPrimaryCtaRect.h < 44) {
    violations.push({
      code: "TOUCH_TARGET_TOO_SMALL",
      message: `Primary Daily CTA height (${snapshot.dailyPrimaryCtaRect.h}px) is below 44px touch guideline.`,
    });
  }

  const ctaBottom = snapshot.dailyPrimaryCtaRect.y + snapshot.dailyPrimaryCtaRect.h;
  if (ctaBottom > snapshot.viewportHeight * 0.65) {
    violations.push({
      code: "CTA_BELOW_FOLD",
      message: `Primary Daily CTA bottom (${ctaBottom}px) falls below 65% above-the-fold threshold (${Math.round(snapshot.viewportHeight * 0.65)}px).`,
    });
  }

  if (
    snapshot.consentRect &&
    snapshot.footerButtonsRect &&
    rectsOverlap(snapshot.consentRect, snapshot.footerButtonsRect)
  ) {
    violations.push({
      code: "CONSENT_OVERLAPS_FOOTER",
      message: "Cookie consent banner covers footer action buttons on mobile.",
    });
  }

  return {
    passed: violations.length === 0,
    viewport: `${snapshot.viewportWidth}x${snapshot.viewportHeight}`,
    violations,
  };
}

export function formatBadgeProgress(
  rawCurrent: unknown,
  rawTarget: unknown,
): {
  current: number;
  target: number;
  pct: number;
  done: boolean;
  labelLeft: string;
  labelRight: string;
} {
  const target =
    typeof rawTarget === "number" && Number.isFinite(rawTarget) && rawTarget > 0
      ? Math.floor(rawTarget)
      : 1;
  const numericCur =
    typeof rawCurrent === "number" && Number.isFinite(rawCurrent)
      ? Math.max(0, Math.floor(rawCurrent))
      : 0;
  const current = Math.min(numericCur, target);
  const pct = Math.max(0, Math.min(100, Math.round((current / target) * 100)));
  const done = current >= target;

  return {
    current,
    target,
    pct,
    done,
    labelLeft: done ? "Earned" : `${current} / ${target}`,
    labelRight: `${pct}%`,
  };
}
