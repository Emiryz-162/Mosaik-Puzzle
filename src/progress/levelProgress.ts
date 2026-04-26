export interface LevelProgress {
  completed: boolean;
}

type StoredProgressRecord = Record<string, LevelProgress>;

const STORAGE_KEY = 'mosaik_level_progress_v1';

const getStorage = (): Storage | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export function recordLevelCompletion(levelId: string): LevelProgress {
  const record = readProgressRecord();
  const nextProgress: LevelProgress = {
    completed: true,
  };

  record[levelId] = nextProgress;
  writeProgressRecord(record);
  return nextProgress;
}

export function getAllLevelProgress(): StoredProgressRecord {
  return readProgressRecord();
}

export function computeSequentialUnlockedLevelCount(
  orderedLevelIds: readonly string[],
  progressRecord?: Record<string, LevelProgress>,
): number {
  if (orderedLevelIds.length === 0) {
    return 0;
  }

  const progress = progressRecord ?? readProgressRecord();
  let unlockedCount = 1;

  for (let index = 0; index < orderedLevelIds.length; index++) {
    const levelId = orderedLevelIds[index];
    if (progress[levelId]?.completed !== true) {
      break;
    }
    unlockedCount = index + 2;
  }

  return Math.min(orderedLevelIds.length, Math.max(1, unlockedCount));
}

function readProgressRecord(): StoredProgressRecord {
  const storage = getStorage();
  if (!storage) {
    return {};
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return {};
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
  const storage = getStorage();
  if (!storage) {
    return;
  }

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Keep gameplay resilient even if storage quota is full or blocked.
  }
}
