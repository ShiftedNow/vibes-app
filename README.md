# Vibes

A social and dating platform built around one question: **What's your vibe now?**
People set a vibe (any mood or desire, in their own words), and meet people nearby who feel the same.

Built with **Next.js** (the website) and **Supabase** (accounts, database, photo storage).

## What's in stage 1

- Sign in with an email link (no passwords)
- Profile: first name, date of birth (18+ only, only age is ever shown), photo, neighbourhood, a line about you
- **What's your vibe now?** Pick one of 43 vibes in 9 families, or type any vibe and create it
- Energy (calm to wild), open to (date, friends, group, anything) and how long the vibe lasts
- People nearby with the same vibe, then people with a similar vibe (same family)
- Privacy: locations are rounded to about 100 m and never shown; people only ever see a distance like "1.2 km"

## Set it up (about 15 minutes, once)

### 1. Create the database
1. Make a free account at [supabase.com](https://supabase.com) and create a new project. Pick the region closest to your users (London for the UK).
2. In the project, open **SQL Editor**, paste everything from `supabase/migrations/0001_foundation.sql`, and press **Run**.
3. Open **Authentication → URL Configuration**:
   - **Site URL**: your live address (for example `https://vibes-app.vercel.app`), or `http://localhost:3000` while testing
   - **Redirect URLs**: add `http://localhost:3000/auth/callback` and `https://YOUR-LIVE-ADDRESS/auth/callback`
4. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.

### 2. Put it online
1. Make a free account at [vercel.com](https://vercel.com) and sign in with GitHub.
2. **Add New → Project**, choose `vibes-app`.
3. Under **Environment Variables**, add the two values from Supabase:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Press **Deploy**. Vercel gives you a live link. Put that link into Supabase's Site URL and Redirect URLs (step 1.3).

### Run it on your own computer (optional)
```bash
cp .env.example .env.local   # then fill in the two values
npm install
npm run dev                   # open http://localhost:3000
```

## Tests

The database rules (18+ only, privacy, nearby matching, custom vibes) are tested on plain Postgres:
```bash
psql -d test -f supabase/tests/supabase_stubs.sql
psql -d test -f supabase/migrations/0001_foundation.sql
psql -d test -f supabase/tests/foundation_test.sql   # ends with "ALL TESTS PASSED"
```

## Coming next

- **Stage 2, Connect:** sparks, real-time chat with icebreakers, reactions
- **Stage 3, Plans:** host and join plans, alerts to people nearby who share the vibe
- **Stage 4, Trust:** verification, report and block, Share my night, moderation
- **Stage 5, Launch:** your own domain, then iPhone and Android apps

The clickable design prototype is in `design/prototype.html`.
