import { describe, expect, it } from "vitest";
import { renderLoginLinkEmail } from "./login-link";

const url =
  "http://localhost:3000/api/auth/magic-link/verify?token=abc&callbackURL=%2Fet";

describe("renderLoginLinkEmail", () => {
  it("contains the link and its lifetime in text and HTML", () => {
    const mail = renderLoginLinkEmail({ locale: "en", url, minutes: 15 });
    expect(mail.subject).toBe("Your sign-in link");
    expect(mail.text).toContain(url);
    expect(mail.text).toContain("15 minutes");
    // The & in the URL is escaped in the HTML attribute
    expect(mail.html).toContain(url.replaceAll("&", "&amp;"));
    expect(mail.html).toContain('lang="en"');
  });

  it("is written in the requested language", () => {
    expect(
      renderLoginLinkEmail({ locale: "et", url, minutes: 15 }).subject,
    ).toBe("Sinu sisselogimislink");
    expect(
      renderLoginLinkEmail({ locale: "ru", url, minutes: 15 }).text,
    ).toContain("15 минут");
  });
});
