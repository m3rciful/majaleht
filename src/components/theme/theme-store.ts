// Browser side of the colour theme (see src/lib/theme.ts): read, save and
// apply the choice, and tell subscribers when it changes.
import {
  DARK_QUERY,
  parseTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  type Theme,
} from "@/lib/theme";

const CHANGE_EVENT = "majaleht-theme";

export function getStoredTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system"; // storage blocked
  }
}

function prefersDark(): boolean {
  return window.matchMedia?.(DARK_QUERY).matches ?? false;
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute(
    "data-theme",
    resolveTheme(theme, prefersDark()),
  );
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // storage blocked: the theme still applies until the page is left
  }
  applyTheme(theme);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Calls back when the choice changes here or in another tab. */
export function subscribeTheme(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** Calls back when the device switches between light and dark. */
export function subscribeDeviceTheme(callback: () => void) {
  const media = window.matchMedia?.(DARK_QUERY);
  media?.addEventListener("change", callback);
  return () => media?.removeEventListener("change", callback);
}
