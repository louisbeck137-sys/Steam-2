# Steam 2 by rewind

A Steam-inspired web platform with custom progression and simulated game activity. Games are represented in the platform; the site does not download or run game executables.

## Current status

- React 19 + TypeScript + Vite frontend.
- Store, Library, Community and Profile navigation.
- Responsive dark blue / charcoal interface.
- Supabase project 1 authentication and public player profiles.
- Supabase project 2 platform schema for games, library, simulated sessions, achievements and badges.
- Cloudflare Worker API scaffold for authenticated platform operations.
- Automated frontend and Worker build checks.

The small game selection in the Store is preview content. The production catalog has not been imported yet.

## Run locally

1. Install Node.js 22.12 or newer.
2. Install dependencies with `npm install`.
3. Create `.dev.vars` from `.dev.vars.example`.
4. Add the project 2 secret key to `.dev.vars`.
5. Start the frontend and API in separate terminals:

```sh
npm run dev
npm run dev:api
```

The Vite frontend defaults to `http://localhost:5173`. The Worker defaults to `http://localhost:8787`.

## Deploy the API

1. Install dependencies and authenticate Wrangler with `npx wrangler login`.
2. Add the project 2 secret key using `npx wrangler secret put PLATFORM_SUPABASE_SECRET_KEY`.
3. Update `ALLOWED_ORIGINS` in `wrangler.toml` to include the final website origin.
4. Deploy with `npm run deploy:api`.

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

All project 2 tables have RLS enabled and direct `anon` / `authenticated` access revoked. The Worker uses a server-side secret key and derives the user ID from a verified project 1 access token; clients cannot choose another user's ID.

## Product rules

- XP is awarded by badges only.
- Achievements and playtime grant zero XP.
- Game activity and playtime are simulations; games are not downloaded or launched.
- Simulated sessions are capped at 12 hours when stopped, to avoid runaway timers.
- The full catalog will use real game entries. Preview tiles are not the final catalog.
