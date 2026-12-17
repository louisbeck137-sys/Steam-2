# Steam 2 by rewind

A Steam-inspired web platform with custom progression and simulated game activity. Games are represented in the platform; the site does not download or run game executables.

## Current architecture

- React 19 + TypeScript + Vite frontend.
- Node.js API hosted on blitz.cloud.
- The API serves the built frontend and handles `/api/*` requests on the same origin.
- Supabase project 1 handles authentication and public player profiles.
- Supabase project 2 stores platform data.
- GitHub Actions builds and checks the application.

The small game selection in the Store is preview content. The production catalog has not been imported yet.

## Run locally

1. Install Node.js 22.19 or newer.
2. Install dependencies with `npm install`.
3. Set the environment variables listed in `.env.example`.
4. Start the frontend and API in separate terminals:

```sh
npm run dev
npm run dev:api
```

The Vite frontend defaults to `http://localhost:5173`. The API defaults to `http://localhost:8080`. Set `VITE_PLATFORM_API_URL=http://localhost:8080/api` in `.env.local` when running the frontend separately.

For a production-like local test, run `npm run build` and then `npm start`. The Node.js server serves `dist/` and the API from the same origin.

## Deploy on blitz.cloud

1. Connect the GitHub repository `louisbeck137-sys/Steam-2` to blitz.cloud.
2. Choose the `main` branch and the repository root.
3. Set the app start command to `npm start` if it is not detected automatically.
4. Add these environment variables in the blitz.cloud app settings:
   - `AUTH_SUPABASE_URL=https://sofmvizqagxbliankdgk.supabase.co`
   - `AUTH_SUPABASE_PUBLISHABLE_KEY` = the Project 1 publishable key
   - `PLATFORM_SUPABASE_URL=https://vyndayzyvvnrfmjjqiyg.supabase.co`
   - `PLATFORM_SUPABASE_SECRET_KEY` = the Project 2 secret key
   - `ALLOWED_ORIGINS` = the exact public site origin, for example `https://rwd.prod.page`
5. Deploy. The server listens on the port supplied by blitz.cloud through `PORT`.

Never put the Project 2 secret key in a `VITE_*` variable, frontend file, or Git commit. Add it only in the encrypted environment settings for the Blitz app.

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

The API verifies the Project 1 access token with Supabase Auth and derives the user ID from that verified identity. Project 2's secret key remains server-side; clients cannot choose another user's ID.

## Product rules

- XP is awarded by badges only.
- Achievements and playtime grant zero XP.
- Game activity and playtime are simulations; games are not downloaded or launched.
- Simulated sessions are capped at 12 hours when stopped, to avoid runaway timers.
- The full catalog will use real game entries. Preview tiles are not the final catalog.
