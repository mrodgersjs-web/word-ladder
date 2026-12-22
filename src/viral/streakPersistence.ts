/**
 * Safe Daily Streak & Local Progress Persistence (zero login, zero PII).
 * Syncs cleanly with Rungaroo's profile stats and survives Safari/WebView/quota errors.
 */

import type { GameMode, PersistedStreakState, StorageLike } from "./types.ts";

const STREAK_KEY_PREFIX = "rg_streak_v1_";

function localDateKey(d: Date): string {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${d.getFullYear()}-${m < 10 ? "0" : ""}${m}-${day < 10 ? "0" : ""}${day}`;
}

function previousDateKey(dateIso: string): string {
  const parts = dateIso.split("-").map((x) => parseInt(x, 10));
  const y = parts[0] ?? 2026;
  const m = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const d = new Date(y, m, day);
  d.setDate(d.getDate() - 1);
  return localDateKey(d);
}

function safeNonNegInt(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export class StreakStore {
  private readonly storage: StorageLike;
  private readonly now: () => Date;

  constructor(storage: StorageLike, now: () => Date = () => new Date()) {
    this.storage = storage;
    this.now = now;
  }

  private keyFor(mode: GameMode): string {
    return `${STREAK_KEY_PREFIX}${mode === "kids" ? "kids" : "classic"}`;
  }

  read(mode: GameMode): PersistedStreakState {
    const raw = this.storage.getItem(this.keyFor(mode));
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<PersistedStreakState>;
        const lastSolvedDate =
          typeof parsed.lastSolvedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastSolvedDate)
            ? parsed.lastSolvedDate
            : "";
        const today = localDateKey(this.now());
        const yesterday = previousDateKey(today);
        const storedStreak = safeNonNegInt(parsed.streak);
        const activeStreak =
          lastSolvedDate === today || lastSolvedDate === yesterday ? storedStreak : 0;
        const bestStreak = Math.max(activeStreak, safeNonNegInt(parsed.bestStreak));
        return {
          streak: activeStreak,
          bestStreak,
          lastSolvedDate,
          totalSolved: safeNonNegInt(parsed.totalSolved),
          updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
        };
      } catch {
        // Corrupt JSON recovers safely to empty state
      }
    }
    return {
      streak: 0,
      bestStreak: 0,
      lastSolvedDate: "",
      totalSolved: 0,
      updatedAt: "",
    };
  }

  recordDailySolve(mode: GameMode, dateIso?: string): PersistedStreakState {
    const today = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : localDateKey(this.now());
    const yesterday = previousDateKey(today);
    const cur = this.read(mode);

    let nextStreak = cur.streak;
    if (cur.lastSolvedDate === today) {
      nextStreak = Math.max(1, cur.streak);
    } else if (cur.lastSolvedDate === yesterday) {
      nextStreak = cur.streak + 1;
    } else {
      nextStreak = 1;
    }

    const next: PersistedStreakState = {
      streak: nextStreak,
      bestStreak: Math.max(cur.bestStreak, nextStreak),
      lastSolvedDate: today,
      totalSolved: cur.lastSolvedDate === today ? Math.max(1, cur.totalSolved) : cur.totalSolved + 1,
      updatedAt: this.now().toISOString(),
    };
    this.storage.setItem(this.keyFor(mode), JSON.stringify(next));
    return next;
  }

  /** Reconcile persisted streak store with Rungaroo's WLEngine profile stats. */
  syncWithProfile(
    mode: GameMode,
    profileStats?: { streak?: number; bestStreak?: number; lastDaily?: string; solved?: number },
  ): PersistedStreakState {
    const stored = this.read(mode);
    const today = localDateKey(this.now());
    const yesterday = previousDateKey(today);

    const pLast =
      profileStats && typeof profileStats.lastDaily === "string" ? profileStats.lastDaily : "";
    const pActive =
      pLast === today || pLast === yesterday ? safeNonNegInt(profileStats?.streak) : 0;
    const pBest = safeNonNegInt(profileStats?.bestStreak);
    const pSolved = safeNonNegInt(profileStats?.solved);

    const mergedStreak = Math.max(stored.streak, pActive);
    const mergedBest = Math.max(stored.bestStreak, pBest, mergedStreak);
    const mergedLast = pLast >= stored.lastSolvedDate ? pLast : stored.lastSolvedDate;
    const mergedSolved = Math.max(stored.totalSolved, pSolved);

    const next: PersistedStreakState = {
      streak: mergedStreak,
      bestStreak: mergedBest,
      lastSolvedDate: mergedLast,
      totalSolved: mergedSolved,
      updatedAt: this.now().toISOString(),
    };

    if (mergedStreak > 0 || mergedBest > 0 || mergedSolved > 0) {
      this.storage.setItem(this.keyFor(mode), JSON.stringify(next));
    }
    return next;
  }

  formatBadgeLabel(state: PersistedStreakState): string {
    if (state.streak >= 2) {
      return `${state.streak}-day streak · Best ${state.bestStreak}`;
    }
    if (state.streak === 1) {
      return state.bestStreak > 1 ? `1-day streak · Best ${state.bestStreak}` : "1-day streak · Started today";
    }
    return state.bestStreak > 0 ? `Best streak ${state.bestStreak}d · Start today` : "Start your daily streak";
  }
}
