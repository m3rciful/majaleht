// Colour theme. The choice stays in the browser (localStorage, no cookie):
// pages stay prerendered and nothing about it is stored on the server.
// HeroUI switches its variables with data-theme="light" | "dark" on <html>.

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export type ResolvedTheme = Exclude<Theme, "system">;

export const THEME_STORAGE_KEY = "majaleht_theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** A stored value as a theme; anything unknown follows the device. */
export function parseTheme(value: string | null | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}

export function resolveTheme(
  theme: Theme,
  prefersDark: boolean,
): ResolvedTheme {
  if (theme === "system") return prefersDark ? "dark" : "light";
  return theme;
}

/**
 * Runs in <head> before the first paint, so a dark page never flashes light.
 * Same logic as parseTheme/resolveTheme (a test keeps them in step).
 */
export const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t!=="light"&&t!=="dark")t=window.matchMedia&&window.matchMedia(${JSON.stringify(DARK_QUERY)}).matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
