import { describe, expect, it } from "vitest";
import {
  renderAnnouncementEmail,
  renderFaultStatusEmail,
  renderNewFaultEmail,
} from "./notifications";

const appUrl = "https://ku.example.ee";

describe("notification e-mails", () => {
  it("announcement: title, body, link and where to turn it off", () => {
    const mail = renderAnnouncementEmail({
      locale: "en",
      appUrl,
      id: "a1",
      address: "Näidise tn 1",
      title: "Water off on Monday",
      body: "From 9 to 12.\n<b>Sorry</b>",
      staircaseNumber: 2,
    });
    expect(mail.subject).toBe("Announcement: Water off on Monday");
    expect(mail.text).toContain(
      "New announcement for staircase 2, Näidise tn 1:",
    );
    expect(mail.text).toContain("From 9 to 12.\n<b>Sorry</b>");
    expect(mail.text).toContain(`${appUrl}/en/announcements/a1`);
    expect(mail.text).toContain(`${appUrl}/en/profile#notifications`);
    expect(mail.html).toContain("&lt;b&gt;Sorry&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Sorry");
  });

  it("new fault report in the recipient's language", () => {
    const mail = renderNewFaultEmail({
      locale: "et",
      appUrl,
      id: "f1",
      address: "Näidise tn 1",
      title: "Lift seisab",
      description: "Teisel korrusel",
      reporterName: "Mari Tamm",
      apartmentNumber: null,
    });
    expect(mail.subject).toBe("Uus rikketeade: Lift seisab");
    expect(mail.text).toContain(
      "Mari Tamm teatas rikkest: Näidise tn 1, üldruumid:",
    );
    expect(mail.text).toContain(`${appUrl}/et/faults/f1`);
  });

  it("status change, or only a note", () => {
    const changed = renderFaultStatusEmail({
      locale: "ru",
      appUrl,
      id: "f1",
      title: "Течёт кран",
      status: "resolved",
      changed: true,
      note: "Заменили прокладку",
    });
    expect(changed.subject).toBe("Ваша заявка «Течёт кран»: Решена");
    expect(changed.text).toContain("Заменили прокладку");
    const note = renderFaultStatusEmail({
      locale: "en",
      appUrl,
      id: "f1",
      title: "Leak",
      status: "in_progress",
      changed: false,
      note: "Plumber on Friday",
    });
    expect(note.subject).toBe(
      "Your fault report “Leak”: a note from the board",
    );
  });
});
