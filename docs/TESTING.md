# Tests

| Command | Tests | Needs |
| --- | --- | --- |
| `npm test` | Shared logic (22) and phone app logic (4) | Nothing |
| `npm run test:db` | Backend against a real local database (47) | `npm run db:start`, and `supabase/functions/.env` copied from its example |
| `npm run test:e2e` | Website in a real browser (11) | `db:start`, `db:env`, `npm run build` |
| `npm run test:e2e:mobile` | Phone app's screens in a phone-sized browser (4) | `db:start`, `db:env` |

The first browser run needs `npx playwright install chromium`. The tests create their own people and remove them afterwards.

After changing an app's settings or code, rebuild before the browser tests. They reuse a server that is already running.

`node scripts/load/run.mjs` measures speed with a very large crowd. See [SCALING.md](SCALING.md).

## What the backend tests prove

They sign in as ordinary people and call the same API the apps use.

- Every table has Row Level Security. A stranger, or someone signed out, cannot read or change other people's data.
- Positions are stored coarsely and never returned to anyone else. A plan's meeting point reaches only people who are going.
- Under 18s are refused, whatever the app sends. Nobody can change their birthday or make themselves a moderator.
- Matching, distance, time windows, sparks, live chat, read receipts and typing work between two accounts.
- Two people joining a full plan at the same moment cannot overbook it.
- Blocking, reporting, suspending, exporting and erasing do what they say.
- Push goes from the database, through the sending function, to a stand-in for Expo's service. Each notification is sent once.

## What the browser tests prove

Joining with email confirmation, password reset, setting a vibe, filters, two people finding each other and chatting live, hosting and joining plans, a report reaching a moderator, data download and account deletion. Website screens are also checked on phone and desktop sizes for sideways scrolling and against automated accessibility rules. Those rules do not replace testing with a screen reader.
