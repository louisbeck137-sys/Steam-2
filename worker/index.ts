export interface Env {
  AUTH_SUPABASE_URL: string;
  AUTH_SUPABASE_PUBLISHABLE_KEY: string;
  PLATFORM_SUPABASE_URL: string;
  PLATFORM_SUPABASE_SECRET_KEY: string;
  ALLOWED_ORIGINS: string;
}

type AuthUser = { id: string };
type ApiError = { error: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_SIMULATED_SESSION_SECONDS = 12 * 60 * 60;

function allowedOrigins(env: Env): Set<string> {
  return new Set(
    (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  );
}

function jsonResponse(
  request: Request,
  env: Env,
  value: unknown,
  status = 200
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  });

  const origin = request.headers.get("Origin");
  if (origin && allowedOrigins(env).has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return new Response(JSON.stringify(value), { status, headers });
}

function errorResponse(
  request: Request,
  env: Env,
  message: string,
  status: number
): Response {
  return jsonResponse(request, env, { error: message } satisfies ApiError, status);
}

function corsPreflight(request: Request, env: Env): Response {
  const origin = request.headers.get("Origin");
  const requestOrigin = new URL(request.url).origin;
  if (origin && origin !== requestOrigin && !allowedOrigins(env).has(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }

  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  });

  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(null, { status: 204, headers });
}

function backendConfigured(env: Env): boolean {
  return Boolean(
    env.AUTH_SUPABASE_URL &&
    env.AUTH_SUPABASE_PUBLISHABLE_KEY &&
    env.PLATFORM_SUPABASE_URL &&
    env.PLATFORM_SUPABASE_SECRET_KEY
  );
}

async function authenticate(request: Request, env: Env): Promise<AuthUser | null> {
  const authorization = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return null;

  const response = await fetch(
    `${env.AUTH_SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`,
    {
      method: "GET",
      headers: {
        apikey: env.AUTH_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${match[1]}`
      }
    }
  );

  if (!response.ok) return null;

  const user = await response.json() as { id?: unknown };
  if (typeof user.id !== "string" || !UUID_PATTERN.test(user.id)) return null;

  return { id: user.id };
}

async function platformRequest(
  env: Env,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  if (!env.PLATFORM_SUPABASE_SECRET_KEY) {
    throw new Error("Platform API is not configured");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", env.PLATFORM_SUPABASE_SECRET_KEY);
  headers.set("Accept", "application/json");

  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(
    `${env.PLATFORM_SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`,
    { ...init, headers }
  );
}

async function parseRequestBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function handleGames(request: Request, env: Env, url: URL): Promise<Response> {
  const search = (url.searchParams.get("q") ?? "")
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .trim()
    .slice(0, 60);

  const parsedLimit = Number(url.searchParams.get("limit") ?? "36");
  const limit = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(50, Math.trunc(parsedLimit)))
    : 36;

  const query = new URLSearchParams({
    select: "id,slug,title,release_year,cover_url,header_url,short_description,genres",
    is_active: "eq.true",
    order: "title.asc",
    limit: String(limit)
  });
  if (search) query.set("title", `ilike.*${search}*`);

  const response = await platformRequest(env, `games?${query.toString()}`);
  if (!response.ok) return errorResponse(request, env, "Could not load the game catalog.", 502);

  const games = await response.json();
  return jsonResponse(request, env, { games });
}

async function handleLibrary(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const query = new URLSearchParams({
    select: "id,game_id,added_at,is_favorite,playtime_seconds,last_played_at,game:games(id,slug,title,release_year,cover_url,header_url,genres)",
    user_id: `eq.${user.id}`,
    order: "added_at.desc"
  });

  const response = await platformRequest(env, `user_library?${query.toString()}`);
  if (!response.ok) return errorResponse(request, env, "Could not load your library.", 502);

  const games = await response.json();
  return jsonResponse(request, env, { games });
}

async function addToLibrary(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const body = await parseRequestBody(request);
  const gameId = Number(body?.gameId);
  if (!Number.isSafeInteger(gameId) || gameId <= 0) {
    return errorResponse(request, env, "A valid gameId is required.", 400);
  }

  const response = await platformRequest(
    env,
    "user_library?on_conflict=user_id%2Cgame_id",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ user_id: user.id, game_id: gameId })
    }
  );

  if (response.status === 409) {
    return errorResponse(request, env, "This game is already in your library.", 409);
  }
  if (!response.ok) return errorResponse(request, env, "Could not add this game.", 502);

  return jsonResponse(request, env, { item: await response.json() }, 201);
}

async function removeFromLibrary(
  request: Request,
  env: Env,
  user: AuthUser,
  libraryId: string
): Promise<Response> {
  if (!UUID_PATTERN.test(libraryId)) {
    return errorResponse(request, env, "Invalid library item ID.", 400);
  }

  const query = new URLSearchParams({
    id: `eq.${libraryId}`,
    user_id: `eq.${user.id}`
  });

  const response = await platformRequest(
    env,
    `user_library?${query.toString()}`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" }
    }
  );

  if (!response.ok) return errorResponse(request, env, "Could not remove this game.", 502);
  const removed = await response.json() as unknown[];
  if (removed.length === 0) return errorResponse(request, env, "Library item not found.", 404);

  return jsonResponse(request, env, { removed: true });
}

async function startSimulatedSession(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const body = await parseRequestBody(request);
  const gameId = Number(body?.gameId);
  if (!Number.isSafeInteger(gameId) || gameId <= 0) {
    return errorResponse(request, env, "A valid gameId is required.", 400);
  }

  const ownershipQuery = new URLSearchParams({
    select: "id",
    user_id: `eq.${user.id}`,
    game_id: `eq.${gameId}`,
    limit: "1"
  });
  const ownershipResponse = await platformRequest(env, `user_library?${ownershipQuery.toString()}`);
  if (!ownershipResponse.ok) return errorResponse(request, env, "Could not verify game ownership.", 502);

  const owned = await ownershipResponse.json() as unknown[];
  if (owned.length === 0) return errorResponse(request, env, "Add this game to your library first.", 403);

  const response = await platformRequest(env, "game_sessions", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ user_id: user.id, game_id: gameId, simulated: true })
  });

  if (response.status === 409) {
    return errorResponse(request, env, "You already have a simulated game session running.", 409);
  }
  if (!response.ok) return errorResponse(request, env, "Could not start the simulation.", 502);

  const session = await response.json();
  return jsonResponse(request, env, { session, simulated: true }, 201);
}

async function stopSimulatedSession(
  request: Request,
  env: Env,
  user: AuthUser,
  sessionId: string
): Promise<Response> {
  if (!UUID_PATTERN.test(sessionId)) {
    return errorResponse(request, env, "Invalid session ID.", 400);
  }

  const query = new URLSearchParams({
    select: "id,game_id,started_at",
    id: `eq.${sessionId}`,
    user_id: `eq.${user.id}`,
    ended_at: "is.null",
    limit: "1"
  });

  const lookup = await platformRequest(env, `game_sessions?${query.toString()}`);
  if (!lookup.ok) return errorResponse(request, env, "Could not find the active session.", 502);

  const rows = await lookup.json() as Array<{ id: string; game_id: number; started_at: string }>;
  const active = rows[0];
  if (!active) return errorResponse(request, env, "Active session not found.", 404);

  const startedAt = Date.parse(active.started_at);
  if (!Number.isFinite(startedAt)) return errorResponse(request, env, "Session timestamp is invalid.", 500);

  const durationSeconds = Math.min(
    MAX_SIMULATED_SESSION_SECONDS,
    Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
  );

  const updateQuery = new URLSearchParams({
    id: `eq.${sessionId}`,
    user_id: `eq.${user.id}`,
    ended_at: "is.null"
  });

  const update = await platformRequest(env, `game_sessions?${updateQuery.toString()}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      ended_at: new Date().toISOString(),
      duration_seconds: durationSeconds
    })
  });

  if (!update.ok) return errorResponse(request, env, "Could not finish the simulation.", 502);

  const updatedRows = await update.json() as unknown[];
  if (updatedRows.length === 0) {
    return errorResponse(request, env, "This session has already been stopped.", 409);
  }

  const playtimeUpdate = await platformRequest(env, "rpc/add_simulated_playtime", {
    method: "POST",
    body: JSON.stringify({
      p_user_id: user.id,
      p_game_id: active.game_id,
      p_seconds: durationSeconds
    })
  });

  if (!playtimeUpdate.ok) {
    return errorResponse(request, env, "Session ended, but playtime could not be updated.", 502);
  }

  return jsonResponse(request, env, {
    session: updatedRows[0],
    duration_seconds: durationSeconds,
    simulated: true
  });
}

async function handleProgress(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const query = new URLSearchParams({
    select: "earned_at,badge:badges(id,code,name,description,icon_url,xp_reward)",
    user_id: `eq.${user.id}`,
    order: "earned_at.desc"
  });

  const response = await platformRequest(env, `user_badges?${query.toString()}`);
  if (!response.ok) return errorResponse(request, env, "Could not load badge progress.", 502);

  const earned = await response.json() as Array<{
    earned_at: string;
    badge: { id: string; code: string; name: string; description: string | null; icon_url: string | null; xp_reward: number } | null;
  }>;

  const totalXp = earned.reduce((sum, item) => sum + Math.max(0, item.badge?.xp_reward ?? 0), 0);
  return jsonResponse(request, env, { total_xp: totalXp, badge_count: earned.length, badges: earned });
}

async function handleAchievements(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const query = new URLSearchParams({
    select: "unlocked_at,achievement:achievements(id,external_key,title,description,icon_url,game:games(id,slug,title))",
    user_id: `eq.${user.id}`,
    order: "unlocked_at.desc"
  });

  const response = await platformRequest(env, `user_achievements?${query.toString()}`);
  if (!response.ok) return errorResponse(request, env, "Could not load achievements.", 502);

  return jsonResponse(request, env, { achievements: await response.json() });
}

async function handleActivity(
  request: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const query = new URLSearchParams({
    select: "id,started_at,ended_at,duration_seconds,simulated,game:games(id,slug,title,cover_url)",
    user_id: `eq.${user.id}`,
    order: "started_at.desc",
    limit: "30"
  });

  const response = await platformRequest(env, `game_sessions?${query.toString()}`);
  if (!response.ok) return errorResponse(request, env, "Could not load recent activity.", 502);

  return jsonResponse(request, env, { activity: await response.json() });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") return corsPreflight(request, env);

    const origin = request.headers.get("Origin");
    const requestOrigin = new URL(request.url).origin;
    if (origin && origin !== requestOrigin && !allowedOrigins(env).has(origin)) {
      return errorResponse(request, env, "Origin is not allowed.", 403);
    }

    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    if (method === "GET" && url.pathname === "/api/health") {
      return jsonResponse(request, env, {
        ok: true,
        auth_configured: Boolean(env.AUTH_SUPABASE_URL && env.AUTH_SUPABASE_PUBLISHABLE_KEY),
        platform_configured: Boolean(env.PLATFORM_SUPABASE_URL && env.PLATFORM_SUPABASE_SECRET_KEY)
      });
    }

    if (!backendConfigured(env)) {
      return errorResponse(request, env, "The API backend is not fully configured.", 503);
    }

    if (method === "GET" && url.pathname === "/api/games") {
      try {
        return await handleGames(request, env, url);
      } catch {
        return errorResponse(request, env, "Game catalog is temporarily unavailable.", 502);
      }
    }

    const user = await authenticate(request, env);
    if (!user) return errorResponse(request, env, "A valid sign-in session is required.", 401);

    try {
      if (method === "GET" && url.pathname === "/api/me/library") {
        return await handleLibrary(request, env, user);
      }

      if (method === "POST" && url.pathname === "/api/me/library") {
        return await addToLibrary(request, env, user);
      }

      const removeMatch = /^\/api\/me\/library\/([0-9a-f-]+)$/.exec(url.pathname);
      if (method === "DELETE" && removeMatch) {
        return await removeFromLibrary(request, env, user, removeMatch[1]);
      }

      if (method === "POST" && url.pathname === "/api/me/sessions/start") {
        return await startSimulatedSession(request, env, user);
      }

      const stopMatch = /^\/api\/me\/sessions\/([0-9a-f-]+)\/stop$/.exec(url.pathname);
      if (method === "POST" && stopMatch) {
        return await stopSimulatedSession(request, env, user, stopMatch[1]);
      }

      if (method === "GET" && url.pathname === "/api/me/progress") {
        return await handleProgress(request, env, user);
      }

      if (method === "GET" && url.pathname === "/api/me/achievements") {
        return await handleAchievements(request, env, user);
      }

      if (method === "GET" && url.pathname === "/api/me/activity") {
        return await handleActivity(request, env, user);
      }

      return errorResponse(request, env, "Route not found.", 404);
    } catch {
      return errorResponse(request, env, "An unexpected API error occurred.", 500);
    }
  }
};
