import { describe, expect, it } from "vitest";
import { describeInvitedAs, renderInvitationEmail } from "./invitation";

describe("invitation e-mail", () => {
  it("says who invites, where, as what, and how long it is valid", () => {
    const mail = renderInvitationEmail({
      locale: "en",
      url: "http://localhost:3000/en/invite/abc?x=1&y=2",
      inviterName: "Mari Tamm",
      address: "Ahtme mnt 35",
      invitedAs: { relation: "resident", apartmentNumber: "12" },
      days: 14,
    });
    expect(mail.subject).toBe("Invitation to the KÜ portal of Ahtme mnt 35");
    expect(mail.text).toContain(
      "Mari Tamm invites you to the KÜ portal of Ahtme mnt 35 as: Resident, Apartment 12.",
    );
    expect(mail.text).toContain("14 days");
    expect(mail.html).toContain("abc?x=1&amp;y=2");
  });

  it("names roles in the inviter's language", () => {
    expect(describeInvitedAs("et", { role: "board_member" })).toBe(
      "Juhatuse liige",
    );
    expect(
      describeInvitedAs("ru", { relation: "owner", apartmentNumber: "7" }),
    ).toBe("Собственник, Квартира 7");
  });
});
