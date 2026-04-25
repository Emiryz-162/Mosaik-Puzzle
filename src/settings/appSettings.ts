export type AppSettingKey = 'music' | 'sfx' | 'haptic' | 'zenParticles' | 'cinematicMotion';

export type AppSettings = Record<AppSettingKey, boolean>;

const APP_SETTINGS_STORAGE_KEY = 'mosaik_app_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  music: true,
  sfx: true,
  haptic: true,
  zenParticles: true,
  cinematicMotion: true,
};

export const APP_SETTING_ITEMS: Array<{ key: AppSettingKey; label: string }> = [
  {
    key: 'music',
    label: 'Music',
  },
  {
    key: 'sfx',
    label: 'FX',
  },
  {
    key: 'haptic',
    label: 'Haptics',
  },
];

const ALWAYS_ON_SETTINGS: AppSettingKey[] = ['zenParticles', 'cinematicMotion'];

const getStorage = (): Storage | undefined => {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export const readAppSettings = (): AppSettings => {
  const storage = getStorage();
  if (!storage) {
    return { ...DEFAULT_APP_SETTINGS };
  }

  const raw = storage.getItem(APP_SETTINGS_STORAGE_KEY);
  if (!raw) return { ...DEFAULT_APP_SETTINGS };

  try {
    const parsed = JSON.parse(raw) as Partial<Record<AppSettingKey, unknown>>;
    const normalized: AppSettings = { ...DEFAULT_APP_SETTINGS };
    for (const key of Object.keys(DEFAULT_APP_SETTINGS) as AppSettingKey[]) {
      if (typeof parsed[key] === 'boolean') {
        normalized[key] = parsed[key] as boolean;
      }
    }
    for (const key of ALWAYS_ON_SETTINGS) {
      normalized[key] = true;
    }
    return normalized;
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
};

export const persistAppSettings = (settings: AppSettings): void => {
  const storage = getStorage();
  if (!storage) return;
  try {
    const normalized: AppSettings = { ...settings };
    for (const key of ALWAYS_ON_SETTINGS) {
      normalized[key] = true;
    }
    storage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Keep scene interactions resilient when storage is unavailable.
  }
};
