import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { admin, anon, cleanUp, emailLink, person, signIn, PASSWORD } from "./helpers";

const email = `e2e-${randomUUID()}@example.test`;
test.afterAll(async () => {
  await cleanUp();
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((x) => x.email === email)) await admin.auth.admin.deleteUser(u.id);
});

test("join, confirm by email, set up a profile, share a vibe, reset the password", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Set your first vibe" }).click();

  await test.step("problems are explained", async () => {
    await page.getByLabel("Email").fill("nope");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter a valid email")).toBeVisible();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
    await expect(page.getByText("Please confirm this to continue")).toBeVisible();
  });
  await test.step("register and confirm", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await page.goto(await emailLink(email, /confirm/i));
    await page.waitForURL("**/onboarding");
  });
  await test.step("under 18s cannot join", async () => {
    await page.getByLabel("First name").fill("Robin");
    await page.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 16}-01-01`);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("You must be 18 or over to use Vibes")).toBeVisible();
  });
  await test.step("profile in three steps", async () => {
    await page.getByLabel("Date of birth").fill("1994-03-09");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: /What are you into, Robin/ })).toBeVisible();
    // A real picture, resized in the browser and stored
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
    await page.getByLabel("Photo file").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
    await expect(page.getByText("Looking good")).toBeVisible();
    await page.getByRole("button", { name: "Coffee" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Or start from a city centre").selectOption("Kathmandu");
    await page.waitForURL("**/now?welcome=1");
    await expect(page.getByText("Welcome, Robin")).toBeVisible();
  });
  await test.step("share vibes for tonight, tomorrow and the weekend", async () => {
    for (const when of ["Tonight", "Tomorrow", "This weekend"]) {
      await page.getByRole("button", { name: "Want to explore" }).first().click();
      await page.getByRole("group", { name: "When" }).getByRole("button", { name: when }).click();
      await page.getByRole("button", { name: "Set my vibe" }).click();
      await expect(page.getByRole("article", { name: "Want to explore" }).filter({ hasText: when })).toBeVisible();
    }
    await page.reload();
    await expect(page.getByRole("article", { name: "Want to explore" })).toHaveCount(3);
    await page.getByRole("button", { name: "End Want to explore" }).first().click();
    await expect(page.getByRole("article", { name: "Want to explore" })).toHaveCount(2);
  });
  await test.step("sign out and choose a new password", async () => {
    await page.goto("/profile");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/login");
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await page.waitForURL("**/forgot-password"); // the sign-in page has an "Email" box too
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send the link" }).click();
    await page.goto(await emailLink(email, /password/i));
    await page.waitForURL("**/auth/reset-password");
    await page.getByLabel("New password").fill("Another-pass-9");
    await page.getByRole("button", { name: "Save password" }).click();
    await page.waitForURL("**/discover");
    expect((await anon().auth.signInWithPassword({ email, password: PASSWORD })).error).toBeTruthy();
    expect((await anon().auth.signInWithPassword({ email, password: "Another-pass-9" })).error).toBeNull();
  });
});

test("a wrong password is refused, and private pages need an account", async ({ page }) => {
  await page.goto("/chats");
  await expect(page).toHaveURL(/\/login\?next=%2Fchats/);
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByLabel("Password").fill("Wrong-pass-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password do not match.")).toBeVisible();
});

test("edit the profile, download data, delete the account", async ({ page }) => {
  const u = await person("Dee", { lat: -45, lng: -25 });
  await signIn(page, u);
  await page.goto("/profile/edit");
  await page.getByLabel("About you").fill("Always up for a long walk");
  await page.getByLabel("Answer 1").fill("a gig, then dumplings");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL("**/profile");
  await expect(page.getByText("Always up for a long walk")).toBeVisible();
  await expect(page.getByText("a gig, then dumplings")).toBeVisible();

  await page.goto("/settings");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  expect((await file).suggestedFilename()).toBe("my-vibes-data.json");
  await page.getByRole("switch", { name: "Show when I am online" }).click();
  await expect.poll(async () => (await u.api.preferences()).show_online).toBe(false);

  await page.getByRole("button", { name: "Delete my account" }).click();
  const go = page.getByRole("button", { name: "Delete everything" });
  await expect(go).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await go.click();
  await page.waitForURL("**/login");
  expect((await admin.auth.admin.getUserById(u.id)).data.user).toBeNull();
});
