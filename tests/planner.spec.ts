import { test, expect } from "@playwright/test";
for (const width of [390, 1366]) {
  test("Guest round trip at " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 850 });
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await page.goto("/plan");
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Draw");
    const map = page.locator(".leaflet-container");
    for (const x of [85, 240, 300])
      await map.click({ position: { x, y: 128 } });
    await click("Finish drawing");
    await page.getByLabel("Route name").fill("River test");
    await click("Save route");
    await expect(page.getByRole("status")).toContainText("Saved");
    await click("Quick estimate");
    await expect(page.getByText(/Estimated calories/)).toBeVisible();
    await page.reload();
    await click("Saved");
    await click("Open route");
    await expect(page.getByLabel("Route name")).toHaveValue("River test");
    await page.getByText("Log a completed activity").click();
    await click("Log activity");
    await expect(page.getByText(/1 session/)).toBeVisible();
    await click("Profile");
    await page.getByLabel("Display name").fill("Alex");
    await click("Save profile");
    await expect(page.getByText("Saved ×")).toBeVisible();
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBeTruthy();
    expect(errors).toEqual([]);
  });
}
test("No credentials required for guest mode", async ({ request }) => {
  expect((await request.get("/api/journal")).ok()).toBeTruthy();
  expect((await request.get("/api/push/notify")).status()).toBe(401);
  expect(
    (
      await request.post("/api/routes", {
        data: {
          mode: "run",
          method: "distance",
          targetDistanceKm: 2,
          start: { lat: 120, lng: 0 },
        },
      })
    ).status(),
  ).toBe(400);
});
test("GPS recording stores only totals", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 53.534,
    longitude: -113.507,
    accuracy: 3,
  });
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await page.goto("/plan");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Draw");
  const map = page.locator(".leaflet-container");
  for (const x of [90, 250]) await map.click({ position: { x, y: 130 } });
  await click("Finish drawing");
  await click("Start GPS");
  await expect(page.locator('path[fill="#3854e8"]')).toHaveCount(1);
  await expect(page.getByText(/0.00 km · 0:0[1-9]/)).toBeVisible();
  await context.setGeolocation({
    latitude: 53.5341,
    longitude: -113.507,
    accuracy: 3,
  });
  await expect(page.getByText(/0.01 km · 0:/)).toBeVisible();
  await click("Pause");
  await click("Save activity");
  await expect(page.getByRole("status")).toContainText("Saved");
  await click("History");
  await expect(page.getByText(/\/ GPS/)).toBeVisible();
  const log = await page.evaluate(
    () => JSON.parse(localStorage.getItem("pathmapper.journal.v1")!).logs[0],
  );
  expect(log.gps).toBe(true);
  expect(log.km).toBeCloseTo(0.0111, 3);
  expect(log).not.toHaveProperty("points");
});
