# Vibes

**What's your vibe?** Vibes helps people nearby who feel like doing the same thing meet in real life: in the next hour, tonight, tomorrow, this weekend, or at a time they pick.

This repository holds the whole product: a website, an iPhone and Android app, and the backend they share.

| Folder | What it is |
| --- | --- |
| `apps/web` | Website: Next.js, TypeScript, Tailwind |
| `apps/mobile` | Phone app: React Native with Expo, native screens (not a web view) |
| `packages/shared` | Types, validation, backend calls, live updates, times and colours used by both |
| `supabase` | Database, security rules, push sending, email templates, database tests |
| `scripts` | Local settings, demo data and the load test |
| `design/prototype.html` | The original prototype |

## Run it on your computer

You need [Node](https://nodejs.org) 20.19 or newer and [Docker](https://www.docker.com/products/docker-desktop/) running.

```bash
npm install
cp supabase/functions/.env.example supabase/functions/.env
npm run db:start     # local database, sign-in, storage and live updates (slow the first time)
npm run db:env       # writes the settings files for both apps
npm run seed         # optional: demo people around Shoreditch, London
npm run dev          # http://localhost:3000
```

Sign in as `you@demo.vibes.test` with the password `vibes-demo-1`, or create your own account. Emails sent locally land at <http://localhost:54324>.

To put the demo people near you: `npm run seed -- --lat 53.48 --lng -2.24`. Demo people carry a "Demo" label everywhere, and the script refuses to touch anything but a local database.

For the phone app, see [docs/MOBILE.md](docs/MOBILE.md).

| Command | What it does |
| --- | --- |
| `npm run dev:mobile` | Starts the phone app's development server |
| `npm run build`, `npm start` | Builds and runs the website as in production |
| `npm run db:reset` | Wipes the local database and rebuilds it from the migrations |
| `npm run db:stop` | Stops the local backend |
| `npm run lint`, `npm run typecheck` | Code checks |
| `npm test`, `npm run test:db`, `npm run test:e2e`, `npm run test:e2e:mobile` | Tests, see [docs/TESTING.md](docs/TESTING.md) |

## Guides

- [Put it online](docs/SETUP.md): Supabase, Vercel, email, push, Google sign-in, moderators, launch checklist
- [Phone app](docs/MOBILE.md): running on a phone, building, app stores
- [How it is built](docs/ARCHITECTURE.md): structure, privacy, matching, decisions
- [Growing to millions of people](docs/SCALING.md): measurements, what to buy and when, limits
- [Tests](docs/TESTING.md): what is tested and how to run it
- [Features and known limits](docs/STATUS.md)
