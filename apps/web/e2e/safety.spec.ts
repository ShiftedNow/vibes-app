import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test } from "@playwright/test";
import { admin, cleanUp, connect, ocean, open, person, signIn } from "./helpers";

test.afterAll(cleanUp);

test("a report reaches the moderators, who can act on it", async ({ page, browser }) => {
  const at = ocean();
  const [kim, lee, mod] = await Promise.all([person("Kim", at), person("Lee", at), person("Mod")]);
  await lee.api.publishVibe({ title: "Buy my coins", category: "social", slot: "tonight" });
  await admin.from("profiles").update({ role: "moderator" }).eq("id", mod.id).throwOnError();
  await signIn(page, kim);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "For the Vibes team only" })).toBeVisible();

  await page.goto(`/people/${lee.id}`);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Report" }).click();
  await page.getByRole("button", { name: "Spam or a scam" }).click();
  await page.getByLabel(/Anything that helps/).fill("Asked me for money");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thank you. Our team will look at this.")).toBeVisible();

  const desk = await open(browser, mod);
  await desk.goto("/admin");
  const report = desk.getByRole("article", { name: "Report about Lee" }).filter({ hasText: "Asked me for money" });
  await expect(report).toContainText("Spam or a scam");
  await report.getByRole("button", { name: "Pause for 7 days" }).click();
  await expect(report).toHaveCount(0);

  const paused = await open(browser, lee);
  await expect(paused.getByRole("heading", { name: "Your account is paused" })).toBeVisible();
  await page.goto("/discover");
  await expect(page.getByText("Lee", { exact: false })).toHaveCount(0);
});

const phone = { ...devices["Pixel 7"], defaultBrowserType: undefined };
for (const [name, options] of [["phone", phone], ["desktop", {}]] as const) {
  test(`every screen fits and is accessible on a ${name}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const at = ocean();
    const [me, you] = await Promise.all([person("Mia", at, ["coffee"]), person("Noa", at, ["coffee"])]);
    await you.api.publishVibe({ title: "Coffee & conversation", category: "food-drink", slot: "tonight" });
    await me.api.publishVibe({ title: "A very long vibe title that keeps going and going on", category: "social", slot: "weekend" });
    const start = Date.now() + 20 * 3600_000;
    const plan = await you.api.createPlan({ title: "Slow Sunday brunch", category: "food-drink", starts_at: new Date(start).toISOString(), ends_at: new Date(start + 7200_000).toISOString(), area_label: "Old Town" });
    const chat = await connect(me, you);
    const page = await open(browser, me, options);
    for (const path of ["/discover", "/now", "/plans", "/plans/new", `/plans/${plan.id}`, "/chats", `/chats/${chat}`, "/sparks", "/notifications", "/profile", "/profile/edit", `/people/${you.id}`, "/settings", "/privacy"]) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(700); // entrance animations fade text in
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect.soft(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ""}`).join(" | ")}`), path).toEqual([]);
      });
    }
  });
}
