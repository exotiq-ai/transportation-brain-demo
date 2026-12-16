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
const answered = (page: Page) => page.locator("[data-testid=brain-message][data-status=done]");

test("the guided demo runs start to finish, and reset restores the seeded state", async ({ page }) => {
  await enter(page);
  await page.getByTestId("demo-start").click();

  // 1. Morning brief
  await expect(page.getByTestId("demo-step")).toHaveText("1");
  await expect(page.getByTestId("brief-card")).toContainText("2 review scenarios");
  await expect(page.getByTestId("brief-card")).toContainText("L-20400");
  await expect(page.getByTestId("brief-card")).toContainText("86.9%");
  // 2. KPI row
  await next(page);
  await expect(page.getByTestId("kpi-row").locator("a")).toHaveCount(5);
  await next(page);
  await expect(page.getByTestId("business-performance")).toBeVisible();
  await next(page);
  await expect(page.getByTestId("unit-detail")).toContainText("4417");
  await expect(page.getByTestId("fleet-map")).toBeVisible();
  await page.getByRole("button", { name: "Restore snapshot" }).click();
  const position = page.getByTestId("map-position");
  await expect(position).toHaveText("near Charleston, WV");
  const clock = page.getByRole("slider", { name: "Minutes relative to dispatch snapshot" });
  await clock.press("End");
  await expect(position).not.toHaveText("near Charleston, WV");
  await expect(page.getByTestId("unit-detail")).toContainText("Projection");
  await page.getByRole("button", { name: "Restore snapshot" }).click();
  await expect(position).toHaveText("near Charleston, WV");
  // Deadhead exception, explained
  await next(page);
  const drawer = page.getByTestId("trace-drawer");
  await expect(drawer).toBeVisible();
  const calls = drawer.getByTestId("trace-call");
  expect(await calls.count()).toBeGreaterThan(3);
  await expect(calls.first().getByTestId("sim-tag")).toBeVisible();
  expect(await drawer.getByTestId("sim-tag").count()).toBeGreaterThan(await calls.count());
  // Operations Director: same number, computed by the same function
  await next(page);
  await expect(page).toHaveURL(/\/directors\/operations/);
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId("ops-deadhead-value")).toHaveText("5.4%");
  await next(page);
  await expect(page.getByTestId("workforce-gap")).toContainText("Columbus");
  await page.getByTestId("balance-plan").click();
  await expect(page.getByTestId("coverage-projection")).toHaveText("105.1%");
  // Ask: underpriced lanes
  await next(page);
  await expect(page).toHaveURL(/\/ask/);
  await expect(answered(page)).toHaveCount(1, { timeout: 30_000 });
  await expect(answered(page)).toContainText("6 lanes");
  await expect(answered(page).locator("tbody tr")).toHaveCount(6);
  await next(page);
  await expect(page.getByTestId("pricing-scenario")).toBeVisible();
  await next(page);
  await expect(page.locator("#manifest-detail")).toContainText("L-20417");
  // Approvals
  await next(page);
  await expect(page).toHaveURL(/\/approvals/);
  await expect(page.getByTestId("approvals-pending").locator("> li")).toHaveCount(4);
  // Same brain, different role
  await next(page);
  await expect(page.getByTestId("role-switcher")).toHaveValue("vp_operations");
  await expect(page.getByTestId("denied-card")).toBeVisible({ timeout: 30_000 });
  await expect(answered(page)).toHaveCount(1);
  await expect(page.getByTestId("nav-audit")).toHaveCount(0);
  // System Map opens on the latest revision
  await next(page);
  await expect(page).toHaveURL(/\/systems/);
  await expect(page.getByTestId("role-switcher")).toHaveValue("ceo");
  await expect(page.getByTestId("node-mcleod")).toBeVisible();
  await expect(page.getByTestId("node-mcleod")).not.toContainText("Upgrade in January");
  await expect(page.getByTestId("node-argus")).toContainText("Requested");
  await expect(page.getByTestId("node-argus")).not.toContainText("Connected");
  // Missing data lives in Settings.
  await next(page);
  await expect(page).toHaveURL(/\/settings/);
  await expect(page.getByTestId("missing-data").locator("> li")).toHaveCount(3);
  await expect(page.getByTestId("demo-step")).toHaveText("14");
  await next(page);
  await expect(page.getByTestId("review-download")).toBeEnabled();
  await expect(page.getByTestId("demo-step")).toHaveText("15");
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
  for (const path of [
    "/",
    "/directors",
    "/directors/operations",
    "/directors/pricing",
    "/directors/finance",
    "/directors/maintenance",
    "/directors/safety",
    "/directors/crossborder",
    "/fleet",
    "/review",
    "/systems",
    "/approvals",
    "/audit",
    "/ask",
    "/settings",
    "/debug",
    "/gate",
  ]) {
    await page.goto(path);
    await expect(page.getByTestId("simulated-banner")).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
  }
  await page.goto("/directors/pricing");
  await expect(page.getByTestId("pricing-scenario")).toBeVisible();

  // Requested systems are never shown as connected. Clicking a node opens its panel.
  await page.goto("/systems");
  await expect(page.getByTestId("node-mcleod")).toContainText("Operations");
  await expect(page.getByTestId("node-mcleod-finance")).toContainText("Admin only");
  await expect(page.getByTestId("node-Grok")).toContainText("Unconfirmed");
  await expect(page.getByTestId("node-borderconnect")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View original diagram" })).toHaveCount(0);
  await page.getByTestId("tab-november").click();
  for (const id of ["argus", "ryder", "cargado", "hotelengine"])
    await expect(page.getByTestId(`node-${id}`)).not.toContainText("Connected");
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
  await expect(page.getByTestId("exceptions").locator("> li")).toHaveCount(2);
  await expect(page.getByTestId("missing-data")).toHaveCount(0);
  await page.getByRole("button", { name: "Overnight report" }).click();
  await expect(page.getByTestId("overnight-list").locator("> li")).toHaveCount(6);
  await page.keyboard.press("Escape");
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
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
  await expect(page.getByTestId("demo-start")).toBeVisible();
});

test("fleet wall opens a delayed load, check-in requires approval and role change hides the CEO view", async ({
  page,
}) => {
  await enter(page);
  await page.getByRole("link", { name: "Open map" }).click();
  await page.getByRole("button", { name: "Wall mode" }).click();
  const wall = page.getByTestId("fleet-wall");
  await wall.getByRole("button", { name: "Pause stories" }).click();
  await wall.getByRole("button", { name: "Next story" }).click();
  await wall.getByRole("button", { name: /Inspect unit/ }).click();
  await expect(wall).toHaveCount(0);
  await page.getByTestId("draft-check").click();
  await page.getByRole("button", { name: "Queue for approval" }).click();
  await page.getByRole("link", { name: /APR-105/ }).click();
  const approval = page.getByTestId("approval-APR-105");
  await approval.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(approval).toContainText("Approved by CEO");
  await page.getByTestId("nav-home").click();
  await page.getByRole("link", { name: "Business", exact: true }).click();
  await expect(page.getByTestId("business-performance")).toBeVisible();
  await page.getByTestId("role-switcher").selectOption("vp_operations");
  await expect(page.getByTestId("business-performance")).toHaveCount(0);
  await expect(page.getByTestId("kpi-row").locator("a")).toHaveCount(4);
});

test("the Laredo label above the playback strip opens its loads and supports switching gateways", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enter(page);
  await expect(page.getByTestId("sales-pace")).toContainText("$100.02M");
  const map = page.getByTestId("fleet-map");
  await map.getByRole("button", { name: "Pause playback" }).click();
  const pin = { x: 391, y: 274 };
  await map.hover({ position: pin });
  await expect(map).toContainText("Nuevo Laredo");
  await map.click({ position: pin });
  const gateway = page.getByRole("combobox", { name: "Border gateway" });
  await expect(gateway).toHaveValue("mx_a");
  await expect(page.getByTestId("unit-4134")).toBeVisible();
  await gateway.selectOption("windsor");
  await expect(page.getByTestId("unit-4134")).toHaveCount(0);
  await expect(page.locator('button[data-testid^="unit-"]')).toHaveCount(7);
  await page.getByRole("link", { name: "Cross-border", exact: true }).click();
  await expect(page.getByText("Carta Porte", { exact: true }).first()).toBeVisible();
});

test("the executive brief resolves a particular request and keeps follow-ups in Settings", async ({ page }) => {
  await enter(page);
  const sheet = page.getByTestId("decision-sheet");
  await expect(page.getByTestId("missing-data")).toHaveCount(0);
  await expect(page.getByTestId("director-strip")).toBeVisible();
  await page.getByTestId("focus-APR-103").getByRole("link").click();
  await expect(sheet).toContainText("L-20400");
  await expect(sheet).toContainText("Load matches");
  await expect(sheet.getByRole("button", { name: "Approve", exact: true })).toBeEnabled();
  await sheet.getByRole("button", { name: "Request changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("link", { name: "CEO Brief", exact: true }).first().click();
  await expect(page.getByTestId("focus-APR-103")).toHaveCount(0);
  await page.getByTestId("focus-APR-102").getByRole("link").click();
  await expect(sheet).toContainText("86.9%");
  await page.keyboard.press("Escape");
  const selected = page.getByTestId("approvals-pending").locator('[role="gridcell"][aria-selected=true]');
  await page.getByTestId("approval-APR-102").locator('[data-col="1"]').click();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(selected).toHaveCount(2);
  await page.keyboard.press("Enter");
  await expect(sheet).toContainText("APR-102");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cards", exact: true }).click();
  await page.getByTestId("review-APR-101").click();
  await expect(sheet).toContainText("APR-101");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Settings", exact: true }).first().click();
  await expect(page.getByTestId("missing-data")).toBeVisible();
});

test("full screen tracking retains the unit and the system canvas can trace a source", async ({ page }) => {
  await enter(page);
  await page.goto("/fleet?unit=4417");
  await expect(page.getByTestId("asset-photo-inspector")).toBeVisible();
  await page.getByRole("button", { name: "Full screen map" }).click();
  await page.getByRole("button", { name: "Follow #4417" }).click();
  await page.getByTestId("asset-photo-map").click();
  await expect(page.getByTestId("asset-viewer")).toContainText("4417");
  await page.getByRole("button", { name: "Close photo" }).click();
  await expect(page.getByTestId("asset-photo-map")).toBeVisible();
  await page.goto("/systems");
  await page.getByTestId("map-fullscreen").click();
  await page.getByTestId("map-focus").selectOption("fuel");
  await expect(page.getByTestId("node-xpertfuel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("map-fullscreen")).toHaveAccessibleName(/Full screen/);
});

test("the December map links the reported sources to a simulated weekly plan", async ({ page }) => {
  await enter(page);
  await page.goto("/systems");
  const panel = page.getByTestId("system-panel");
  await page.getByTestId("node-mcleod-finance").click();
  await expect(panel).toContainText("Admin only");
  await expect(panel.getByTestId("system-test")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByTestId("compare-maps").click();
  await expect(panel).toContainText("11 production entries");
  await expect(panel).toContainText("BorderConnect");
  await panel.getByRole("button", { name: "Trace a capacity decision" }).click();
  await expect(panel).toContainText("315 slots for 312 loads");
  await expect(panel.getByTestId("pilot-result")).toContainText("105.1%");
  await panel.getByTestId("pilot-open").click();
  await expect(page.getByTestId("hold-match")).toContainText("3 of 3 shop units match Samsara");
  await page.getByTestId("balance-plan").click();
  await expect(page.getByTestId("coverage-projection")).toHaveText("105.1%");
  await page.getByTestId("propose-capacity").click();
  await expect(page.getByTestId("workforce-gap")).toContainText("Pending review");
  await page.getByTestId("workforce-gap").getByRole("button", { name: "Evidence" }).click();
  const trace = page.getByTestId("trace-drawer");
  await expect(trace).toContainText("Samsara");
  await expect(trace).toContainText("TMT");
  await expect(trace).toContainText("McLeod");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/systems");
  await expect(page.getByTestId("node-cloudflare")).toBeVisible();
  await page.getByTestId("map-focus").selectOption("tmt-sql");
  await expect(page.getByTestId("node-tmt-sql")).toBeVisible();
  await expect(page.getByTestId("node-cloudflare")).toHaveCount(0);
  await page.getByTestId("map-focus").selectOption("requested");
  await expect(page.getByTestId("node-mcp")).toHaveCount(0);
  await expect(page.getByTestId("node-cargado")).toBeVisible();
});
