// Accessibility check with axe-core: residents of all ages use the portal on
// phones, so every page test should call this. WCAG 2.1 A/AA rules.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export async function expectNoA11yViolations(page: Page): Promise<void> {
  // Metadata is streamed: right after a server action's refresh() the
  // <title> can arrive a moment after the content (seen under load)
  await expect(page).toHaveTitle(/\S/);
  // Half-faded elements (a dialog opening) would fail color contrast: wait
  // for running animations, except endless ones (skeletons, spinners)
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  // Readable failure: rule id, help text and the offending elements
  const summary = violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(" ")),
    // Element markup and details (e.g. colors and contrast ratio)
    nodes: v.nodes.map((n) => ({
      html: n.html.slice(0, 160),
      data: n.any.map((check) => check.data).filter(Boolean),
    })),
  }));
  expect(summary).toEqual([]);
}
