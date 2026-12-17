# Steam 2 by rewind

A Steam-inspired web platform with custom progression and simulated game activity. Games are represented in the platform; the site does not download or run game executables.

## Current status

- React 19 + TypeScript + Vite frontend.
- Store, Library, Community and Profile navigation.
- Responsive dark blue / charcoal interface.
- Supabase project 1 authentication and public player profiles.
- Supabase project 2 platform schema for games, library, simulated sessions, achievements and badges.
- Cloudflare Worker API for authenticated platform operations.
- Cloudflare Workers Static Assets serves the built website and routes `/api/*` through the Worker.
- GitHub Actions checks the frontend build and Worker bundle.

The small game selection in the Store is preview content. The production catalog has not been imported yet.

## Run locally

1. Install Node.js 22.19 or newer.
2. Install dependencies with `npm install`.
3. Create `.dev.vars` from `.dev.vars.example`.
4. Add the project 2 secret key to `.dev.vars`.
5. Start Vite and the Worker in separate terminals:

```sh
npm run dev
npm run dev:api
```

The Vite frontend defaults to `http://localhost:5173`. The Worker defaults to `http://localhost:8787`. The local Vite environment points its API calls to the local Worker through `.env.local`.

## Deploy the complete website and API

1. Install dependencies and authenticate Wrangler with `npx wrangler login`.
2. Build the website: `npm run build`.
3. Add the project 2 secret key using `npx wrangler secret put PLATFORM_SUPABASE_SECRET_KEY`.
4. Deploy the site and API together: `npm run deploy:api`.

The Worker is configured to serve `dist/` as a single-page application and to run the API Worker first for `/api/*` routes.

Never commit `.dev.vars` or any project 2 secret key.

## Database layout

### Supabase project 1 — authentication

Project URL: `https://sofmvizqagxbliankdgk.supabase.co`

- `public.profiles`: public username, display name, avatar and bio.
- Supabase Auth: email/password accounts.
- Profile rows are created automatically when an auth user is created.
- RLS allows public profile reads and restricts profile writes to the owner.

### Supabase project 2 — platform data

Project URL: `https://vyndayzyvvnrfmjjqiyg.supabase.co`

- `games`: catalog metadata.
- `user_library`: user-owned games and accumulated simulated playtime.
- `game_sessions`: simulated sessions only.
- `achievements` and `user_achievements`: achievement catalog and unlocks.
- `badges` and `user_badges`: badges and the only source of XP.

All project 2 tables have RLS enabled and direct `anon` / `authenticated` access revoked. The Worker verifies the project 1 access token and derives the user ID from that verified identity; clients cannot choose another user's ID.

## Product rules

- XP is awarded by badges only.
- Achievements and playtime grant zero XP.
- Game activity and playtime are simulations; games are not downloaded or launched.
- Simulated sessions are capped at 12 hours when stopped, to avoid runaway timers.
- The full catalog will use real game entries. Preview tiles are not the final catalog.
