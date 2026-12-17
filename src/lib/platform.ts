import { authClient, platformApiUrl } from "./supabase";

export type CatalogGame = {
  id: number;
  slug: string;
  title: string;
  release_year: number | null;
  cover_url: string | null;
  header_url: string | null;
  short_description: string | null;
  genres: string[];
};

export type LibraryEntry = {
  id: string;
  game_id: number;
  added_at: string;
  is_favorite: boolean;
  playtime_seconds: number;
  last_played_at: string | null;
  game: CatalogGame;
};

export type SimulatedSession = {
  id: string;
  game_id: number;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  simulated: true;
  game?: Pick<CatalogGame, "id" | "slug" | "title" | "cover_url">;
};

export type UserProgress = {
  total_xp: number;
  badge_count: number;
  badges: Array<{
    earned_at: string;
    badge: {
      id: string;
      code: string;
      name: string;
      description: string | null;
      icon_url: string | null;
      xp_reward: number;
    } | null;
  }>;
};

type ApiEnvelope<T> = T & { error?: string };

async function request<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true
): Promise<T> {
  if (!platformApiUrl) {
    throw new Error("The Steam 2 platform API URL has not been configured.");
  }

  const headers = new Headers(init.headers);

  if (authenticated) {
    if (!authClient) {
      throw new Error("Authentication is not configured.");
    }

    const { data, error } = await authClient.auth.getSession();
    if (error) throw new Error(error.message);

    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("Sign in to access your Steam 2 data.");

    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${platformApiUrl}${path}`, {
    ...init,
    headers,
    cache: "no-store"
  });

  const contentType = response.headers.get("Content-Type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json() as ApiEnvelope<T>
    : null;

  if (!response.ok) {
    const message = payload && typeof payload.error === "string"
      ? payload.error
      : `Platform API request failed (${response.status}).`;
    throw new Error(message);
  }

  if (payload === null) {
    throw new Error("The platform API returned an invalid response.");
  }

  return payload;
}

export async function fetchCatalogGames(query = "", limit = 50): Promise<CatalogGame[]> {
  const params = new URLSearchParams({ limit: String(Math.max(1, Math.min(50, Math.trunc(limit)))) });
  if (query.trim()) params.set("q", query.trim());

  const result = await request<{ games: CatalogGame[] }>(
    `/games?${params.toString()}`,
    { method: "GET" },
    false
  );
  return Array.isArray(result.games) ? result.games : [];
}

export async function fetchUserLibrary(): Promise<LibraryEntry[]> {
  const result = await request<{ games: LibraryEntry[] }>("/me/library");
  return Array.isArray(result.games) ? result.games : [];
}

export async function addGameToLibrary(gameId: number): Promise<LibraryEntry> {
  if (!Number.isSafeInteger(gameId) || gameId <= 0) {
    throw new Error("A valid game is required.");
  }

  const result = await request<{ item: LibraryEntry | LibraryEntry[] }>(
    "/me/library",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId })
    }
  );

  const item = Array.isArray(result.item) ? result.item[0] : result.item;
  if (!item?.id) throw new Error("The game could not be added to your library.");
  return item;
}

export async function fetchUserActivity(): Promise<SimulatedSession[]> {
  const result = await request<{ activity: SimulatedSession[] }>("/me/activity");
  return Array.isArray(result.activity) ? result.activity : [];
}

export async function startSimulatedSession(gameId: number): Promise<SimulatedSession> {
  const result = await request<{ session: SimulatedSession | SimulatedSession[] }>(
    "/me/sessions/start",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId })
    }
  );

  const session = Array.isArray(result.session) ? result.session[0] : result.session;
  if (!session?.id) throw new Error("The simulation could not be started.");
  return session;
}

export async function stopSimulatedSession(sessionId: string): Promise<SimulatedSession> {
  const result = await request<{ session: SimulatedSession }>(
    `/me/sessions/${encodeURIComponent(sessionId)}/stop`,
    { method: "POST" }
  );
  return result.session;
}

export async function fetchUserProgress(): Promise<UserProgress> {
  return request<UserProgress>("/me/progress");
}
