import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { THEME_STORAGE_KEY, themeScript } from "@/lib/theme";
import { ThemeSwitcher } from "./theme-switcher";

const html = document.documentElement;

/** jsdom has no matchMedia: pretend the device is dark or light. */
function deviceIsDark(dark: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: dark && query === "(prefers-color-scheme: dark)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

afterEach(() => {
  localStorage.clear();
  html.removeAttribute("data-theme");
  vi.unstubAllGlobals();
});

describe("ThemeSwitcher", () => {
  it("follows the device until something else is chosen", () => {
    renderWithIntl(<ThemeSwitcher />, "et");
    expect(screen.getByRole("radiogroup", { name: "Välimus" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Nagu seadmes" })).toBeChecked();
  });

  it("shows the stored choice", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    renderWithIntl(<ThemeSwitcher />);
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
  });

  it("applies and remembers the chosen theme", async () => {
    deviceIsDark(true);
    renderWithIntl(<ThemeSwitcher />);

    await userEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(html).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();

    await userEvent.click(
      screen.getByRole("radio", { name: "As on this device" }),
    );
    expect(html).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});

describe("themeScript", () => {
  const run = () => new Function(themeScript)();

  it("applies the stored theme", () => {
    deviceIsDark(true);
    localStorage.setItem(THEME_STORAGE_KEY, "light");
    run();
    expect(html).toHaveAttribute("data-theme", "light");
  });

  it("follows the device without a stored choice", () => {
    deviceIsDark(true);
    run();
    expect(html).toHaveAttribute("data-theme", "dark");

    deviceIsDark(false);
    localStorage.setItem(THEME_STORAGE_KEY, "nonsense");
    run();
    expect(html).toHaveAttribute("data-theme", "light");
  });
});
