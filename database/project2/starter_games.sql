insert into public.games
  (slug, title, release_year, cover_url, header_url, short_description, genres, is_active)
values
  ('counter-strike-2', 'Counter-Strike 2', 2023,
   'https://cdn.akamai.steamstatic.com/steam/apps/730/library_600x900.jpg',
   'https://cdn.akamai.steamstatic.com/steam/apps/730/library_hero.jpg',
   'The next chapter in the Counter-Strike series.',
   array['Action', 'Free to Play', 'Multiplayer']::text[], true),
  ('half-life', 'Half-Life', 1998,
   'https://cdn.akamai.steamstatic.com/steam/apps/70/library_600x900.jpg',
   'https://cdn.akamai.steamstatic.com/steam/apps/70/library_hero.jpg',
   'A science experiment turns into a fight for survival.',
   array['Action', 'Sci-Fi', 'Single-player']::text[], true),
  ('grand-theft-auto-iii', 'Grand Theft Auto III', 2001,
   'https://cdn.akamai.steamstatic.com/steam/apps/12100/library_600x900.jpg',
   'https://cdn.akamai.steamstatic.com/steam/apps/12100/library_hero.jpg',
   'Explore Liberty City in an open-world action adventure.',
   array['Action', 'Open World', 'Single-player']::text[], true)
on conflict (slug) do update set
  title = excluded.title,
  release_year = excluded.release_year,
  cover_url = excluded.cover_url,
  header_url = excluded.header_url,
  short_description = excluded.short_description,
  genres = excluded.genres,
  is_active = true,
  updated_at = now();
