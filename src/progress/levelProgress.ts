export interface LevelProgress {
  completed: boolean;
  bestMoves: number | null;
}

type StoredProgressRecord = Record<string, LevelProgress>;

const STORAGE_KEY = 'mosaik_level_progress_v1';

export function recordLevelCompletion(levelId: string, moves: number): LevelProgress {
  const safeMoves = Number.isFinite(moves) ? Math.max(0, Math.floor(moves)) : 0;
  const record = readProgressRecord();
  const previous = record[levelId];
  const nextBestMoves =
    previous?.bestMoves == null ? safeMoves : Math.min(previous.bestMoves, safeMoves);

  const nextProgress: LevelProgress = {
    completed: true,
    bestMoves: nextBestMoves,
  };

  record[levelId] = nextProgress;
  writeProgressRecord(record);
  return nextProgress;
}

export function getLevelProgress(levelId: string): LevelProgress {
  const record = readProgressRecord();
  return record[levelId] ?? {
    completed: false,
    bestMoves: null,
  };
}

export function getAllLevelProgress(): StoredProgressRecord {
  return readProgressRecord();
}

function readProgressRecord(): StoredProgressRecord {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const normalized: StoredProgressRecord = {};
    for (const [levelId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const candidate = value as Partial<LevelProgress>;
      const completed = candidate.completed === true;
      const bestMoves =
        typeof candidate.bestMoves === 'number' && Number.isFinite(candidate.bestMoves)
          ? Math.max(0, Math.floor(candidate.bestMoves))
          : null;

      normalized[levelId] = {
        completed,
        bestMoves,
      };
    }
    return normalized;
  } catch {
    return {};
  }
}

function writeProgressRecord(record: StoredProgressRecord): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Keep gameplay resilient even if storage quota is full or blocked.
  }
}
