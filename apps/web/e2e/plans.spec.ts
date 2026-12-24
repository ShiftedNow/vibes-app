import { expect, test } from "@playwright/test";
import { cleanUp, north, ocean, open, person, signIn } from "./helpers";

test.afterAll(cleanUp);

test("host a plan, approve a guest, chat as a group, cancel", async ({ page, browser }) => {
  const at = ocean();
  const [hana, gus] = await Promise.all([person("Hana", at), person("Gus", north(at, 1))]);
  await signIn(page, hana);
  const guest = await open(browser, gus);
  let path = "";

  await test.step("post it", async () => {
    await page.goto("/plans/new");
    await page.getByRole("button", { name: "Post my plan" }).click();
    await expect(page.getByText("Give your plan a name")).toBeVisible();
    await page.getByLabel("What is the plan?").fill("Canal walk");
    await page.getByRole("button", { name: "Adventure" }).click();
    await page.getByRole("button", { name: "Tomorrow" }).click();
    await page.getByLabel("Area").fill("Little Venice");
    await page.getByLabel("Exact meeting point").fill("Blue bridge, north side");
    await page.getByRole("button", { name: "Post my plan" }).click();
    await page.waitForURL(/\/plans\/[0-9a-f-]{36}$/);
    path = new URL(page.url()).pathname;
    await expect(page.getByText("Blue bridge, north side")).toBeVisible();
  });
  await test.step("a guest finds it, but not the meeting point", async () => {
    await guest.goto("/plans");
    await guest.getByRole("group", { name: "When" }).getByRole("button", { name: "Tomorrow" }).click();
    await guest.getByRole("link", { name: /Canal walk/ }).click();
    await expect(guest.getByText("You see the exact meeting point once you are in.")).toBeVisible();
    await expect(guest.getByText("Blue bridge")).toHaveCount(0);
    await guest.getByRole("button", { name: "Ask to join" }).click();
    await guest.getByLabel("Add a note (optional)").fill("I know a good pub at the end");
    await guest.getByRole("button", { name: "Send request" }).click();
    await expect(guest.getByText(/You asked to join/)).toBeVisible();
  });
  await test.step("the host approves", async () => {
    await expect(page.getByText("I know a good pub at the end")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Approve Gus" }).click();
    await expect(page.getByText("2 of 6 going")).toBeVisible();
    await expect(guest.getByText("Blue bridge, north side")).toBeVisible({ timeout: 15_000 });
  });
  await test.step("group chat", async () => {
    await guest.getByRole("link", { name: "Group chat" }).click();
    await guest.waitForURL(/\/chats\//);
    await guest.getByLabel("Message", { exact: true }).fill("Bringing snacks");
    await guest.keyboard.press("Enter");
    await page.getByRole("link", { name: "Group chat" }).click();
    await expect(page.getByRole("log")).toContainText("Bringing snacks");
  });
  await test.step("cancel, and the guest is told", async () => {
    await page.goto(path);
    await page.getByRole("button", { name: "Cancel plan" }).click();
    await page.getByLabel("Reason (optional)").fill("Storm warning");
    await page.getByRole("button", { name: "Cancel the plan" }).click();
    await expect(page.getByText("This plan was cancelled: Storm warning")).toBeVisible();
    await guest.goto("/notifications");
    await expect(guest.getByText(/Canal walk/).first()).toBeVisible();
    await expect(guest.getByText(/cancelled/i).first()).toBeVisible();
  });
});

test("join an open plan at once, then leave it", async ({ page }) => {
  const at = ocean();
  const [host, guest] = await Promise.all([person("Ivy", at), person("Jo", at)]);
  const start = Date.now() + 20 * 3600_000;
  const plan = await host.api.createPlan({ title: "Board games", category: "play", starts_at: new Date(start).toISOString(), ends_at: new Date(start + 7200_000).toISOString(), area_label: "Old Town", meeting_point: "Table 4", approval_required: false });
  await signIn(page, guest);
  await page.goto(`/plans/${plan.id}`);
  await page.getByRole("button", { name: "I'm interested" }).click();
  await expect(page.getByRole("button", { name: "Interested", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByText("Table 4")).toBeVisible();
  await page.getByRole("button", { name: "Leave plan" }).click();
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await page.waitForURL("**/plans");
  expect((await host.api.plan(plan.id)).going).toBe(1);
});
