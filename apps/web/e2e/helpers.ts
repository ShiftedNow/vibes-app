import { expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { PASSWORD, type TestUser } from "../../../supabase/tests/helpers";

export * from "../../../supabase/tests/helpers";

export async function signIn(page: Page, u: { email: string }, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(discover|onboarding)/);
}
/** A second person, in a browser of their own. */
export async function open(browser: Browser, u: TestUser, options: BrowserContextOptions = {}): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  await signIn(page, u);
  return page;
}

/** The link inside the newest email to this address, from the local mail catcher. */
export async function emailLink(to: string, subject: RegExp): Promise<string> {
  const box = "http://127.0.0.1:54324/api/v1";
  let link = "";
  await expect.poll(async () => {
    const { messages } = (await (await fetch(`${box}/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: { ID: string; Subject: string }[] };
    const m = messages.find((x) => subject.test(x.Subject));
    if (!m) return false;
    const { HTML } = (await (await fetch(`${box}/message/${m.ID}`)).json()) as { HTML: string };
    link = (/href="([^"]+token_hash[^"]+)"/.exec(HTML)?.[1] ?? "").replaceAll("&amp;", "&");
    return !!link;
  }, { timeout: 15_000 }).toBe(true);
  return link;
}
