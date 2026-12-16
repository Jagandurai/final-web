import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ADMIN, fakeEnv } from "./seed.mjs";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) =>
    route.fulfill({ contentType: "image/png", body: PIXEL }),
  );
});

/** Stands in for the Google popup: a signed session cookie plus the UI's login flags. */
async function signIn(page, context, email) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + 30 * 86400 })).toString("base64url");
  const signature = createHmac("sha256", fakeEnv.SESSION_SECRET).update(payload).digest("base64url");
  await context.addCookies([{ name: "ll_session", value: `${payload}.${signature}`, url: "http://localhost:3200", httpOnly: true }]);
  await page.addInitScript((value) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("isLoggedIn", "true");
    localStorage.setItem("userEmail", value);
  }, email);
}

const items = (page) => page.getByRole("img", { name: /look LL-/i });
const preview = (page) => page.getByRole("dialog", { name: "Photo preview" }).locator("img").first();

test("public pages render without script errors", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of ["/", "/service", "/gallery", "/gallery/makeup", "/contact"]) {
    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    await expect(page.locator("footer")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("gallery: filters, paging, preview and keyboard navigation", async ({ page, isMobile }) => {
  const { pagination } = await (await page.request.get("/api/gallery")).json();
  await page.goto("/gallery");
  await expect(items(page)).toHaveCount(30);
  if (isMobile) await page.getByText("Scroll for more").scrollIntoViewIfNeeded();
  else await page.getByRole("button", { name: "Load More" }).click();
  await expect(items(page)).toHaveCount(pagination.total);
  await expect(page.getByText(`${pagination.total} images`, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Makeup", exact: true }).click();
  await expect(items(page)).toHaveCount(12);

  await items(page).first().click();
  await expect(preview(page)).toBeVisible();
  const first = await preview(page).getAttribute("src");
  await page.keyboard.press("ArrowRight");
  await expect(preview(page)).not.toHaveAttribute("src", first);
  await page.keyboard.press("Escape");
  await expect(preview(page)).toBeHidden();
  await expect(page).toHaveURL(/\/gallery\?category=makeup$/);
});

test("shared link opens that look, including one beyond page one", async ({ page }) => {
  await page.goto("/look/e2e35");
  await expect(preview(page)).toHaveAttribute("src", /e2e35/);
});

test("share copies the public look URL", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/gallery?look=e2e0");
  await page.getByRole("dialog", { name: "Photo preview" }).getByRole("button", { name: "Share" }).click();
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("http://localhost:3200/look/e2e0");
});

test("several photographs share as one link that opens without an account", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/gallery");
  await page.getByRole("button", { name: /^Select look/ }).nth(0).click();
  await items(page).nth(1).click(); // once selecting, tapping a photo selects it
  await items(page).nth(2).click();
  await expect(page.getByText("3 selected", { exact: true })).toBeVisible();
  await page.getByRole("toolbar").getByRole("button", { name: "Share" }).click();
  await page.getByRole("button", { name: "Copy link" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/\/collection\/[\w-]{16}$/);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(url);
  await expect(items(guest)).toHaveCount(3);
  await guest.getByRole("button", { name: /^Shortlist look/ }).first().click();
  await expect(guest.getByRole("button", { name: "Send 1 shortlisted look on WhatsApp" })).toBeVisible();
  await expect(guest.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await guest.context().close();
});

test("favourites persist and drive the Liked filter; logout hides it", async ({ page, context, isMobile }) => {
  const email = `fan-${isMobile ? "m" : "d"}@example.com`;
  await signIn(page, context, email);
  await page.goto("/gallery");
  // Wait for the session to be restored before interacting.
  if (!isMobile) await expect(page.getByRole("button", { name: `${email} account` })).toBeVisible();
  else await expect(page.getByText(email).first()).toBeAttached();
  await page.getByRole("button", { name: "Add to favourites" }).first().click();
  await expect(page.getByRole("button", { name: "Remove from favourites" })).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove from favourites" })).toHaveCount(1);

  if (isMobile) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Liked" }).click();
  } else {
    await page.getByRole("main").getByRole("button", { name: "Liked" }).last().click();
  }
  await expect(items(page)).toHaveCount(1);

  if (isMobile) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Logout" }).click();
  } else {
    await page.getByRole("button", { name: `${email} account` }).hover();
    await page.getByRole("navigation").getByRole("button", { name: "Logout" }).click();
  }
  await expect(page.getByText("Logged out successfully").first()).toBeVisible();
  await expect.poll(async () => (await context.cookies()).filter((c) => c.name === "ll_session").length).toBe(0);
});

test("a forged localStorage login grants nothing", async ({ page }) => {
  await page.addInitScript((email) => {
    localStorage.setItem("isLoggedIn", "true");
    localStorage.setItem("userEmail", email);
  }, ADMIN);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await page.request.get("/api/admin/images")).status()).toBe(401);
});

test("admin: a new category with a photograph appears on the website", async ({ page, context, isMobile }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, context, ADMIN);
  const name = isMobile ? "Party Makeup" : "Baby Shower Makeup";
  const slug = name.toLowerCase().replaceAll(" ", "-");

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Gallery images")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  await page.goto("/admin/categories");
  await page.getByRole("link", { name: "New category" }).click();
  const next = page.getByRole("button", { name: "Next" });
  await next.click();
  await expect(page.locator("form").getByRole("alert").filter({ hasText: "Enter a category name" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await next.click();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name);
  for (let i = 0; i < 4; i++) await next.click();
  await page.getByRole("button", { name: "Review & Submit" }).click();
  await expect(page.getByText(`/gallery/${slug} · 0 image(s)`)).toBeVisible();

  await page.goto("/admin/gallery");
  await page.getByRole("button", { name: /^Select LL-/ }).first().click();
  await page.getByLabel("Add category").selectOption({ label: name });
  await expect(page.getByText("Done").first()).toBeVisible();

  await page.goto("/gallery");
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.goto(`/gallery/${slug}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(items(page)).toHaveCount(1);

  for (const path of ["gallery", "collections", "share", "enquiries", "content", "seo", "analytics", "settings"]) {
    await page.goto(`/admin/${path}`);
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Nothing may force the page to scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/shots/${isMobile ? "m" : "d"}-${path}.png` });
  }
  await page.goto(`/gallery/${slug}`);
  await items(page).first().waitFor();
  await page.screenshot({ path: `test-results/shots/${isMobile ? "m" : "d"}-category.png` });
  expect(errors).toEqual([]);
});

test("admin: settings changes reach the website without a rebuild", async ({ page, context, isMobile }) => {
  test.skip(isMobile, "mutates shared data; covered once");
  await signIn(page, context, ADMIN);
  await page.goto("/admin/settings");
  await page.getByLabel("Hours").fill("9:00 AM to 7:00 PM");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. The website is updated.").first()).toBeVisible();
  await expect(async () => {
    await page.goto("/contact");
    await expect(page.getByText("9:00 AM to 7:00 PM")).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test("booking form validates, then submits to the same origin", async ({ page }) => {
  const sent = [];
  await page.route("**/api/email/booking", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true } });
  });
  await page.goto("/");
  if (await page.getByRole("button", { name: "Open menu" }).isVisible()) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "BOOK AN APPOINTMENT" }).click();
  } else {
    await page.getByRole("button", { name: "BOOK NOW" }).first().click();
  }
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Book Now" }).click();
  await expect(dialog.getByText("First Name is required")).toBeVisible();
  await dialog.getByPlaceholder("First Name").fill("Test");
  await dialog.getByPlaceholder("Phone Number").fill("9999999999");
  await dialog.locator('input[type="date"]').fill("2030-01-01");
  await dialog.getByPlaceholder("Service Name").fill("Bridal");
  await dialog.getByRole("button", { name: "Book Now" }).click();
  await expect(page.getByText("Your booking has been submitted successfully!").first()).toBeVisible();
  expect(sent).toHaveLength(1);
});

test("contact form submits once", async ({ page }) => {
  let count = 0;
  await page.route("**/api/email/contact", (route) => {
    count++;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto("/contact");
  await page.getByPlaceholder("Enter your name").fill("Test");
  await page.getByPlaceholder("Enter your phone number").fill("9999999999");
  await page.getByPlaceholder("Enter subject").fill("Hello");
  await page.getByPlaceholder("Write your message here...").fill("Message");
  await page.getByRole("button", { name: "Submit Message" }).click();
  await expect(page.getByText("Form submission was successful!").first()).toBeVisible();
  expect(count).toBe(1);
});

test("SEO: metadata, crawler files, security headers", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Lovely Looks Beauty Salon \| Makeup Artist/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/www\.lovelylooks\.in\/?$/);
  expect((await page.locator('script[type="application/ld+json"]').allTextContents()).join()).toContain('"BeautySalon"');
  // Photographs and their structured data are in the server's HTML, without JavaScript.
  const galleryHtml = await (await request.get("/gallery")).text();
  expect(galleryHtml).toContain('"ImageObject"');
  expect(galleryHtml).toContain('href="/gallery/makeup"');
  const look = await (await request.get("/look/abc")).text();
  expect(look).toContain('<link rel="canonical" href="https://www.lovelylooks.in/look/abc"');
  expect(look).toContain("c_limit,w_1200,q_auto,f_jpg/gallery/abc");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /admin");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("https://www.lovelylooks.in/gallery/makeup");
  expect((await request.get("/nope")).status()).toBe(404);
  expect((await request.get("/")).headers()["x-content-type-options"]).toBe("nosniff");
});

test("an expired session returns the UI to signed out", async ({ page, context, isMobile }) => {
  test.skip(isMobile, "same logic on both");
  await signIn(page, context, "expiring@example.com");
  await page.goto("/gallery");
  await expect(page.getByRole("button", { name: "expiring@example.com account" })).toBeVisible();
  await context.clearCookies();
  await page.getByRole("button", { name: "Add to favourites" }).first().click();
  await expect(page.getByText("Your session has expired. Please sign in again.")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("each notification appears once", async ({ page }) => {
  await page.route("**/api/email/contact", (route) => route.fulfill({ json: { success: true } }));
  await page.goto("/contact");
  await page.getByPlaceholder("Enter your name").fill("Test");
  await page.getByPlaceholder("Enter your phone number").fill("9999999999");
  await page.getByPlaceholder("Enter subject").fill("Hello");
  await page.getByPlaceholder("Write your message here...").fill("Message");
  await page.getByRole("button", { name: "Submit Message" }).click();
  await expect(page.getByText("Form submission was successful!")).toHaveCount(1);
});

test("unapproved policies are marked drafts and not linked from the footer", async ({ page }) => {
  for (const [name, path] of [["Terms and Conditions", "/terms"], ["Privacy Policy", "/privacy"], ["Cancellation Policy", "/cancellation"]]) {
    await page.goto("/");
    await expect(page.getByRole("contentinfo").getByRole("link", { name })).toHaveAttribute("href", "#");
    await page.goto(path);
    await expect(page.getByText("DRAFT for review")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});
