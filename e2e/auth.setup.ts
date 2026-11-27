// Runs before all e2e projects: signs in once per role through the real
// e-mail link (Mailpit) and saves the session for the tests to reuse.
// Needs the seed (npm run db:seed; CI seeds before e2e).
import { test as setup } from "@playwright/test";
import { ROLES, signIn, storageStateFor, type Role } from "./helpers/auth";

for (const role of Object.keys(ROLES) as Role[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await signIn(page, ROLES[role]);
    await page.context().storageState({ path: storageStateFor(role) });
  });
}
