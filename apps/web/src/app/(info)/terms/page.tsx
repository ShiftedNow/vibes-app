import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Terms" };
export default function Terms() {
  return <>
    <h1>Terms</h1>
    <p className="rounded-2xl bg-[#fff3cd] p-4 text-[15px] text-[#6b4e00]">Draft. A solicitor should review these terms before launch.</p>
    <h2>Who can use Vibes</h2><p>You must be 18 or over, use your real date of birth, and have one account that is really you.</p>
    <h2>What you agree to</h2><p>Follow the <Link href="/guidelines" className="font-semibold text-ink underline">community guidelines</Link>. You are responsible for what you post, for the plans you host, and for how you behave when you meet people.</p>
    <h2>What we do</h2><p>We introduce people. We do not check the background of everyone here, and we do not run the plans that people host. We can remove content, pause accounts or close them when the guidelines are broken.</p>
    <h2>Leaving</h2><p>You can delete your account at any time in Settings.</p>
  </>;
}
