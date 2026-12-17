create table if not exists public.games (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  release_year smallint,
  cover_url text,
  header_url text,
  short_description text,
  genres text[] not null default array[]::text[],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint games_slug_format check (slug ~ '^[a-z0-9-]+$'),
  constraint games_release_year_valid check (
    release_year is null or release_year between 1970 and 2200
  )
);

create index if not exists games_title_search_idx
  on public.games using btree (lower(title));

create index if not exists games_active_title_idx
  on public.games (is_active, title);

create table if not exists public.user_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  game_id bigint not null references public.games (id) on delete cascade,
  added_at timestamptz not null default now(),
  is_favorite boolean not null default false,
  playtime_seconds bigint not null default 0,
  last_played_at timestamptz,
  constraint user_library_playtime_nonnegative check (playtime_seconds >= 0),
  constraint user_library_user_game_unique unique (user_id, game_id)
);

create index if not exists user_library_user_added_idx
  on public.user_library (user_id, added_at desc);

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  game_id bigint not null references public.games (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds integer not null default 0,
  simulated boolean not null default true,
  created_at timestamptz not null default now(),
  constraint game_sessions_duration_nonnegative check (duration_seconds >= 0),
  constraint game_sessions_simulation_only check (simulated = true),
  constraint game_sessions_time_order check (ended_at is null or ended_at >= started_at)
);

create index if not exists game_sessions_user_started_idx
  on public.game_sessions (user_id, started_at desc);

create unique index if not exists game_sessions_one_active_per_user
  on public.game_sessions (user_id)
  where ended_at is null;

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  game_id bigint not null references public.games (id) on delete cascade,
  external_key text not null,
  title text not null,
  description text,
  icon_url text,
  created_at timestamptz not null default now(),
  constraint achievements_game_external_key_unique unique (game_id, external_key)
);

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  constraint user_achievements_once unique (user_id, achievement_id)
);

create index if not exists user_achievements_user_unlocked_idx
  on public.user_achievements (user_id, unlocked_at desc);

create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  icon_url text,
  xp_reward integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint badges_xp_nonnegative check (xp_reward >= 0)
);

create table if not exists public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  badge_id uuid not null references public.badges (id) on delete cascade,
  earned_at timestamptz not null default now(),
  constraint user_badges_once unique (user_id, badge_id)
);

create index if not exists user_badges_user_earned_idx
  on public.user_badges (user_id, earned_at desc);

alter table public.games enable row level security;
alter table public.user_library enable row level security;
alter table public.game_sessions enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;

revoke all on public.games, public.user_library, public.game_sessions,
  public.achievements, public.user_achievements, public.badges, public.user_badges
  from anon, authenticated;

grant all on public.games, public.user_library, public.game_sessions,
  public.achievements, public.user_achievements, public.badges, public.user_badges
  to service_role;

grant usage, select on all sequences in schema public to service_role;

create or replace function public.add_simulated_playtime(
  p_user_id uuid,
  p_game_id bigint,
  p_seconds bigint
)
returns void
language sql
set search_path = ''
as $$
  update public.user_library
  set playtime_seconds = playtime_seconds + least(greatest(p_seconds, 0), 43200),
      last_played_at = pg_catalog.now()
  where user_id = p_user_id
    and game_id = p_game_id;
$$;

revoke all on function public.add_simulated_playtime(uuid, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.add_simulated_playtime(uuid, bigint, bigint)
  to service_role;
