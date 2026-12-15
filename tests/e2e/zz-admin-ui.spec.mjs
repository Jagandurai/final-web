import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ADMIN, fakeEnv } from "./seed.mjs";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const PAGES = ["", "gallery", "categories", "collections", "share", "enquiries", "content", "seo", "analytics", "settings", "gallery/upload", `gallery/${"0".repeat(24)}`, "gallery/albums/new", "gallery/comparisons/new", "categories/new", "collections/new"];

test("every admin screen fits small phones through to desktops", async ({ page, context, isMobile }) => {
  test.setTimeout(240_000);
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.goto("/admin/login");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await page.screenshot({ path: `test-results/ui/${isMobile ? "m" : "d"}-login.png` });

  const payload = Buffer.from(JSON.stringify({ email: ADMIN, exp: Math.floor(Date.now() / 1000) + 30 * 86400 })).toString("base64url");
  const signature = createHmac("sha256", fakeEnv.SESSION_SECRET).update(payload).digest("base64url");
  await context.addCookies([{ name: "ll_session", value: `${payload}.${signature}`, url: "http://localhost:3200", httpOnly: true }]);

  // Some content, so list screens are checked with rows in them.
  await page.request.post("/api/admin/collections", { data: { name: "Bridal shortlist for the reception", customerRef: "Customer 42", imageIds: ["0".repeat(24), "1".padStart(24, "0")] } });
  await page.request.post("/api/email/booking", { data: { firstName: "Priyadharshini", phoneNumber: "9999999999", date: "2030-05-05", serviceName: "Bridal makeup and hairstyle", message: "Morning slot please" } });

  const widths = isMobile ? [320, 390] : [768, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of PAGES) {
      await page.goto(`/admin/${path}`);
      await expect(page.locator("main h1")).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/ui/${width}-${path.replaceAll("/", "-") || "dashboard"}.png` });
    }
  }
  if (isMobile) {
    await page.goto("/admin");
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.screenshot({ path: "test-results/ui/m-drawer.png" });
  }
});

test("multi-step forms create and edit records", async ({ page, context, isMobile }) => {
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  const payload = Buffer.from(JSON.stringify({ email: ADMIN, exp: Math.floor(Date.now() / 1000) + 30 * 86400 })).toString("base64url");
  const signature = createHmac("sha256", fakeEnv.SESSION_SECRET).update(payload).digest("base64url");
  await context.addCookies([{ name: "ll_session", value: payload + "." + signature, url: "http://localhost:3200", httpOnly: true }]);
  const name = "Wizard " + (isMobile ? "phone" : "desk");
  const next = page.getByRole("button", { name: "Next" });
  const submit = page.getByRole("button", { name: "Review & Submit" });
  const photos = page.locator("main form").getByRole("button", { name: /^LL-/ });
  const shot = (step) => page.screenshot({ path: "test-results/ui/form-" + step + "-" + (isMobile ? "m" : "d") + ".png" });

  // Collection: validation, data kept between steps, review, create, then edit.
  await page.goto("/admin/collections/new");
  await next.click();
  await expect(page.locator("form").getByRole("alert").filter({ hasText: "Enter a collection name" })).toBeVisible();
  await page.getByLabel("Collection name").fill(name);
  await next.click();
  await next.click();
  await expect(page.locator("form").getByRole("alert").filter({ hasText: "Choose at least one photograph" })).toBeVisible();
  await page.getByRole("img", { name: /^LL-/ }).first().click();
  await expect(page.locator("form").getByRole("alert").filter({ hasText: "Choose at least one" })).toBeHidden();
  await expect(next.last()).toBeInViewport();
  await shot("photos");
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByLabel("Collection name")).toHaveValue(name);
  await next.click();
  await next.click();
  await page.getByRole("switch", { name: "Link is active" }).locator("..").click();
  await next.click();
  await expect(page.getByText("1 selected")).toBeVisible();
  await shot("review");
  await submit.click();
  await expect(page).toHaveURL(/\/admin\/collections$/);
  await expect(page.getByText(name)).toBeVisible();
  await page.locator("main").getByRole("link", { name: "Edit" }).first().click();
  await expect(page.getByLabel("Collection name")).toHaveValue(name);

  // Album
  await page.goto("/admin/gallery/albums/new");
  await page.getByLabel("Album name").fill(name);
  await next.click();
  await next.click();
  await photos.first().or(page.getByRole("img", { name: /^LL-/ }).first()).first().click();
  await next.click();
  await next.click();
  await submit.click();
  await expect(page.getByRole("tab", { name: "Albums" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(name).first()).toBeVisible();

  // Image edit
  await page.goto("/admin/gallery/" + "0".repeat(22) + "0a");
  await next.click();
  await page.getByLabel("Description (optional)").fill(name);
  await next.click();
  await next.click();
  await shot("toggles");
  await next.click();
  await submit.click();
  await expect(page).toHaveURL(/\/admin\/gallery$/);
});
