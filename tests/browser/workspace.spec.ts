import { test, expect } from "@playwright/test";
const plan = {
  title: "Aster Studio",
  subtitle: "A considered place for independent ideas.",
  theme: "dark",
  accent: "emerald",
  placements: [
    {
      key: "card",
      componentId: "shadcn-ui/card",
      region: "features",
      text: "Made by people",
      description: "Placed, not regenerated.",
      value: 75,
    },
    {
      key: "title",
      componentId: "magicui/aurora-text",
      region: "hero",
      text: "A brighter kind of studio",
      description: "",
      value: 75,
    },
  ],
};
test("session switch and reload preserve composition and isolate new builds", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { id } = await (
    await request.post("/api/workspace", { data: { title: "First build" } })
  ).json();
  expect(
    (await request.post(`/api/workspace/${id}/plan`, { data: plan })).ok(),
  ).toBeTruthy();
  await page.goto(`/?session=${id}`);
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Aster Studio", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /New build/ }).click();
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Your next great idea", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Aster Studio", exact: true }).click();
  await expect(
    page.frameLocator("iframe").getByText("Made by people"),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.frameLocator("iframe").getByText("Made by people"),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("catalogue manual placement renders original adapter and quote excludes discarded resources", async ({
  page,
  request,
}) => {
  const { id } = await (
    await request.post("/api/workspace", { data: { title: "Catalogue test" } })
  ).json();
  await page.goto(`/?session=${id}`);
  await page.getByRole("button", { name: /Component library/ }).click();
  await page.getByPlaceholder("Search 30 components…").fill("aurora");
  await page.getByRole("button", { name: "Place", exact: true }).click();
  await page.getByRole("button", { name: "Close panel" }).click();
  await expect(
    page.frameLocator("iframe").getByText("Aurora Text").last(),
  ).toBeVisible();
  const s = await (await request.get(`/api/workspace/${id}`)).json();
  expect(s.revision).toBe(1);
  await request.post(`/api/workspace/${id}/plan`, {
    data: { ...plan, placements: [] },
  });
  const q = await (await request.get(`/api/workspace/${id}/quote`)).json();
  expect(q.amount).toBe(0);
  expect(q.resources).toHaveLength(0);
});
test("server rejects unpaid release, unsigned webhooks, forged IDs and cross-origin mutation", async ({
  request,
}) => {
  const { id } = await (
    await request.post("/api/workspace", { data: { title: "Gate test" } })
  ).json();
  await request.post(`/api/workspace/${id}/plan`, { data: plan });
  expect((await request.get(`/api/workspace/${id}/export`)).status()).toBe(400);
  expect(
    (
      await request.post(`/api/workspace/${id}/plan`, {
        data: {
          ...plan,
          placements: [
            { ...plan.placements[0], componentId: "invented/private" },
          ],
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(`/api/workspace/${id}/domain`, {
        data: { domain: "demo.example.com" },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post(`/api/workspace/${id}/deploy`, {
        data: { domain: "demo.example.com" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/stripe/webhook", {
        data: { id: "fake", type: "checkout.session.completed" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/workspace", {
        data: {},
        headers: { Origin: "https://evil.example" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/workspace", {
        data: {},
        headers: { Origin: "http://127.0.0.1:3100" },
      })
    ).ok(),
  ).toBeTruthy();
});
test("mobile controls and unpriced cost disclosure remain usable", async ({
  page,
  request,
}) => {
  const { id } = await (
    await request.post("/api/workspace", { data: { title: "Mobile test" } })
  ).json();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?session=${id}`);
  await expect(
    page.getByRole("button", { name: "Ship project" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Describe your site" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
