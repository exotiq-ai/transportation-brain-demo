import { expect, test, type Page } from "@playwright/test";

async function enter(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/gate/);
  await expect(page.getByTestId("simulated-banner")).toBeVisible();
  await page.fill("#passcode", "wrong");
  await page.click("button[type=submit]");
  await expect(page.getByText("That passcode is not right.")).toBeVisible();
  await page.fill("#passcode", "e2e-passcode");
  await page.click("button[type=submit]");
  await expect(page.getByTestId("kpi-deadhead-value")).toHaveText("5.4%");
}
const next = (page: Page) => page.getByTestId("demo-next").click();
const answered = (page: Page) => page.locator('[data-testid=brain-message][data-status=done]');

test("the guided demo runs start to finish, and reset restores the seeded state", async ({ page }) => {
  await enter(page);
  await page.getByTestId("demo-start").click();

  // 1. Morning brief
  await expect(page.getByTestId("demo-step")).toHaveText("1");
  await expect(page.getByTestId("brief-card")).toContainText("5.4%");
  await expect(page.getByTestId("brief-card")).toContainText("Detroit");
  // 2. KPI row
  await next(page);
  await expect(page.getByTestId("kpi-row").locator("a")).toHaveCount(5);
  // 3. Deadhead exception, explained
  await next(page);
  const drawer = page.getByTestId("trace-drawer");
  await expect(drawer).toBeVisible();
  const calls = drawer.getByTestId("trace-call");
  expect(await calls.count()).toBeGreaterThan(3);
  await expect(calls.first().getByTestId("sim-tag")).toBeVisible();
  expect(await drawer.getByTestId("sim-tag").count()).toBeGreaterThan(await calls.count());
  // 4. Operations Director: same number, computed by the same function
  await next(page);
  await expect(page).toHaveURL(/\/directors\/operations/);
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId("ops-deadhead-value")).toHaveText("5.4%");
  // 5. Ask: underpriced lanes
  await next(page);
  await expect(page).toHaveURL(/\/ask/);
  await expect(answered(page)).toHaveCount(1, { timeout: 30_000 });
  await expect(answered(page)).toContainText("6 lanes");
  await expect(answered(page).locator("tbody tr")).toHaveCount(6);
  // 6. Approvals
  await next(page);
  await expect(page).toHaveURL(/\/approvals/);
  await expect(page.getByTestId("approvals-pending").locator("> li")).toHaveCount(4);
  // 7. Same brain, different role
  await next(page);
  await expect(page.getByTestId("role-switcher")).toHaveValue("vp_operations");
  await expect(page.getByTestId("denied-card")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("nav-audit")).toHaveCount(0);
  // 8. System Map after January
  await next(page);
  await expect(page).toHaveURL(/\/systems/);
  await expect(page.getByTestId("role-switcher")).toHaveValue("ceo");
  await expect(page.getByTestId("node-mcleod")).toBeVisible();
  await expect(page.getByTestId("node-mcleod")).not.toContainText("Upgrade in January");
  await expect(page.getByTestId("node-argus")).toContainText("Requested");
  await expect(page.getByTestId("node-argus")).not.toContainText("Connected");
  // 9. Missing data
  await next(page);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("missing-data").locator("> li")).toHaveCount(3);
  await expect(page.getByTestId("demo-step")).toHaveText("9");
  await next(page); // End demo
  await expect(page.getByTestId("demo-panel")).toHaveCount(0);

  // Approve one, reject one, then reset.
  await page.getByTestId("nav-approvals").click();
  await page.getByTestId("approval-APR-101").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Nothing was sent.").first()).toBeVisible();
  await page.getByTestId("approval-APR-102").getByRole("button", { name: "Reject" }).click();
  await expect(page.getByTestId("approvals-pending").locator("> li")).toHaveCount(2);
  await expect(page.getByTestId("approvals-decided").locator("> li")).toHaveCount(2);
  await page.getByTestId("nav-audit").click();
  await expect(page.getByTestId("audit-rows")).toContainText("Approved: Reassign 2 Thursday loads");
  await expect(page.getByTestId("audit-rows")).toContainText("Rejected: Raise the rate on 2 underpriced lanes");
  await page.getByTestId("demo-reset").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("nav-approvals-count")).toHaveText("4");
  await expect(page.getByTestId("role-switcher")).toHaveValue("ceo");
});

test("honesty, consistency, roles, and the fallback", async ({ page }) => {
  await enter(page);
  // Banner on every route, and no images (so no logos) anywhere.
  for (const path of ["/", "/directors", "/directors/operations", "/directors/pricing", "/directors/finance", "/systems", "/approvals", "/audit", "/ask", "/debug", "/gate"]) {
    await page.goto(path);
    await expect(page.getByTestId("simulated-banner")).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
  }
  await page.goto("/directors/pricing");
  await expect(page.getByTestId("preview-ribbon")).toHaveText("Preview. Built out after Operations.");

  // Requested systems are never shown as connected. Clicking a node opens its panel.
  await page.goto("/systems");
  for (const id of ["argus", "ryder", "cargado", "hotelengine"]) await expect(page.getByTestId(`node-${id}`)).not.toContainText("Connected");
  await expect(page.getByTestId("node-mcleod")).toContainText("Upgrade in January");
  await page.getByTestId("node-borderconnect").click();
  await expect(page.getByTestId("system-panel")).toContainText("Destructive API");
  await page.keyboard.press("Escape");
  await page.getByTestId("tab-after").click();
  await expect(page.getByTestId("node-tmt")).not.toContainText("Upgrade in January");

  // The chat answer carries the same deadhead number as the dashboards.
  await page.goto("/ask");
  await page.getByTestId("ask-input").fill("Why is deadhead up this week?");
  await page.keyboard.press("Enter");
  await expect(answered(page)).toHaveCount(1, { timeout: 30_000 });
  await expect(answered(page)).toContainText("5.4%");
  await expect(answered(page)).toContainText("8.1%");
  await page.getByTestId("show-work").click();
  await expect(page.getByTestId("trace-drawer").getByTestId("trace-call").first()).toBeVisible();
  // Focus stays inside the open drawer.
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("[data-testid=trace-drawer]"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("trace-drawer")).toBeHidden();

  // Unmatched question: fallback, never an invented answer.
  await page.getByTestId("ask-input").fill("What is the weather at the border?");
  await page.keyboard.press("Enter");
  await expect(answered(page)).toHaveCount(2);
  await expect(answered(page).nth(1)).toContainText("I do not have a scripted answer for that in this prototype.");

  // Truck lookup, then payroll as CEO.
  await page.getByTestId("ask-input").fill("Where is truck 4417?");
  await page.keyboard.press("Enter");
  await expect(answered(page)).toHaveCount(3, { timeout: 30_000 });
  await expect(answered(page).nth(2)).toContainText("Carolina Home Products");

  // Role switch changes navigation, lists, and answers.
  await page.getByTestId("nav-home").click();
  await expect(page.getByTestId("exceptions").locator("> li")).toHaveCount(6);
  await page.getByTestId("role-switcher").selectOption("vp_operations");
  await expect(page.getByText("Viewing as VP Operations.")).toBeVisible();
  await expect(page.getByTestId("nav-directors")).toHaveCount(0);
  await expect(page.getByTestId("exceptions").locator("> li")).toHaveCount(2);
  await expect(page.getByTestId("nav-approvals-count")).toHaveText("1");
  await expect(page.getByTestId("kpi-deadhead-value")).toHaveText("5.4%");
  await page.goto("/directors/finance");
  await page.getByTestId("role-switcher").selectOption("vp_operations");
  await expect(page.getByTestId("role-blocked")).toBeVisible();
});

test("usable at 1024 pixels wide", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await enter(page);
  for (const path of ["/", "/directors/operations", "/approvals", "/systems"]) {
    await page.goto(path);
    await expect(page.getByTestId("simulated-banner")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
  await expect(page.getByTestId("demo-start")).toBeVisible();
});
