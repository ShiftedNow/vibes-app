import { expect, test } from "@playwright/test";
import { cleanUp, north, ocean, open, person, signIn } from "./helpers";

test.afterAll(cleanUp);

test("two people find each other, spark, and chat live", async ({ page, browser }) => {
  const at = ocean();
  const [ada, ben] = await Promise.all([person("Ada", at, ["coffee", "hiking"]), person("Ben", north(at, 1), ["coffee"])]);
  await ben.api.publishVibe({ title: "Coffee & conversation", category: "food-drink", slot: "tonight", description: "Window seat" });
  await signIn(page, ada);
  const other = await open(browser, ben);

  await test.step("Ada shares a vibe, and Ben hears about it without refreshing", async () => {
    const bell = other.getByRole("link", { name: "Notifications" });
    const before = (await bell.textContent()) ?? "";
    await page.goto("/now");
    await page.getByRole("button", { name: "Coffee & conversation" }).first().click();
    await page.getByRole("button", { name: "Set my vibe" }).click();
    await expect(page.getByRole("article", { name: "Coffee & conversation" })).toBeVisible();
    await expect(bell).not.toHaveText(before);
    await bell.click();
    await expect(other.getByText(/feeling the same vibe/).first()).toBeVisible();
  });

  await test.step("Ada sees Ben with a rough distance only, and sends a spark", async () => {
    await page.goto("/discover");
    const card = page.getByRole("article", { name: "Ben" });
    await expect(card).toContainText("Same vibe");
    await expect(card).toContainText("About 1 km away");
    await page.getByRole("button", { name: "Send Ben a spark" }).click();
    await page.getByLabel("Say something (optional)").fill("Which cafe is it?");
    await page.getByRole("button", { name: "Send spark" }).click();
    await expect(page.getByText("Spark sent to Ben")).toBeVisible();
  });

  await test.step("Ben accepts, and the chat opens with the message in it", async () => {
    await expect(other.getByRole("link", { name: "Sparks", exact: false }).first()).toContainText("1");
    await other.goto("/sparks");
    await expect(other.getByRole("article", { name: "Spark from Ada" })).toContainText("Which cafe is it?");
    await other.getByRole("button", { name: "Accept and chat" }).click();
    await other.waitForURL(/\/chats\//);
    await expect(other.getByRole("log")).toContainText("Which cafe is it?");
  });

  await test.step("messages and typing arrive live, both ways", async () => {
    await page.goto(new URL(other.url()).pathname);
    await expect(page.getByRole("log")).toContainText("Which cafe is it?");
    await expect(page.getByText("Online now")).toBeVisible();
    await other.getByLabel("Message", { exact: true }).pressSequentially("The one", { delay: 60 });
    await expect(page.getByText("Ben is typing")).toBeVisible();
    await other.getByLabel("Message", { exact: true }).fill("The one on the corner. 7?");
    await other.keyboard.press("Enter");
    await expect(page.getByRole("log")).toContainText("The one on the corner. 7?");
    await page.getByLabel("Message", { exact: true }).fill("See you there");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(other.getByRole("log")).toContainText("See you there");
    await expect(page.getByText("Seen")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("log")).toContainText("See you there");
    await expect(page.getByRole("log").getByText("See you there")).toHaveCount(1);
  });

  await test.step("after a block, each is gone for the other", async () => {
    await other.goto(`/people/${ada.id}`);
    await other.getByRole("button", { name: "More" }).click();
    await other.getByRole("menuitem", { name: "Block" }).click();
    await other.getByRole("dialog").or(other.getByRole("alertdialog")).getByRole("button", { name: "Block" }).click();
    await other.waitForURL("**/discover");
    await page.goto(`/people/${ben.id}`);
    await expect(page.getByRole("heading", { name: "This profile is not available" })).toBeVisible();
    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: /Nobody nearby yet|That is everyone/ })).toBeVisible();
    await expect(page.getByText("Ben", { exact: false })).toHaveCount(0);
  });
});

test("sent to someone who already sparked you, it connects you at once", async ({ page }) => {
  const at = ocean();
  const [cy, di] = await Promise.all([person("Cy", at), person("Di", at)]);
  await Promise.all([cy, di].map((p) => p.api.publishVibe({ title: "Game night", category: "play", slot: "tonight" })));
  await signIn(page, cy);
  await page.goto(`/people/${di.id}`);
  await page.getByRole("button", { name: "Send a spark" }).click();
  await di.api.sendSpark(cy.id, "Fancy a game?");
  await page.getByRole("button", { name: "Send spark" }).click();
  await page.waitForURL(/\/chats\//);
  await expect(page.getByRole("log")).toContainText("Fancy a game?");
});

test("filters and the map", async ({ page }) => {
  const at = ocean();
  const [eli, near, far] = await Promise.all([person("Eli", at), person("Nia", north(at, 1)), person("Fay", north(at, 8))]);
  await near.api.publishVibe({ title: "Morning run", category: "wellness", slot: "tomorrow" });
  await far.api.publishVibe({ title: "Open mic", category: "night-out", slot: "tonight" });
  await signIn(page, eli);
  await expect(page.getByRole("article", { name: "Nia" })).toBeVisible();
  await page.getByRole("group", { name: "When" }).getByRole("button", { name: "Tonight" }).click();
  await expect(page.getByRole("heading", { name: "Nobody nearby yet" })).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("group", { name: "How far" }).getByRole("button", { name: "10 km" }).click();
  await page.getByRole("button", { name: /^Show 1 person/ }).click();
  await expect(page.getByRole("article", { name: "Fay" })).toBeVisible();
  await page.getByRole("group", { name: "When" }).getByRole("button", { name: "Any time" }).click();
  await page.getByRole("button", { name: "Map" }).click();
  await expect(page.getByRole("button", { name: "Nia, Morning run" })).toBeVisible();
  await page.getByRole("button", { name: "Fay, Open mic" }).click();
  await page.waitForURL(`**/people/${far.id}`);
});
