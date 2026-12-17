# Steam 2 by rewind

A Steam-inspired web platform with custom progression and simulated game activity. Games are represented in the platform; the site does not download or run game executables.

## Current status

The first frontend foundation is in place:
- React + TypeScript + Vite
- Store, Library, Community and Profile navigation
- Responsive dark blue / charcoal interface
- Initial sign-in and sign-up flow wired to Supabase project 1
- Catalog preview data only (not the final 25,000+ game catalog)

## Run locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Add the **publishable key** from Supabase project 1.
4. Run:

```sh
npm install
npm run dev
```

To create a production build:

```sh
npm run build
```

## Backend layout

- **Supabase project 1** — authentication. Project URL: `https://sofmvizqagxbliankdgk.supabase.co`
- **Supabase project 2** — platform data. Project URL: `https://vyndayzyvvnrfmjjqiyg.supabase.co`
- **Cloudflare Worker (planned)** — API boundary between the browser, the authenticated user and project 2.
- **Cloudflare R2 (planned)** — covers, avatars and other uploaded media.

Project 2 must not be accessed with a privileged key from browser code. Its secret key belongs in Worker secrets. Because the two Supabase projects are separate, project 2 also needs a deliberate authorization design for users authenticated by project 1; simply putting its publishable key in the browser does not transfer project 1's user identity or permissions.

## Product rules

- XP is awarded by badges only.
- Playtime, achievements and simulated game activity do not directly award XP.
- Game activity and playtime are simulations; games are not downloaded or launched.
- The full catalog will use real game entries. The small set currently shown is only interface preview content.
