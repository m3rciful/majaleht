import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { LanguageSwitcher } from "./language-switcher";

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/profile",
  useRouter: () => router,
}));

describe("LanguageSwitcher", () => {
  it("names every language in itself and checks the current one", () => {
    renderWithIntl(<LanguageSwitcher />, "et");
    expect(screen.getByRole("radiogroup", { name: "Keel" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Eesti" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "English" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Русский" })).toBeVisible();
  });

  it("opens the same page in the chosen language", async () => {
    renderWithIntl(<LanguageSwitcher />, "en");
    await userEvent.click(screen.getByRole("radio", { name: "Русский" }));
    expect(router.replace).toHaveBeenCalledWith("/profile", { locale: "ru" });
  });
});
