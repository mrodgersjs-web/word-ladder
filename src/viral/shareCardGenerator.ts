/**
 * 1-Tap WhatsApp Emoji Ladder Share Card + Canvas/SVG Story & OG Card Generator (I22).
 * Matches Rungaroo's Boardwalk brand palette (#103C3A, #FBF3E2, #E9B44C, #E4572E, #2F7D5B).
 * Zero runtime dependencies. Strictly spoiler-free.
 */

import { buildChallengeUrl } from "./challengeInvite.ts";
import { buildPathFingerprint } from "./pathFingerprint.ts";
import type {
  PathFingerprint,
  PuzzleOutcome,
  ShareCardArtifact,
  ShareCardOptions,
  TileCellState,
  WhatsAppShareBundle,
} from "./types.ts";

const PALETTE_CLASSIC = {
  bgDeep: "#103C3A",
  bgDeepAlt: "#0B2C2A",
  cream: "#FBF3E2",
  surface: "#FFFBF0",
  ink: "#103C3A",
  inkSoft: "#2A5651",
  inkMuted: "#B7CFC9",
  gold: "#F5C947",
  brass: "#E9B44C",
  terracotta: "#E4572E",
  green: "#2F7D5B",
  changed: "#E4572E",
  neutralTile: "#F6E9D3",
  neutralStroke: "#D6C3A0",
  miss: "#C84630",
};

const PALETTE_KIDS = {
  bgDeep: "#1B4B7A",
  bgDeepAlt: "#14375C",
  cream: "#FFFDF6",
  surface: "#FFFFFF",
  ink: "#14375C",
  inkSoft: "#2C5E8F",
  inkMuted: "#CBE3FA",
  gold: "#FFD24C",
  brass: "#F08A2C",
  terracotta: "#F08A2C",
  green: "#2EB872",
  changed: "#29A3E8",
  neutralTile: "#EEF6FF",
  neutralStroke: "#BBD6F5",
  miss: "#E05A5A",
};

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? "0" : ""}${rem}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function tileColorFor(
  state: TileCellState,
  palette: typeof PALETTE_CLASSIC,
): { fill: string; stroke: string; text: string } {
  switch (state) {
    case "anchor":
      return { fill: palette.gold, stroke: palette.brass, text: palette.ink };
    case "goal":
      return { fill: palette.green, stroke: "#1E5B40", text: "#FFFFFF" };
    case "hit":
      return { fill: palette.gold, stroke: palette.brass, text: palette.ink };
    case "changed":
      return { fill: palette.changed, stroke: "#B23F1C", text: "#FFFFFF" };
    case "miss":
      return { fill: palette.miss, stroke: "#8F2B1C", text: "#FFFFFF" };
    case "neutral":
    default:
      return {
        fill: palette.neutralTile,
        stroke: palette.neutralStroke,
        text: palette.inkSoft,
      };
  }
}

export function buildShareText(
  outcome: PuzzleOutcome,
  fingerprint: PathFingerprint,
  challengeUrl: string,
): string {
  const modeLabel = outcome.mode === "kids" ? "Rungaroo Kids" : "Rungaroo";
  const header = `${modeLabel} #${outcome.puzzleNo} (${outcome.wordLength}L) · ${fingerprint.headline}`;
  const stats = [
    `Rungs ${outcome.moves.length}/${outcome.par}`,
    `Time ${formatDuration(outcome.elapsedSeconds)}`,
    outcome.streakDays > 0 ? `🔥 ${outcome.streakDays}d streak` : null,
    `Route ${fingerprint.id}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines = [
    header,
    `${outcome.startWord.toUpperCase()} → ${outcome.targetWord.toUpperCase()} · ${stats}`,
    ...fingerprint.emojiRowsTopToBottom,
    fingerprint.dareLine,
    challengeUrl,
  ];
  return lines.join("\n");
}

/**
 * Builds the 1-tap WhatsApp Emoji Ladder Share Card deep link (`https://wa.me/?text=...`)
 * with spoiler-free emoji ladder, Path Fingerprint, daily streak, and ?c=&ref= challenge link.
 */
export function buildWhatsAppShareBundle(
  outcome: PuzzleOutcome,
  opts?: { baseUrl?: string; refCode?: string | null },
): WhatsAppShareBundle {
  const fingerprint = buildPathFingerprint(outcome);
  const safeRef = outcome.mode === "kids" ? null : (opts?.refCode ?? null);
  const challengeUrl = buildChallengeUrl(outcome, {
    baseUrl: opts?.baseUrl,
    refCode: safeRef ?? undefined,
    channel: "whatsapp",
  });
  const text = buildShareText(outcome, fingerprint, challengeUrl);
  const href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  return {
    href,
    text,
    challengeUrl,
    fingerprint,
    refCode: safeRef,
  };
}

function renderLadderSvgGroup(
  outcome: PuzzleOutcome,
  fingerprint: PathFingerprint,
  palette: typeof PALETTE_CLASSIC,
  bounds: { x: number; y: number; width: number; height: number },
): string {
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  const cols = outcome.wordLength;
  const rowsTop = [...fingerprint.rowsBottomToTop].reverse();
  const maxVisibleRows = 9;
  const displayRows =
    rowsTop.length <= maxVisibleRows
      ? rowsTop
      : [rowsTop[0]!, ...rowsTop.slice(1, maxVisibleRows - 1), rowsTop[rowsTop.length - 1]!];

  const gap = 12;
  const maxTileByWidth = Math.floor((bounds.width - 72 - gap * (cols - 1)) / cols);
  const maxTileByHeight = Math.floor(
    (bounds.height - 56 - gap * (displayRows.length - 1)) / displayRows.length,
  );
  const tile = Math.max(34, Math.min(84, maxTileByWidth, maxTileByHeight));
  const gridW = cols * tile + (cols - 1) * gap;
  const gridH = displayRows.length * tile + (displayRows.length - 1) * gap;
  const gx = Math.round(bounds.x + (bounds.width - gridW) / 2);
  const gy = Math.round(bounds.y + (bounds.height - gridH) / 2);

  const railLeft = gx - 24;
  const railRight = gx + gridW + 24;
  const parts: string[] = [];

  parts.push(
    `<rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" rx="28" fill="${palette.bgDeepAlt}" fill-opacity="0.58" stroke="${palette.brass}" stroke-opacity="0.45" stroke-width="2.5"/>`,
  );
  parts.push(
    `<line x1="${railLeft}" y1="${gy - 10}" x2="${railLeft}" y2="${gy + gridH + 10}" stroke="${palette.cream}" stroke-opacity="0.32" stroke-width="5" stroke-linecap="round"/>`,
  );
  parts.push(
    `<line x1="${railRight}" y1="${gy - 10}" x2="${railRight}" y2="${gy + gridH + 10}" stroke="${palette.cream}" stroke-opacity="0.32" stroke-width="5" stroke-linecap="round"/>`,
  );

  displayRows.forEach((row, rIdx) => {
    const ry = gy + rIdx * (tile + gap);
    const isTopSummit = rIdx === 0;
    const isBottomStart = rIdx === displayRows.length - 1;

    row.cells.forEach((cellState, cIdx) => {
      const rx = gx + cIdx * (tile + gap);
      const colStyle = tileColorFor(cellState, palette);
      const radius = Math.round(tile * 0.2);

      parts.push(
        `<rect x="${rx}" y="${ry}" width="${tile}" height="${tile}" rx="${radius}" fill="${colStyle.fill}" stroke="${colStyle.stroke}" stroke-width="2.5"/>`,
      );

      let glyph = "";
      if (isTopSummit) {
        glyph = target.charAt(cIdx);
      } else if (isBottomStart) {
        glyph = start.charAt(cIdx);
      } else if (cellState === "changed") {
        parts.push(
          `<circle cx="${rx + tile / 2}" cy="${ry + tile / 2}" r="${Math.max(5, Math.round(tile * 0.13))}" fill="#FFFFFF" fill-opacity="0.9"/>`,
        );
      }

      if (glyph) {
        const fontSize = Math.round(tile * 0.52);
        parts.push(
          `<text x="${rx + tile / 2}" y="${ry + tile * 0.68}" text-anchor="middle" font-family="'Bungee','Arial Black','DM Sans',system-ui,sans-serif" font-weight="800" font-size="${fontSize}" fill="${colStyle.text}">${escapeXml(glyph)}</text>`,
        );
      }
    });
  });

  return parts.join("\n");
}

function renderStorySvg(
  outcome: PuzzleOutcome,
  fingerprint: PathFingerprint,
  challengeUrl: string,
): string {
  const palette = outcome.mode === "kids" ? PALETTE_KIDS : PALETTE_CLASSIC;
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  const streakLabel =
    outcome.streakDays > 0 ? `${outcome.streakDays}-DAY STREAK` : "DAILY STREAK START";
  const modePill =
    outcome.mode === "kids"
      ? `RUNGAROO KIDS · #${outcome.puzzleNo}`
      : `DAILY #${outcome.puzzleNo} · ${outcome.wordLength}-LETTER`;
  const shortHost = new URL(challengeUrl).host;

  const ladderSvg = renderLadderSvgGroup(outcome, fingerprint, palette, {
    x: 96,
    y: 520,
    width: 888,
    height: 760,
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" role="img" aria-label="${escapeXml(`Rungaroo #${outcome.puzzleNo} climb graphic: ${start} to ${target}`)}">
  <defs>
    <linearGradient id="rgBgStory" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgDeep}"/>
      <stop offset="100%" stop-color="${palette.bgDeepAlt}"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#rgBgStory)"/>
  <text x="540" y="290" text-anchor="middle" font-family="'Bungee','Arial Black',system-ui,sans-serif" font-weight="900" font-size="84" letter-spacing="2" fill="${palette.gold}">RUNGAROO™</text>
  <rect x="290" y="324" width="500" height="52" rx="26" fill="${palette.cream}" fill-opacity="0.14" stroke="${palette.gold}" stroke-opacity="0.45" stroke-width="2"/>
  <text x="540" y="359" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="24" letter-spacing="2.5" fill="${palette.cream}">${escapeXml(modePill)}</text>
  <text x="540" y="446" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="46" fill="#FFFFFF">${escapeXml(fingerprint.headline)}</text>
  <text x="540" y="492" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="700" font-size="26" fill="${palette.inkMuted}">${escapeXml(`${start} → ${target} · ${outcome.theme}`)}</text>
  ${ladderSvg}
  <g transform="translate(96, 1316)">
    <rect x="0" y="0" width="206" height="118" rx="20" fill="${palette.cream}"/>
    <text x="103" y="48" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="20" fill="${palette.inkSoft}">RUNGS</text>
    <text x="103" y="94" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="40" fill="${palette.ink}">${outcome.moves.length}/${outcome.par}</text>
    <rect x="227" y="0" width="206" height="118" rx="20" fill="${palette.cream}"/>
    <text x="330" y="48" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="20" fill="${palette.inkSoft}">TIME</text>
    <text x="330" y="94" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="40" fill="${palette.ink}">${escapeXml(formatDuration(outcome.elapsedSeconds))}</text>
    <rect x="454" y="0" width="206" height="118" rx="20" fill="${palette.cream}"/>
    <text x="557" y="48" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="20" fill="${palette.inkSoft}">STREAK</text>
    <text x="557" y="94" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="40" fill="${palette.terracotta}">${outcome.streakDays}d</text>
    <rect x="681" y="0" width="207" height="118" rx="20" fill="${palette.cream}"/>
    <text x="784" y="48" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="20" fill="${palette.inkSoft}">PATH ID</text>
    <text x="784" y="94" text-anchor="middle" font-family="'DM Sans',monospace,sans-serif" font-weight="800" font-size="30" fill="${palette.ink}">${escapeXml(fingerprint.id)}</text>
  </g>
  <rect x="96" y="1466" width="888" height="142" rx="26" fill="${palette.terracotta}"/>
  <text x="540" y="1526" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="900" font-size="34" fill="#FFFFFF">BEAT MY CLIMB · ${escapeXml(streakLabel)}</text>
  <text x="540" y="1576" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="700" font-size="22" fill="${palette.cream}">${escapeXml(shortHost)} · Free daily word ladder · No download</text>
</svg>`;
}

function renderOgSvg(
  outcome: PuzzleOutcome,
  fingerprint: PathFingerprint,
  challengeUrl: string,
): string {
  const palette = outcome.mode === "kids" ? PALETTE_KIDS : PALETTE_CLASSIC;
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  const shortHost = new URL(challengeUrl).host;

  const ladderSvg = renderLadderSvgGroup(outcome, fingerprint, palette, {
    x: 690,
    y: 44,
    width: 458,
    height: 542,
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(`Rungaroo #${outcome.puzzleNo} challenge graphic: ${start} to ${target}`)}">
  <defs>
    <linearGradient id="rgBgOg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgDeep}"/>
      <stop offset="100%" stop-color="${palette.bgDeepAlt}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#rgBgOg)"/>
  <text x="64" y="128" font-family="'Bungee','Arial Black',system-ui,sans-serif" font-weight="900" font-size="64" letter-spacing="1.5" fill="${palette.gold}">RUNGAROO™</text>
  <text x="64" y="176" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="26" fill="${palette.cream}">${escapeXml(`Daily #${outcome.puzzleNo} · ${start} → ${target} · Par ${outcome.par}`)}</text>
  <text x="64" y="252" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="38" fill="#FFFFFF">${escapeXml(fingerprint.headline)}</text>
  <text x="64" y="298" font-family="'DM Sans',system-ui,sans-serif" font-weight="600" font-size="22" fill="${palette.inkMuted}">${escapeXml(`Change one letter at a time · Route ${fingerprint.id}`)}</text>
  <g transform="translate(64, 342)">
    <rect x="0" y="0" width="176" height="92" rx="16" fill="${palette.cream}"/>
    <text x="88" y="34" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="16" fill="${palette.inkSoft}">RUNGS</text>
    <text x="88" y="74" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="32" fill="${palette.ink}">${outcome.moves.length}/${outcome.par}</text>
    <rect x="192" y="0" width="176" height="92" rx="16" fill="${palette.cream}"/>
    <text x="280" y="34" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="16" fill="${palette.inkSoft}">TIME</text>
    <text x="280" y="74" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="32" fill="${palette.ink}">${escapeXml(formatDuration(outcome.elapsedSeconds))}</text>
    <rect x="384" y="0" width="176" height="92" rx="16" fill="${palette.cream}"/>
    <text x="472" y="34" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="800" font-size="16" fill="${palette.inkSoft}">STREAK</text>
    <text x="472" y="74" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="800" font-size="32" fill="${palette.terracotta}">${outcome.streakDays}d</text>
  </g>
  <rect x="64" y="476" width="560" height="84" rx="18" fill="${palette.terracotta}"/>
  <text x="344" y="516" text-anchor="middle" font-family="'Bungee','DM Sans',sans-serif" font-weight="900" font-size="25" fill="#FFFFFF">TAP TO BEAT THIS CLIMB</text>
  <text x="344" y="546" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-weight="700" font-size="16" fill="${palette.cream}">${escapeXml(shortHost)} · Free daily puzzle · No download</text>
  ${ladderSvg}
</svg>`;
}

export function generateShareCard(
  outcome: PuzzleOutcome,
  options: ShareCardOptions,
): ShareCardArtifact {
  const fingerprint = buildPathFingerprint(outcome);
  const channel =
    options.channel ??
    (options.format === "story_9_16" ? "instagram_story" : "whatsapp");
  const challengeUrl =
    options.includeChallengeUrl === false
      ? (options.baseUrl ?? "https://www.rungaroo.com/")
      : buildChallengeUrl(outcome, {
          baseUrl: options.baseUrl,
          refCode: options.refCode,
          channel,
        });

  const isStory = options.format === "story_9_16";
  const width = isStory ? 1080 : 1200;
  const height = isStory ? 1920 : 630;
  const svg = isStory
    ? renderStorySvg(outcome, fingerprint, challengeUrl)
    : renderOgSvg(outcome, fingerprint, challengeUrl);

  const shareText = buildShareText(outcome, fingerprint, challengeUrl);
  const filename = `rungaroo-no${outcome.puzzleNo}-${isStory ? "story-1080x1920" : "og-1200x630"}.png`;

  return {
    format: options.format,
    width,
    height,
    svg,
    shareText,
    challengeUrl,
    fingerprint,
    filename,
  };
}

export async function renderShareCardToPngBlob(
  artifact: ShareCardArtifact,
  env?: {
    createCanvas?: (w: number, h: number) => HTMLCanvasElement;
    createImage?: () => HTMLImageElement;
  },
): Promise<Blob> {
  const canvas =
    env?.createCanvas?.(artifact.width, artifact.height) ??
    (() => {
      const c = document.createElement("canvas");
      c.width = artifact.width;
      c.height = artifact.height;
      return c;
    })();
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const svgBlob = new Blob([artifact.svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = env?.createImage?.() ?? new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to rasterize Rungaroo share SVG."));
      img.src = svgUrl;
    });
    ctx.drawImage(img, 0, 0, artifact.width, artifact.height);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG export returned null."))),
      "image/png",
      1.0,
    );
  });
}

export async function executeOneTapShare(
  outcome: PuzzleOutcome,
  options: ShareCardOptions,
): Promise<{
  method: "web_share_file" | "web_share_text" | "download_and_copy";
  artifact: ShareCardArtifact;
}> {
  const artifact = generateShareCard(outcome, options);
  const nav = typeof navigator !== "undefined" ? navigator : undefined;

  if (typeof document !== "undefined" && typeof Blob !== "undefined") {
    try {
      const pngBlob = await renderShareCardToPngBlob(artifact);
      if (nav && typeof nav.share === "function" && typeof File !== "undefined") {
        const file = new File([pngBlob], artifact.filename, { type: "image/png" });
        const shareData = {
          title: `Rungaroo #${outcome.puzzleNo}`,
          text: artifact.fingerprint.dareLine,
          url: artifact.challengeUrl,
          files: [file],
        };
        if (typeof nav.canShare !== "function" || nav.canShare(shareData)) {
          await nav.share(shareData);
          return { method: "web_share_file", artifact };
        }
      }
      const dlUrl = URL.createObjectURL(pngBlob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = artifact.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
    } catch {
      // Fall through to text share / clipboard
    }
  }

  if (nav && typeof nav.share === "function") {
    try {
      await nav.share({
        title: `Rungaroo #${outcome.puzzleNo}`,
        text: artifact.shareText,
        url: artifact.challengeUrl,
      });
      return { method: "web_share_text", artifact };
    } catch {
      // User cancelled or blocked
    }
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
    try {
      await nav.clipboard.writeText(artifact.shareText);
    } catch {
      // Clipboard may require focus in headless browsers
    }
  }
  return { method: "download_and_copy", artifact };
}
