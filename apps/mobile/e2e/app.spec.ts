import { expect, test, type Browser, type Page } from "@playwright/test";
import { account, admin, cleanUp, north, ocean, PASSWORD, person, type TestUser } from "../../../supabase/tests/helpers";

test.afterAll(cleanUp);
const button = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" }).filter({ visible: true });
const field = (p: Page, name: string) => p.getByRole("textbox", { name, exact: true }).filter({ visible: true });
const text = (p: Page, t: string | RegExp) => p.getByText(t).filter({ visible: true }).first();

async function signIn(page: Page, u: { email: string }) {
  await page.goto("/");
  await button(page, "I have an account").click();
  await field(page, "Email").fill(u.email);
  await field(page, "Password").fill(PASSWORD);
  await button(page, "Sign in").click();
}
const open = async (browser: Browser, u: TestUser) => { const p = await (await browser.newContext()).newPage(); await signIn(p, u); await expect(p.getByRole("tab", { name: /Discover/ })).toBeVisible(); return p; };

test("a new person sets up a profile, a place and a vibe", async ({ page }) => {
  await signIn(page, await account());
  await field(page, "First name").fill("Uma");
  await button(page, "Continue").click();
  await expect(text(page, "Choose your date of birth")).toBeVisible();
  await page.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 16}-01-01`);
  await button(page, "Continue").click();
  await expect(text(page, "You must be 18 or over to use Vibes")).toBeVisible();
  await page.getByLabel("Date of birth").fill("1996-05-20");
  await button(page, "Continue").click();
  await button(page, "Coffee").click();
  await button(page, "Start").click();
  await expect(text(page, "Where are you?")).toBeVisible();
  await button(page, "Pick a city instead").click();
  await field(page, "Search").fill("Kath");
  await button(page, "Kathmandu").click();
  await button(page, "Set my vibe").click();
  await button(page, "Want to explore").click();
  await button(page, "This weekend").click();
  await button(page, "Set my vibe").click();
  await expect(text(page, /Your vibe is out there/)).toBeVisible();
  await expect(button(page, "End Want to explore")).toBeVisible();
});

test("two people spark and chat live, then one blocks", async ({ page, browser }) => {
  const at = ocean(), [ann, bob] = await Promise.all([person("Ann", at, ["coffee"]), person("Bob", north(at, 1), ["coffee"])]);
  await Promise.all([ann, bob].map((p) => p.api.publishVibe({ title: "Coffee & conversation", category: "food-drink", slot: "tonight" })));
  await signIn(page, ann);
  const other = await open(browser, bob);
  await button(page, "Send Bob a spark").click();
  await field(page, "Say something (optional)").fill("Window seat?");
  await button(page, "Send spark").click();
  await expect(text(page, "Spark sent to Bob")).toBeVisible();
  await button(other, "Sparks, 1 waiting").click();
  await expect(text(other, "Window seat?")).toBeVisible();
  await button(other, "Accept and chat").click();
  await field(other, "Message").fill("Always");
  await button(other, "Send").click();
  await page.getByRole("tab", { name: /Chats/ }).click();
  await button(page, /^Bob(, \d new)?\. /).click();
  await expect(text(page, "Always")).toBeVisible();
  // The chat needs a moment to connect after it opens, so keep typing until it shows
  await expect(async () => { await field(other, "Message").pressSequentially("Seven", { delay: 50 }); await expect(text(page, "Bob is typing")).toBeVisible({ timeout: 2500 }); }).toPass();
  await button(other, "Send").click();
  await expect(text(page, /^(Seven)+$/)).toBeVisible();
  await field(page, "Message").fill("See you there");
  await button(page, "Send").click();
  await expect(text(other, "See you there")).toBeVisible();
  await expect(text(page, "Seen")).toBeVisible();

  await other.goto(`/people/${ann.id}`);
  await button(other, "More").click();
  await button(other, "Block").click();
  await button(other, "Block Ann").click();
  await expect(text(other, /You will not see each other again/)).toBeVisible();
  await page.goto(`/people/${bob.id}`);
  await expect(text(page, "This profile is not available")).toBeVisible();
});

test("host a plan, approve a guest, share the meeting point", async ({ page, browser }) => {
  const at = ocean(), [hal, gia] = await Promise.all([person("Hal", at), person("Gia", at)]);
  await signIn(page, hal);
  await page.getByRole("tab", { name: /Plans/ }).click();
  await button(page, "Host a plan").click();
  await button(page, "Post my plan").click();
  await expect(text(page, "Give your plan a name")).toBeVisible();
  await field(page, "What is the plan?").fill("Harbour swim");
  await button(page, "Tomorrow").click();
  await field(page, "Area").fill("Old Harbour");
  await field(page, "Exact meeting point").fill("Red boathouse");
  await button(page, "Post my plan").click();
  await expect(text(page, "Hosted by you")).toBeVisible();

  const guest = await open(browser, gia);
  await guest.getByRole("tab", { name: /Plans/ }).click();
  await button(guest, /^Harbour swim/).click();
  await expect(guest.getByText("Red boathouse")).toHaveCount(0);
  await button(guest, "Ask to join").click();
  await button(guest, "Send request").click();
  await expect(text(guest, /You asked to join/)).toBeVisible();
  await button(page, "Approve Gia").click();
  await expect(text(guest, "Red boathouse")).toBeVisible({ timeout: 15_000 });
});

test("edit the profile and delete the account", async ({ page }) => {
  const u = await person("Eve", ocean());
  await signIn(page, u);
  await page.getByRole("tab", { name: /Profile/ }).click();
  await button(page, "Edit profile").click();
  await field(page, "About you").fill("Slow mornings");
  await button(page, "Save").click();
  await expect(text(page, "Slow mornings")).toBeVisible();
  await button(page, "Settings, privacy and safety").click();
  await button(page, "Delete my account").click();
  await field(page, "Type DELETE to confirm").fill("DELETE");
  await button(page, "Delete everything").click();
  await expect(button(page, "I have an account")).toBeVisible();
  expect((await admin.auth.admin.getUserById(u.id)).data.user).toBeNull();
});
