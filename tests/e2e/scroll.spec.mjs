import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="6" height="8"><rect width="6" height="8" fill="#a4166f"/></svg>' }),
  );
});

const y = (page) => page.evaluate(() => Math.round(window.scrollY));
const scrollDown = async (page, to) => {
  await page.mouse.move(100, 300);
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), to);
  await page.waitForTimeout(400);
};
// A link already on the page, so the navigation stays inside the app.
const go = async (page, href) => {
  await page.evaluate((h) => document.querySelector(`a[href="${h}"]`).click(), href);
  await expect(page).toHaveURL(new RegExp(`${href === "/" ? ":\\d+/" : href}($|\\?)`));
};
const near = async (page, expected) => expect.poll(async () => Math.abs((await y(page)) - expected), { timeout: 10_000 }).toBeLessThan(40);
const atResults = async (page) => {
  await expect.poll(() => page.evaluate(() => {
    const gap = document.getElementById("gallery-results").getBoundingClientRect().top - document.querySelector("header").getBoundingClientRect().height;
    return gap >= -2 && gap < 30;
  }), { timeout: 10_000 }).toBe(true);
};

test("each page comes back where it was left, with loaded photographs; previews keep the place", async ({ page }) => {
  await page.goto("/");
  await scrollDown(page, 700);
  await go(page, "/gallery");
  await near(page, 0);
  const photos = page.locator("[data-photo-id]");
  await expect(photos.first()).toBeVisible();
  // Load a second page (button on desktop, scrolling on phones).
  await photos.last().scrollIntoViewIfNeeded();
  const more = page.getByRole("button", { name: "Load More" });
  if (await more.isVisible()) await more.click();
  await expect.poll(() => photos.count()).toBeGreaterThan(18);
  const count = await photos.count();
  await photos.nth(22).evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: "instant" }));
  await page.waitForTimeout(500);
  const left = await y(page);

  await photos.nth(22).locator("img").last().click();
  const preview = page.getByRole("dialog", { name: "Photo preview" });
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: "Next photo" }).click();
  await preview.getByRole("button", { name: "Close preview" }).click();
  await expect(preview).toBeHidden();
  await near(page, left);

  await go(page, "/contact");
  await near(page, 0);
  await go(page, "/gallery");
  await expect.poll(() => photos.count()).toBeGreaterThanOrEqual(count);
  await near(page, left);

  await go(page, "/");
  await near(page, 700);
  await page.goBack();
  await near(page, left);
  await page.goForward();
  await near(page, 700);

  await go(page, "/gallery");
  await near(page, left);
  await page.reload();
  await near(page, left);
});

test("assistant filters scroll to the results, over any saved position", async ({ page }) => {
  await page.goto("/gallery");
  await expect(page.locator("[data-photo-id]").first()).toBeVisible();
  await scrollDown(page, 1600);
  await go(page, "/contact");

  const launch = () => page.getByRole("button", { name: "How can I help you?" }).click();
  const chat = page.getByRole("dialog", { name: "Beauty assistant" });
  const tap = (name) => chat.getByRole("button", { name, exact: true }).click();
  await launch();
  await tap("Explore Gallery");
  await tap("Makeup Looks");
  await tap("All Makeup Looks");
  await expect(page).toHaveURL(/\/gallery\?category=makeup/);
  await expect(chat).toBeHidden();
  await atResults(page);

  // On the gallery already: a hairstyle filter from further down the page.
  await scrollDown(page, 1500);
  await launch();
  await tap("Change Filter");
  await tap("Main Menu");
  await tap("Explore Gallery");
  await tap("Hairstyles");
  await tap("All Hairstyle Looks");
  await expect(page).toHaveURL(/category=hairstyle/);
  await expect(chat).toBeHidden();
  await atResults(page);

  // A plain return puts the filters and the place back.
  await scrollDown(page, 900);
  const left = await y(page);
  await go(page, "/contact");
  await go(page, "/gallery");
  await expect(page).toHaveURL(/category=hairstyle/);
  await near(page, left);
});
