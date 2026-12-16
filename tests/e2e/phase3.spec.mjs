import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ADMIN, fakeEnv } from "./seed.mjs";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const id = (i) => i.toString(16).padStart(24, "0");

test.beforeEach(async ({ page }) => {
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
});

async function asAdmin(context) {
  const payload = Buffer.from(JSON.stringify({ email: ADMIN, exp: Math.floor(Date.now() / 1000) + 30 * 86400 })).toString("base64url");
  const signature = createHmac("sha256", fakeEnv.SESSION_SECRET).update(payload).digest("base64url");
  await context.addCookies([{ name: "ll_session", value: `${payload}.${signature}`, url: "http://localhost:3200", httpOnly: true }]);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("lookbook works without signing in", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/gallery");
  const hearts = page.getByRole("button", { name: "Add to favourites" });
  await hearts.nth(0).click();
  await expect(page.getByRole("button", { name: "Remove from favourites" })).toHaveCount(1);
  await hearts.nth(0).click();
  await page.getByRole("link", { name: "Lookbook (2)" }).click();
  await expect(page.getByRole("heading", { name: "My lookbook" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remove look/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/collection\/[\w-]{16}$/);
  await page.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await expect(page.getByTestId("enquiry-preview")).toContainText("/collection/");
  await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919087992990\?text=/);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /^Remove look/ }).first().click();
  await expect(page.getByRole("button", { name: /^Remove look/ })).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("admin publishes an album and a comparison; calendar uses the saved rules", async ({ page, context, browser, isMobile }) => {
  await asAdmin(context);
  const suffix = isMobile ? "phone" : "desk";
  const post = async (path, data, method = "post") => {
    const res = await page.request[method](`/api/admin/${path}`, { data });
    expect(res.status(), path).toBe(200);
    return (await res.json()).data;
  };
  const category = await post("categories", { name: `Bridal ${suffix}`, published: true });
  const categoryId = category._id ?? category.id;
  await post("images/bulk", { ids: [id(1), id(4)], action: "addCategory", value: categoryId });
  const comparison = await post("transformations", { beforeId: id(2), afterId: id(5), title: `Change ${suffix}`, categories: [categoryId], consent: true, published: true });
  await post("albums", { name: `Story ${suffix}`, imageIds: [id(1), id(4)], categories: [categoryId], transformationId: comparison._id ?? comparison.id, published: true });
  await post("settings/availability", { availability: { enabled: true, capacity: 1 } }, "patch");

  const guest = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await guest.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  await guest.goto(`/gallery/bridal-${suffix}`);
  await guest.getByRole("link", { name: new RegExp(`Story ${suffix}`) }).click();
  await expect(guest.getByRole("heading", { name: `Story ${suffix}` })).toBeVisible();

  const slider = guest.getByRole("slider", { name: `Compare before and after: Change ${suffix}` });
  await slider.focus();
  await guest.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("51");
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await guest.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
  expect(Number(await slider.inputValue())).toBeLessThan(35);
  expect(await overflow(guest)).toBeLessThanOrEqual(0);

  await guest.context().close();

  for (const [path, tab] of [["gallery", "Albums"], ["gallery", "Before & After"], ["enquiries", "Availability"], ["settings", "Beauty Assistant"], ["collections", "Shared by customers"]]) {
    await page.goto(`/admin/${path}`);
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForLoadState("networkidle");
    expect(await overflow(page), tab).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/shots/${test.info().project.name}-${tab}.png` });
  }
  // Assistant wording can be edited beside a preview of the real chat.
  await page.goto("/admin/settings");
  await page.getByRole("tab", { name: "Beauty Assistant" }).click();
  const chat = page.getByRole("dialog", { name: "Beauty assistant" });
  await expect(page.getByRole("heading", { name: "Services in the chat" })).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-assistant-services.png`, fullPage: true });
  // Services can be reordered, removed and brought back.
  await page.getByRole("button", { name: "Move HD Makeup up" }).click();
  await page.getByRole("button", { name: "Remove HD Makeup" }).click();
  await page.getByRole("button", { name: "Restore HD Makeup" }).click();
  await expect(page.getByRole("button", { name: "Move HD Makeup up" })).toBeDisabled();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-assistant-services.png`, fullPage: true });
  await page.getByRole("tab", { name: "Menu", exact: true }).click();
  await page.getByLabel("Starts a makeup booking").fill("Makeup Please");
  if (isMobile) await page.getByRole("tab", { name: "Preview", exact: true }).click();
  await chat.getByRole("button", { name: "Makeup Please" }).click();
  await chat.getByRole("button", { name: "Wedding" }).click();
  await expect(chat.getByText("Are you the bride, bridesmaid or a guest?")).toBeVisible();
  await chat.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-assistant-settings.png` });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Assistant published")).toBeVisible();
  await page.goto("/admin/analytics");
  await page.getByRole("button", { name: /Beauty assistant/ }).or(page.getByRole("tab", { name: /Beauty assistant/ })).first().click();
  await expect(page.getByRole("heading", { name: "Beauty assistant: from chat to booking" })).toBeVisible();
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-analytics.png`, fullPage: true });
  await post("settings/assistant", { assistant: { serviceOrder: [], menu: [{ key: "explore", label: "Explore Services", show: true }, { key: "makeup", label: "Book Makeup", show: true }, { key: "hairstyle", label: "Book Hairstyle", show: true }, { key: "gallery", label: "Explore Gallery", show: true }, { key: "find", label: "Find My Look", show: true }] } }, "patch");
  await post("settings/availability", { availability: { enabled: false } }, "patch");
});
