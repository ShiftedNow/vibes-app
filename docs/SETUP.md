# Put Vibes online

You need accounts at [Supabase](https://supabase.com) (backend), [Vercel](https://vercel.com) (website) and an email sending service. The phone app is covered in [MOBILE.md](MOBILE.md).

## 1. Backend

1. Create a Supabase project in the region closest to your users.
2. From this folder, connect to it and create the database:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF
   npx supabase db push
   ```
   **If you already ran the first version's SQL by hand**, run `npx supabase migration repair --status applied 0001` before `db push`. The upgrade keeps accounts and profiles. It removes the old "current vibes", which only ever lasted up to 72 hours.
3. In **Authentication, URL Configuration**, set **Site URL** to your live address and add `https://YOUR-ADDRESS/**` and `vibes://**` to **Redirect URLs**.
4. In **Authentication, Email**, keep "Confirm email" on and set the minimum password length to 8. Paste `supabase/templates/confirmation.html` into the "Confirm signup" template and `supabase/templates/recovery.html` into "Reset password". The links in Supabase's own templates do not work with this app.

Do not run `supabase config push`. `supabase/config.jsonc` holds local settings, such as a localhost address and loose rate limits.

## 2. Email

Supabase's built-in email only reaches members of your own Supabase team, and only [2 messages an hour](https://supabase.com/docs/guides/auth/auth-smtp). Real people cannot join until you connect a sending service such as Resend, Postmark or Amazon SES: **Authentication, Email, SMTP Settings**.

## 3. Website

1. In Vercel, import the repository and set **Root Directory** to `apps/web`. Leave access to files outside that folder on, because the site uses `packages/shared`.
2. Add these environment variables:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon (public) key |
| `NEXT_PUBLIC_SITE_URL` | Your live address |
| `NEXT_PUBLIC_GOOGLE_SIGN_IN` | Optional, `true` after step 5 |
| `NEXT_PUBLIC_MAP_STYLE_URL` | Optional, another MapLibre map style. Empty uses [OpenFreeMap](https://openfreemap.org) |

3. Deploy. Then check that Supabase's Site URL matches the address.

All of these are public by design. The service role key is never needed by the website or the phone app. Keep it out of both.

## 4. Push notifications

Notifications inside the app work without this step. To also reach locked phones:

1. Pick a long random secret and deploy the sender:
   ```bash
   npx supabase secrets set PUSH_DISPATCH_SECRET=YOUR-LONG-RANDOM-SECRET
   npx supabase functions deploy push-dispatch --no-verify-jwt
   ```
   The function checks the secret itself, so nobody else can call it. Do not set `EXPO_PUSH_URL` in production.
2. Tell the database where it is. In the **SQL Editor**:
   ```sql
   select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co/functions/v1/push-dispatch', 'vibes_push_url');
   select vault.create_secret('YOUR-LONG-RANDOM-SECRET', 'vibes_push_secret');
   ```
3. Set up the phone side in [MOBILE.md](MOBILE.md).

A scheduled job looks for unsent notifications every 10 seconds.

## 5. Google sign-in (optional, website only)

1. In Google Cloud, create an OAuth client of type "Web application" with the redirect address `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
2. In Supabase, **Authentication, Providers, Google**, switch it on and paste the client id and secret.
3. Set `NEXT_PUBLIC_GOOGLE_SIGN_IN=true` in Vercel and deploy again.

For local use, put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `supabase/.env` and set `external.google.enabled` to `true` in `supabase/config.jsonc`.

## 6. Your first moderator

Create your account on the site, then in the **SQL Editor**:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR-EMAIL');
```

A Moderation page then appears for you, with reports, plans and people. Use `moderator` for others.

## Before you let the public in

- [ ] A solicitor has reviewed the privacy policy, terms and guidelines. They are drafts, say so on the page, and need your company name and contact address.
- [ ] You have a data protection impact assessment and have checked whether you must register with the ICO. Location and meeting strangers make this a higher-risk service.
- [ ] You have checked your duties under the UK Online Safety Act for services where people message each other.
- [ ] You have decided whether a typed date of birth is enough age checking.
- [ ] Someone reads reports every day.
- [ ] Email sending works to an address outside your team.
- [ ] Backups are on in Supabase.
- [ ] You have read [SCALING.md](SCALING.md) and picked a database size for the crowd you expect.
- [ ] No demo people: `npm run seed` only works locally, so there should be none.
