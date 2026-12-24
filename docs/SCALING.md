# Growing to millions of people

## What was measured

A local database was filled with 1,000,000 made-up people, 400,000 of them in one city and the rest spread over 40 others, about 10 million messages, and live vibes and plans. Then 16 callers used it at once. The database and the test shared one 4-core machine, so a real server should do better.

Typical time for one call, before and after the rework in migration `0006_scale.sql`:

| Action | Before | After | Calls per second after |
| --- | --- | --- | --- |
| Discover, busiest area | 7,510 ms | 128 ms | 108 |
| Discover one kind of vibe, busiest area | 2,505 ms | 107 ms | 129 |
| Browse plans, busiest area | 6,289 ms | 120 ms | 120 |
| Local feed, busiest area | 69,925 ms | 123 ms | 118 |
| Publish a vibe, busiest area | 26,471 ms | 39 ms | 362 |
| Open a profile | 1,592 ms | 25 ms | 567 |
| Open the chat list | not measured | 11 ms | 1,285 |
| Send a message | not measured | 9 ms | 1,510 |

Repeat it on your computer. It only touches a local database:

```bash
npm run db:reset
node scripts/load/run.mjs --fill --people 1000000   # smaller number, quicker
npm run db:reset                                    # removes the made-up people
```

## What was not measured

- Many people connected for live updates at the same moment. That needs a hosted project.
- The website under load. On Vercel it adds servers by itself, and the apps talk to Supabase directly.
- Photo storage and downloads.
- Real push delivery.

Run a test against a hosted copy with your expected crowd before a big launch.

## What to buy, and when

The number that matters is how many people use the app at the same moment, not how many have an account. These steps are estimates from the measurements above. Watch the real numbers and move up when the database stays above about 60% processor use.

| People using it at once | Database size | Also |
| --- | --- | --- |
| Up to 1,000 | Small or Medium | Pro plan, daily backups |
| Up to 10,000 | XL | Ask Supabase for more live connections before you reach the limit |
| 10,000 to 50,000 | 4XL to 8XL | Agreed live limits, point-in-time backups |
| More than that | 16XL, then split by region | Work with Supabase's team, see below |

Sizes are described in [Supabase's compute guide](https://supabase.com/docs/guides/platform/compute-and-disk).

## Limits you will meet first

1. **Live connections.** Every open app uses one. Supabase's Pro and Team plans allow [10,000 connections and 2,500 live messages a second](https://supabase.com/docs/guides/realtime/limits). Support can raise this on a paid plan. Past the limit the apps still work, but without live updates. Badges and discovery refresh every 5 minutes, and a chat shows new messages when it is opened again.
2. **Push.** Expo accepts [600 notifications a second](https://docs.expo.dev/push-notifications/sending-notifications/) for a project. When Expo says to slow down, the sender waits and tries up to three more times. A long peak above that rate loses some pushes, but the notification is always in the app.
3. **Street maps.** OpenFreeMap gives no service guarantee. Use a paid map style before you have a large crowd.
4. **One database.** All writes go to one server. With tens of millions of people, the natural split is one project for each region, because people only meet others nearby. That is a project of its own and is not built.
5. **People.** Moderation grows with the crowd. Plan for staff and tools as well as servers.
