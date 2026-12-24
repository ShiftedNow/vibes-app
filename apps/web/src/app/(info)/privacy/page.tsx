import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy" };
export default function Privacy() {
  return <>
    <h1>Privacy</h1>
    <p className="rounded-2xl bg-[#fff3cd] p-4 text-[15px] text-[#6b4e00]">Draft. This describes how the software works today. A solicitor should review it, and the company name and contact address must be added, before launch.</p>
    <h2>Your location</h2>
    <ul><li>We round your position to a square about 500 metres wide <b>before</b> we save it. We never store where you exactly are.</li><li>Other people only see a rounded distance, such as &ldquo;about 1.5 km away&rdquo;, and you can switch even that off.</li><li>We check location only when you ask us to, never in the background, and delete it after 30 days without an update.</li></ul>
    <h2>What we keep, and why</h2>
    <ul><li><b>Account:</b> your email and a protected version of your password, so you can sign in.</li><li><b>Profile:</b> what you choose to share. Your date of birth is used to check you are 18 or over. Only your age is shown.</li><li><b>Vibes, plans, sparks and messages:</b> so the app works. Old vibes are deleted after 90 days.</li><li><b>Reports and blocks:</b> to keep people safe. Moderators see what was reported, not your other chats.</li></ul>
    <h2>Your choices</h2>
    <ul><li>Leave discovery, hide your online status or hide your distance in Settings, at any time.</li><li>Download a copy of your data in Settings.</li><li>Delete your account in Settings. Your profile, photos, vibes and messages are erased straight away.</li></ul>
    <h2>Who else handles data</h2>
    <p>Supabase stores the database and photos. If you use the mobile app, Expo, Apple and Google deliver push notifications. You can hide names and message text from them in Settings. The map is drawn by the map provider named on it. We do not sell data and there is no advertising.</p>
  </>;
}
