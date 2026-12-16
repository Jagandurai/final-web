import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/res\.cloudinary\.com|img\.icons8\.com/, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="6" height="8"><rect width="6" height="8" fill="#a4166f"/></svg>' }),
  );
});

const open = async (page) => {
  await page.getByRole("button", { name: "How can I help you?" }).click();
  return page.getByRole("dialog", { name: "Beauty assistant" });
};
// Let the entrance animation and smooth scroll finish first.
const shot = async (page, path) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path, animations: "disabled" });
};
const tap = (chat, name) => chat.getByRole("button", { name, exact: true }).click();
const say = async (chat, text, label = "Message") => {
  await chat.getByLabel(label).fill(text);
  await chat.getByRole("button", { name: "Send" }).click();
};

test("five choices, gallery filtering, minimise and resume", async ({ page }) => {
  await page.goto("/");
  const chat = await open(page);
  await expect(chat.getByRole("group", { name: "Choices" }).getByRole("button")).toHaveText(["Explore Services", "Book Makeup", "Book Hairstyle", "Explore Gallery", "Find My Look"]);
  await tap(chat, "Explore Gallery");
  await tap(chat, "Makeup Looks");
  await tap(chat, "All Makeup Looks");
  await expect(page).toHaveURL(/\/gallery\?category=makeup/);
  await expect(chat).toBeHidden();
  await open(page);
  await expect(chat.getByText("What would you like to do next?")).toBeVisible();
  await expect(chat.getByRole("button", { name: "Change Filter" })).toBeVisible();
});

test("books makeup and hairstyle as one request, mobile number last", async ({ page }, info) => {
  await page.goto("/");
  const chat = await open(page);
  await tap(chat, "Book Makeup");
  await tap(chat, "Wedding");
  await expect(chat.getByText("Are you the bride, bridesmaid or a guest?")).toBeVisible();
  await tap(chat, "Bride");
  await tap(chat, "HD Makeup");
  await tap(chat, "Add Hairstyle");
  await tap(chat, "Hair Styling");
  await shot(page, `test-results/shots/assistant-${info.project.name}-both.png`);
  await tap(chat, "Book Both Services");
  // Back keeps what was answered.
  await tap(chat, "Back");
  await expect(chat.getByRole("button", { name: "Book Both Services" })).toBeVisible();
  await tap(chat, "Book Both Services");
  const day = new Date(Date.now() + (info.project.name === "mobile" ? 9 : 8) * 86_400_000).toISOString().slice(0, 10);
  await chat.getByLabel("Preferred date").fill(day);
  await shot(page, `test-results/shots/assistant-${info.project.name}-time.png`);
  await chat.getByRole("group", { name: "Time slots" }).getByRole("button").first().click();
  await say(chat, "Priya", "Your name");
  await expect(chat.getByText(/Thank you, Priya! What's your mobile number/)).toBeVisible();
  await shot(page, `test-results/shots/assistant-${info.project.name}-phone.png`);
  await say(chat, info.project.name === "mobile" ? "9876500002" : "9876500001", "10-digit mobile number");
  await expect(chat.getByText("Request submitted")).toBeVisible();
  await expect(chat.getByText("HD Makeup + Hair Styling")).toBeVisible();
  await shot(page, `test-results/shots/assistant-${info.project.name}-done.png`);
  await tap(chat, "Main Menu");
  await expect(chat.getByRole("button", { name: "Find My Look" })).toBeVisible();
});

test("typed requests and Find My Look work without the AI service", async ({ page }) => {
  await page.goto("/");
  const chat = await open(page);
  await say(chat, "I need HD makeup for my wedding");
  await expect(chat.getByText(/add a hairstyle/)).toBeVisible();
  await tap(chat, "Main Menu");
  await tap(chat, "Find My Look");
  await tap(chat, "Find My Complete Look");
  await tap(chat, "Wedding");
  await tap(chat, "Bride");
  await tap(chat, "Soft Glam");
  await tap(chat, "Long");
  await expect(chat.getByText(/I'd recommend Bridal Makeup Look with Hair Styling/)).toBeVisible();
  await tap(chat, "Suggest Another Look");
  await expect(chat.getByText(/I'd recommend/).last()).toBeVisible();
  await tap(chat, "Main Menu");
  await say(chat, "I want mehendi design");
  await expect(chat.getByRole("button", { name: "Send my request" })).toBeVisible();
});
