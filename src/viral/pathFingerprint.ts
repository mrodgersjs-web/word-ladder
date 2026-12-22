/**
 * Spoiler-free Path-Fingerprint & Near-Miss generator (I22).
 * Turns every Rungaroo climb into a unique, spoiler-free emoji ladder & route signature.
 */

import type {
  FingerprintRow,
  PathFingerprint,
  PuzzleOutcome,
  TileCellState,
} from "./types.ts";

/** Deterministic 32-bit FNV-1a hash (zero dependencies). */
export function fnv1aHex(input: string, chars = 8): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, chars);
}

function findChangedColumn(prevWord: string, nextWord: string): number {
  let changed = -1;
  const len = Math.min(prevWord.length, nextWord.length);
  for (let i = 0; i < len; i++) {
    if (prevWord.charCodeAt(i) !== nextWord.charCodeAt(i)) {
      if (changed !== -1) return -1;
      changed = i;
    }
  }
  return changed;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatViralHeadline(
  outcome: PuzzleOutcome,
  parDelta: number,
  isNearMiss: boolean,
): string {
  const isKids = outcome.mode === "kids";
  if (!outcome.solved) {
    return isKids
      ? "So close! Try the climb again"
      : isNearMiss
        ? "One rung short — finish my climb"
        : "Out of rungs — dare to solve it";
  }
  if (outcome.rungo) return "RUNGO! Beat par cleanly";
  if (outcome.hintsUsed > 0) return "Climbed with hints";
  if (parDelta <= -1) return "Under Par Climb!";
  if (parDelta === 0) return "Exact Par Climb";
  if (parDelta === 1) {
    return isKids ? "Great climb! Almost par" : "1 Over Par · Unique Route";
  }
  if (parDelta === 2) return "Scenic Route (+2)";
  return "Long Way Up";
}

function formatDareLine(
  outcome: PuzzleOutcome,
  parDelta: number,
  isNearMiss: boolean,
): string {
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  if (outcome.mode === "kids") {
    return `Can you climb ${start} → ${target} in ${outcome.par} steps?`;
  }
  if (!outcome.solved) {
    return `${start} → ${target} stopped me. Can you hit par ${outcome.par}?`;
  }
  if (outcome.rungo) {
    return `I hit RUNGO on ${start} → ${target} (${outcome.moves.length}/${outcome.par}). Beat it.`;
  }
  if (isNearMiss) {
    return `1 over par on ${start} → ${target}. Still nobody else's path — beat ${outcome.moves.length}.`;
  }
  if (parDelta === 0) {
    return `Matched par ${outcome.par} on ${start} → ${target}. Beat my ${outcome.moves.length} rungs!`;
  }
  return `Climbed ${start} → ${target} in ${outcome.moves.length} rungs (par ${outcome.par}). Beat my path.`;
}

export function buildPathFingerprint(outcome: PuzzleOutcome): PathFingerprint {
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  const len = outcome.wordLength;
  const moves = outcome.moves.map((w) => w.trim().toUpperCase());

  const rowsBottomToTop: FingerprintRow[] = [];
  rowsBottomToTop.push({
    rowIndex: 0,
    changedCol: -1,
    cells: Array.from({ length: len }, (): TileCellState => "anchor"),
  });

  let prev = start;
  const routeSignatureParts: string[] = [
    String(outcome.puzzleNo),
    String(len),
    outcome.solved ? "1" : "0",
  ];

  for (let idx = 0; idx < moves.length; idx++) {
    const word = moves[idx] ?? "";
    const isFinalWin = outcome.solved && idx === moves.length - 1;
    const changedCol = findChangedColumn(prev, word);
    routeSignatureParts.push(`${changedCol}`);

    const cells: TileCellState[] = [];
    for (let col = 0; col < len; col++) {
      if (isFinalWin) {
        cells.push("goal");
      } else if (word.charAt(col) === target.charAt(col)) {
        cells.push("hit");
      } else if (col === changedCol) {
        cells.push("changed");
      } else {
        cells.push("neutral");
      }
    }
    rowsBottomToTop.push({
      rowIndex: idx + 1,
      changedCol,
      cells,
    });
    prev = word;
  }

  if (!outcome.solved) {
    rowsBottomToTop.push({
      rowIndex: moves.length + 1,
      changedCol: -1,
      cells: Array.from({ length: len }, (): TileCellState => "miss"),
    });
  }

  const fpHash = fnv1aHex(routeSignatureParts.join("|"), 4);
  const id = `FP-${fpHash}`;

  const parDelta = moves.length - outcome.par;
  const isNearMiss =
    (!outcome.solved && moves.length >= Math.max(1, outcome.par - 1)) ||
    (outcome.solved && parDelta === 1);

  const isKids = outcome.mode === "kids";
  const emojiMap: Record<TileCellState, string> = {
    anchor: isKids ? "⬜" : "🟫",
    hit: isKids ? "🟦" : "🟨",
    changed: "🟧",
    neutral: "⬜",
    goal: "🟩",
    miss: "🟥",
  };

  const emojiRowsTopToBottom = [...rowsBottomToTop]
    .reverse()
    .map((r) => r.cells.map((c) => emojiMap[c]).join(""));

  const headline = formatViralHeadline(outcome, parDelta, isNearMiss);
  const dareLine = formatDareLine(outcome, parDelta, isNearMiss);

  return {
    id,
    rowsBottomToTop,
    emojiRowsTopToBottom,
    headline,
    dareLine,
    parDelta,
    isNearMiss,
  };
}

/** Verifies zero intermediate solution words leak into share copy or SVG cards. */
export function assertSpoilerFree(
  artifactText: string,
  outcome: PuzzleOutcome,
): { safe: boolean; leakedWords: string[] } {
  const start = outcome.startWord.trim().toUpperCase();
  const target = outcome.targetWord.trim().toUpperCase();
  const upperArtifact = artifactText.toUpperCase();

  const secretMoves = outcome.moves
    .map((w) => w.trim().toUpperCase())
    .filter((w) => w.length >= 3 && w !== start && w !== target);

  const leakedWords: string[] = [];
  for (const secret of secretMoves) {
    const boundaryRe = new RegExp(`\\b${escapeRegExp(secret)}\\b`, "i");
    if (boundaryRe.test(upperArtifact)) {
      leakedWords.push(secret);
    }
  }
  return { safe: leakedWords.length === 0, leakedWords };
}
