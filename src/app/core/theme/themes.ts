export type ThemeGroup = 'light' | 'dark';

export const THEMES = [
  { id: 'light', label: 'Light', group: 'light' },
  { id: 'nord', label: 'Nord', group: 'light' },
  { id: 'emerald', label: 'Emerald', group: 'light' },
  { id: 'dracula', label: 'Dracula', group: 'dark' },
  { id: 'night', label: 'Night', group: 'dark' },
  { id: 'dim', label: 'Dim', group: 'dark' },
] as const satisfies readonly { id: string; label: string; group: ThemeGroup }[];

export type ThemeId = (typeof THEMES)[number]['id'];
export type ThemePreference = ThemeId | 'system';

// El script de src/index.html repite estos dos valores: cambiarlos en ambos lados.
export const SYSTEM_THEMES: Record<ThemeGroup, ThemeId> = { light: 'light', dark: 'dracula' };
export const THEME_STORAGE_KEY = 'aquacoop-theme';

export const isThemePreference = (value: string | null): value is ThemePreference =>
  value === 'system' || THEMES.some((theme) => theme.id === value);
