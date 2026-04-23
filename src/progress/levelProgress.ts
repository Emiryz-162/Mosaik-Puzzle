export interface LevelProgress {
  completed: boolean;
}

type StoredProgressRecord = Record<string, LevelProgress>;

const STORAGE_KEY = 'mosaik_level_progress_v1';

export function recordLevelCompletion(levelId: string): LevelProgress {
  const record = readProgressRecord();
  const nextProgress: LevelProgress = {
    completed: true,
  };

  record[levelId] = nextProgress;
  writeProgressRecord(record);
  return nextProgress;
}

export function getLevelProgress(levelId: string): LevelProgress {
  const record = readProgressRecord();
  return record[levelId] ?? {
    completed: false,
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

      normalized[levelId] = {
        completed,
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
