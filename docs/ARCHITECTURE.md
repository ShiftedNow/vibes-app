# How it is built

```
website (Next.js)  ─┐
                    ├─ packages/shared ── Supabase: accounts, Postgres + PostGIS, live updates, photos
phone app (Expo)   ─┘                        └─ scheduled job ─ push-dispatch function ─ Expo push ─ phones
```

Both apps talk to Supabase directly. The rules live in the database, not in the apps, so a changed or fake app cannot get around them.

## Security

- Every table has Row Level Security, and apps get almost no direct access to tables. They call functions that check who is asking, limits, blocks and age.
- Internal helpers sit in a `private` schema that the API does not serve.
- Limits apply to sparks, messages, plans, reports and other actions. Links are refused in sparks, the first message to someone.
- Sign-in tokens are kept in the phone's secure storage, and in cookies on the website.

## Location

- The app's position is snapped to a grid of about 500 m before it is stored. The exact position is never saved.
- Others see a distance rounded to 0.5 km. The map groups people into areas of about 1 km and never shows a pin for a person.
- Positions are deleted after 30 days without an update, and people can remove theirs at any time.
- A plan's exact meeting point is shown only to people who are going.

## Vibes and matching

- A vibe is for the next hour, tonight, tomorrow, this weekend or a chosen time, in the person's own time zone. A day runs until 3 AM, so "tonight" works at 1 AM.
- The match score is 45% vibe, 20% closeness, 20% shared interests and 15% overlapping time. The weights are in the table `private.match_weights`, so they can be tuned without a release.
- Search starts at 3 km. People choose when to widen it. The feed ends.
- Notifications are rows written by real events, never invented. A push is skipped for a chat that is open.

## Speed with a large crowd

- A live vibe carries its owner's rounded position, so finding who is near reads one index and stops after the closest few hundred. It never reads the whole city.
- Slow work, such as telling people nearby about a new vibe, goes into a queue (`private.jobs`). Three workers empty it every 2 seconds, so the person who pressed the button does not wait.
- Each person listens to one private live channel. The database sends an event only to the people it concerns.
- "Online" is kept in a small table that is not written to the crash log, at most once a minute for each person.
- Clean-up runs in small batches every 5 minutes.

Measurements and limits are in [SCALING.md](SCALING.md).

## Decisions worth knowing

| Decision | Why, and the cost |
| --- | --- |
| Supabase instead of a separate server | One place for accounts, data, live updates and rules. Rules are written in SQL. |
| Dating is switched off | The brief makes it a later option. The category exists in the database but is inactive. |
| MapLibre with OpenFreeMap on the website | No key or bill. It comes without a service guarantee, so use a paid map style if traffic grows. |
| Email confirmation and password reset open the website | One safe flow for both apps. Phone users return to the app to sign in. |
| Verification is a mark set by a moderator | Automatic identity checks need a paid provider. |
| Profile photos have public addresses with random names | Fast to load. Anyone who has a photo's address can open it. |
| The prototype's cursor effect and Ideas tab are not included | Ideas became vibe categories and plans. The cursor effect does nothing on phones. |
