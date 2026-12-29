import type { ThemeMode } from './types';

const WORKSPACE_THEME_KEY = 'so_tai_chinh_theme';
const CHI_TIEU_THEME_KEY = 'chitieu_theme';
const SO_NO_THEME_KEY = 'so-no-theme';

export function getInitialTheme(): ThemeMode {
  try {
    const saved =
      localStorage.getItem(WORKSPACE_THEME_KEY) ||
      localStorage.getItem(CHI_TIEU_THEME_KEY) ||
      localStorage.getItem(SO_NO_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyWorkspaceTheme(theme: ThemeMode): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(WORKSPACE_THEME_KEY, theme);
    localStorage.setItem(CHI_TIEU_THEME_KEY, theme);
    localStorage.setItem(SO_NO_THEME_KEY, theme);
  } catch {
    // Ignore storage access errors
  }
}

export function syncThemeToIframe(iframe: HTMLIFrameElement | null, theme: ThemeMode): void {
  try {
    const doc = iframe?.contentDocument;
    if (!doc?.documentElement) return;
    doc.documentElement.setAttribute('data-theme', theme);
    const innerToggle = doc.getElementById('themeToggle') as HTMLInputElement | null;
    if (innerToggle) {
      innerToggle.checked = theme === 'dark';
    }
  } catch {
    // Same-origin access guard
  }
}
