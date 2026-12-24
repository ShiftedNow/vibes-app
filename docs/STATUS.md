# Features and known limits

"Tested" names the automated tests that cover it: backend (B), website (W), phone app preview (M). See [TESTING.md](TESTING.md).

| Feature | Website | Phone | Tested |
| --- | --- | --- | --- |
| Join with email, confirm, sign in, reset password | Yes | Yes, email links open the website | W, M (joining and sign-in) |
| Profile setup, editing, interests, prompts | Yes | Yes | W, M |
| Profile photo | Yes | Yes | B (access rules). Picker on a phone not tested |
| Vibes for next hour, tonight, tomorrow, weekend, custom | Yes | Yes | B, W, M |
| Nearby people, filters, match reasons | Yes | Yes | B, W |
| Map of areas | Yes | Yes | W with a blank background. Street maps and phone maps not tested |
| Sparks and connections | Yes | Yes | B, W, M |
| Live chat, typing, read receipts, group chat | Yes | Yes | B, W, M |
| Plans: host, approve, join, invite, cancel | Yes | Yes | B, W, M |
| Local feed | Yes | Yes | B |
| Notifications inside the app | Yes | Yes | B |
| Push notifications | No | Yes | B, up to a stand-in for Expo. Real delivery not tested |
| Block and report | Yes | Yes | B, W, M (block) |
| Moderation | Yes | Opens the website | B, W |
| Download data, delete account | Yes | Yes | B, W, M (delete) |
| Google sign-in | Optional | No | Not tested, needs your Google keys |

The phone app bundles for iPhone and Android, and its native projects generate without errors. It has **not** been compiled or run on a device.

## Known limits

- Nothing is deployed yet. It needs your own Supabase, Vercel, Expo, Apple and Google accounts.
- The privacy policy, terms and guidelines are drafts and need legal review.
- Age is a typed date of birth, not an identity check.
- Photos are not scanned automatically. People report them and moderators act.
- The website has no push when it is closed.
- If Expo's service is down, that push is not retried. The notification is still in the app.
- Chat is text only.
- Plans made on a phone use the host's rough area for distance. The website lets the host place it on a map.
- English only.
- Load tested with a million made-up people in a local database, not with a million people connected at once. See [SCALING.md](SCALING.md).
