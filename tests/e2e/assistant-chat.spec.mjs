import { expect, test } from "@playwright/test";

const open = async (page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How can I help you?" }).click();
  await expect(page.getByRole("dialog", { name: "Beauty assistant" })).toBeVisible();
};
const say = async (page, text) => {
  // On phones the typing box opens on demand.
  const box = page.getByLabel("Tell us what you're looking for");
  if (!(await box.isVisible())) await page.getByRole("button", { name: /Tell us what you/ }).click();
  await box.fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};

test("a typed request filters the gallery, then the assistant minimises and remembers", async ({ page, isMobile }) => {
  await open(page);
  await say(page, "show me hairstyle");
  await expect(page).toHaveURL(/\/gallery\?category=hairstyle/);
  // Minimised only after the gallery reported its results.
  await expect(page.getByRole("dialog", { name: "Beauty assistant" })).toBeHidden();
  await expect(page.locator(".Toastify").getByText(/\d+ looks? found/)).toBeVisible();
  // The gallery's own filter chip shows the same filter: one source of truth.
  await expect(page.locator("#gallery").getByRole("button", { name: "Remove Hairstyle" })).toBeVisible();

  // Reopening keeps the conversation and the filters.
  await page.getByRole("button", { name: "How can I help you?" }).click();
  const dialog = page.getByRole("dialog", { name: "Beauty assistant" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Active filters" }).getByRole("button", { name: "Remove Hairstyle" })).toBeVisible();
  if (!isMobile) await expect(dialog.getByText("show me hairstyle")).toBeVisible();

  // Clearing from the same conversation, on the same page.
  await say(page, "show all photographs");
  await expect(page).not.toHaveURL(/category=/);
  await expect(dialog).toBeHidden();
});

test("an unavailable request keeps the assistant open", async ({ page }) => {
  await open(page);
  await say(page, "what is the weather today");
  const dialog = page.getByRole("dialog", { name: "Beauty assistant" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("resizing does not restart the conversation", async ({ page, isMobile }) => {
  test.skip(isMobile, "viewport resize is checked on desktop");
  await open(page);
  await say(page, "show me hairstyle");
  await expect(page).toHaveURL(/hairstyle/);
  await page.getByRole("button", { name: "How can I help you?" }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole("list", { name: "Active filters" }).getByRole("button", { name: "Remove Hairstyle" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("dialog").getByText("show me hairstyle")).toBeVisible();
});
