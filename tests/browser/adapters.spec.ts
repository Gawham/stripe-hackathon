import { test, expect } from "@playwright/test";

test("all 21 integrated adapters render without browser exceptions", async ({
  page,
  request,
}) => {
  const boot = await (await request.get("/api/workspace")).json();
  const items = boot.catalog.filter((c: { supported: boolean }) => c.supported);
  const { id } = await (
    await request.post("/api/workspace", {
      data: { title: "Adapter coverage" },
    })
  ).json();
  const response = await request.post(`/api/workspace/${id}/plan`, {
    data: {
      title: "Adapter coverage",
      subtitle: "Original catalogue components, deterministic wrappers.",
      theme: "dark",
      accent: "violet",
      placements: items.map((c: { id: string; name: string }, i: number) => ({
        key: `adapter_${i}`,
        componentId: c.id,
        region: "features",
        text: c.name,
        description: "Original pinned component",
        value: 65,
      })),
    },
  });
  expect(response.ok()).toBeTruthy();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/?session=${id}`);
  await expect(
    page.frameLocator("iframe").locator("[data-component]"),
  ).toHaveCount(21);
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
