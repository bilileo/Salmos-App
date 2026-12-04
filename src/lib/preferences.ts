import { BibleVersion } from './bible';

export type ReadingTheme = 'light' | 'dark' | 'warm' | 'oled';

export interface UserPreferences {
  theme: ReadingTheme;
  fontIdx: number; // 0 = Compacto, 1 = Normal, 2 = Grande
  defaultVersion: BibleVersion;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  fontIdx: 1,
  defaultVersion: 'RV1960',
};

const PREFS_STORAGE_KEY = 'salmos_lgc_preferences';
const VALID_THEMES: ReadingTheme[] = ['light', 'dark', 'warm', 'oled'];

export function getUserPreferences(): UserPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      theme: VALID_THEMES.includes(parsed.theme)
        ? parsed.theme
        : DEFAULT_PREFERENCES.theme,
      fontIdx:
        typeof parsed.fontIdx === 'number' && parsed.fontIdx >= 0 && parsed.fontIdx <= 2
          ? parsed.fontIdx
          : DEFAULT_PREFERENCES.fontIdx,
      defaultVersion: parsed.defaultVersion || DEFAULT_PREFERENCES.defaultVersion,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function applyThemeToDocument(theme: ReadingTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
}

export function saveUserPreferences(partial: Partial<UserPreferences>): UserPreferences {
  const next = { ...getUserPreferences(), ...partial };
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorar si el almacenamiento está bloqueado
  }
  applyThemeToDocument(next.theme);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('salmos-prefs-changed'));
  }
  return next;
}