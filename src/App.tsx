import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { authClient, isAuthConfigured } from "./lib/supabase";
import { addGameToLibrary, fetchCatalogGames, fetchUserActivity, fetchUserLibrary, fetchUserProgress, startSimulatedSession, stopSimulatedSession, type CatalogGame, type LibraryEntry, type SimulatedSession } from "./lib/platform";

type View = "Store" | "Library" | "Community" | "Profile";
type AuthMode = "login" | "signup";

type Game = {
  id?: number;
  slug: string;
  title: string;
  genre: string;
  tag: string;
  art: string;
  description: string;
  coverUrl?: string | null;
  headerUrl?: string | null;
  releaseYear?: number | null;
};

const navigation: View[] = ["Store", "Library", "Community", "Profile"];

const featuredGames: Game[] = [
  {
    id: 1,
    slug: "counter-strike-2",
    title: "Counter-Strike 2",
    genre: "Action · Free to Play",
    tag: "FEATURED",
    art: "counterstrike",
    description: "The next chapter in the Counter-Strike series.",
    coverUrl: "https://cdn.akamai.steamstatic.com/steam/apps/730/library_600x900.jpg",
    headerUrl: "https://cdn.akamai.steamstatic.com/steam/apps/730/library_hero.jpg",
    releaseYear: 2023
  },
  {
    id: 2,
    slug: "half-life",
    title: "Half-Life",
    genre: "Action · Sci-Fi",
    tag: "CLASSIC",
    art: "halflife",
    description: "A science experiment turns into a fight for survival.",
    coverUrl: "https://cdn.akamai.steamstatic.com/steam/apps/70/library_600x900.jpg",
    headerUrl: "https://cdn.akamai.steamstatic.com/steam/apps/70/library_hero.jpg",
    releaseYear: 1998
  },
  {
    id: 3,
    slug: "grand-theft-auto-iii",
    title: "Grand Theft Auto III",
    genre: "Action · Open World",
    tag: "OPEN WORLD",
    art: "gta3",
    description: "Explore Liberty City in an open-world action adventure.",
    coverUrl: "https://cdn.akamai.steamstatic.com/steam/apps/12100/library_600x900.jpg",
    headerUrl: "https://cdn.akamai.steamstatic.com/steam/apps/12100/library_hero.jpg",
    releaseYear: 2001
  }
];

const communityTopics = [
  { title: "What are you playing this week?", category: "General discussion", replies: "—" },
  { title: "Show off your latest achievement", category: "Screenshots & achievements", replies: "—" },
  { title: "Suggestions for the Steam 2 community", category: "Feedback", replies: "—" }
];

function initials(value: string): string {
  const parts = value.trim().split(/[\s._-]+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "S2";
}

function userLabel(user: User | null): string {
  if (!user) return "Guest";
  const displayName = user.user_metadata?.display_name;
  if (typeof displayName === "string" && displayName.trim()) return displayName;
  return user.email?.split("@")[0] ?? "Player";
}

function App() {
  const [activeView, setActiveView] = useState<View>("Store");
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authOpen, setAuthOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [storeGames, setStoreGames] = useState<Game[]>(featuredGames);
  const [catalogIsLive, setCatalogIsLive] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [storeActionBusy, setStoreActionBusy] = useState(false);
  const [storeActionMessage, setStoreActionMessage] = useState("");

  useEffect(() => {
    if (!authClient) return;

    let mounted = true;
    authClient.auth.getSession().then(({ data, error }) => {
      if (mounted && !error) setUser(data.session?.user ?? null);
    });

    const { data } = authClient.auth.onAuthStateChange((_event, session) => {
      if (mounted) setUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);


  useEffect(() => {
    let mounted = true;
    const starterOrder = ["counter-strike-2", "half-life", "grand-theft-auto-iii"];

    fetchCatalogGames("", 50)
      .then((catalog) => {
        if (!mounted) return;
        const mapped = catalog.map((game) => mapCatalogGame(game));
        const bySlug = new Map(mapped.map((game) => [game.slug, game]));
        const starterCatalog = starterOrder
          .map((slug) => bySlug.get(slug))
          .filter((game): game is Game => Boolean(game));

        if (starterCatalog.length === starterOrder.length) {
          setStoreGames(starterCatalog);
          setCatalogIsLive(true);
        } else {
          setStoreGames(featuredGames);
        }
      })
      .catch(() => {
        if (mounted) setStoreGames(featuredGames);
      })
      .finally(() => {
        if (mounted) setCatalogLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return storeGames;
    return storeGames.filter((game) =>
      [game.title, game.genre, game.tag].some((value) => value.toLowerCase().includes(query))
    );
  }, [search, storeGames]);

  function openAuth(mode: AuthMode) {
    setAuthMode(mode);
    setAuthError("");
    setAuthMessage("");
    setAuthOpen(true);
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    setAuthMessage("");

    if (!authClient || !isAuthConfigured) {
      setAuthError("Authentication is not configured yet. Add the project 1 publishable key to your local environment.");
      return;
    }

    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await authClient.auth.signUp({
          email,
          password,
          options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim() } }
        });
        if (error) throw error;
        if (!data.session) {
          setAuthMessage("Account created. Check your email to confirm the account, then sign in.");
        } else {
          setAuthOpen(false);
        }
      } else {
        const { error } = await authClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setAuthOpen(false);
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAddGame(game: Game) {
    if (!user) {
      setSelectedGame(null);
      openAuth("login");
      return;
    }
    if (!game.id || storeActionBusy) return;

    setStoreActionBusy(true);
    setStoreActionMessage("");
    try {
      await addGameToLibrary(game.id);
      setSelectedGame(null);
      setStoreActionMessage("");
      setActiveView("Library");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not add this game.";
      setStoreActionMessage(message.toLowerCase().includes("already")
        ? "This game is already in your library."
        : message);
    } finally {
      setStoreActionBusy(false);
    }
  }

  async function handleSignOut() {
    if (!authClient) return;
    const { error } = await authClient.auth.signOut();
    if (error) setAuthError(error.message);
    else setActiveView("Store");
  }

  const currentUserName = userLabel(user);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setActiveView("Store")} aria-label="Steam 2 home">
          <span className="brand-mark">S2</span>
          <span className="brand-copy">
            <strong>STEAM 2</strong>
            <small>by rewind</small>
          </span>
        </button>

        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              className={activeView === item ? "nav-link active" : "nav-link"}
              key={item}
              type="button"
              onClick={() => setActiveView(item)}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <label className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Search games"
              placeholder="Search games"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <kbd>⌘ K</kbd>
          </label>
          {user ? (
            <button className="account-button" type="button" onClick={() => setActiveView("Profile")}>
              <span className="avatar">{initials(currentUserName)}</span>
              <span className="account-name">{currentUserName}</span>
            </button>
          ) : (
            <button className="button button-primary sign-in-button" type="button" onClick={() => openAuth("login")}>
              Sign in
            </button>
          )}
        </div>
      </header>

      <main className="page-wrap">
        {activeView === "Store" && (
          <StoreView games={filteredGames} search={search} catalogIsLive={catalogIsLive} catalogLoading={catalogLoading} onSelectGame={setSelectedGame} onOpenLibrary={() => setActiveView("Library")} />
        )}
        {activeView === "Library" && <LibraryView user={user} onSignIn={() => openAuth("login")} />}
        {activeView === "Community" && <CommunityView />}
        {activeView === "Profile" && (
          <ProfileView
            user={user}
            userName={currentUserName}
            onSignIn={() => openAuth("login")}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <footer className="footer">
        <span>STEAM 2 <span className="footer-muted">by rewind</span></span>
        <span>Independent community platform · Beta</span>
      </footer>

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAuthOpen(false);
        }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close" type="button" aria-label="Close" onClick={() => setAuthOpen(false)}>×</button>
            <div className="modal-brand-mark">S2</div>
            <p className="eyebrow">STEAM 2 BY REWIND</p>
            <h2 id="auth-title">{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p className="muted modal-intro">
              {authMode === "login" ? "Sign in to access your gaming profile." : "Join the Steam 2 community."}
            </p>
            {!isAuthConfigured && (
              <div className="notice notice-warning">
                Authentication setup is pending. Add the project 1 publishable key before signing in.
              </div>
            )}
            <form onSubmit={handleAuthSubmit} className="auth-form">
              {authMode === "signup" && (
                <>
                  <label>
                    Username
                    <input
                      value={username}
                      onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                      minLength={3}
                      maxLength={24}
                      pattern="[a-z0-9_]{3,24}"
                      autoCapitalize="none"
                      autoComplete="username"
                      required
                    />
                  </label>
                  <label>
                    Display name
                    <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={32} required />
                  </label>
                </>
              )}
              <label>
                Email
                <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={authMode === "login" ? "current-password" : "new-password"}
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              {authError && <p className="form-error" role="alert">{authError}</p>}
              {authMessage && <p className="form-success" role="status">{authMessage}</p>}
              <button className="button button-primary button-wide" type="submit" disabled={authBusy || !isAuthConfigured}>
                {authBusy ? "Please wait…" : authMode === "login" ? "Sign in" : "Create account"}
              </button>
            </form>
            <p className="auth-switch">
              {authMode === "login" ? "New to Steam 2?" : "Already have an account?"}{" "}
              <button type="button" onClick={() => {
                setAuthMode(authMode === "login" ? "signup" : "login");
                setAuthError("");
                setAuthMessage("");
              }}>
                {authMode === "login" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </section>
        </div>
      )}

      {selectedGame && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedGame(null);
        }}>
          <section className="game-modal" role="dialog" aria-modal="true" aria-labelledby="game-title">
            <button className="modal-close" type="button" aria-label="Close" onClick={() => setSelectedGame(null)}>×</button>
            <div className={"game-modal-art art-" + selectedGame.art} style={selectedGame.headerUrl ? { backgroundImage: "url(" + selectedGame.headerUrl + ")", backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
            <p className="eyebrow">STORE CATALOG PREVIEW</p>
            <h2 id="game-title">{selectedGame.title}</h2>
            <p className="muted">{selectedGame.genre}</p>
            <p>{selectedGame.description}</p>
            <div className="notice">Starter catalog entry · Released {selectedGame.releaseYear ?? "—"}</div>
            {storeActionMessage && <p className="form-error" role="alert">{storeActionMessage}</p>}
            <div className="game-modal-actions"><button className="button button-primary" type="button" onClick={() => handleAddGame(selectedGame)} disabled={storeActionBusy}>{storeActionBusy ? "Adding…" : "Add to Library"}</button><button className="button button-secondary" type="button" onClick={() => setSelectedGame(null)}>Close</button></div>
          </section>
        </div>
      )}
    </div>
  );
}

function mapCatalogGame(game: CatalogGame): Game {
  return {
    id: game.id,
    slug: game.slug,
    title: game.title,
    genre: game.genres?.join(" · ") || "Game",
    tag: "CATALOG",
    art: game.slug === "counter-strike-2" ? "counterstrike" : game.slug === "half-life" ? "halflife" : "gta3",
    description: game.short_description || "Game listing from the Steam 2 catalog.",
    coverUrl: game.cover_url,
    headerUrl: game.header_url,
    releaseYear: game.release_year
  };
}

function formatPlaytime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  return hours > 0 ? `${hours} hrs ${minutes} mins` : `${minutes} mins`;
}

function StoreView({
  games,
  search,
  catalogIsLive,
  catalogLoading,
  onSelectGame,
  onOpenLibrary
}: {
  games: Game[];
  search: string;
  catalogIsLive: boolean;
  catalogLoading: boolean;
  onSelectGame: (game: Game) => void;
  onOpenLibrary: () => void;
}) {
  const featured = games.find((game) => game.slug === "counter-strike-2") ?? games[0];

  return (
    <section className="store-layout">
      <aside className="store-sidebar">
        <div className="store-sidebar-heading">YOUR STORE</div>
        <div className="store-sidebar-active"><span>⌂</span> Featured &amp; Recommended</div>
        <div className="store-sidebar-link"><span>◷</span> Discovery Queue</div>
        <div className="store-sidebar-link"><span>♡</span> Wishlist</div>
        <div className="store-sidebar-divider" />
        <div className="store-sidebar-heading">STARTER CATALOG</div>
        {featuredGames.map((game) => (
          <button
            className="store-sidebar-game"
            key={game.slug}
            type="button"
            onClick={() => onSelectGame(games.find((item) => item.slug === game.slug) ?? game)}
          >
            <span className={"store-sidebar-thumb art-" + game.art} />
            <span>{game.title}</span>
          </button>
        ))}
        <div className="store-sidebar-note">
          <span className="store-sidebar-note-dot" />
          <div><strong>Steam 2 Beta</strong><small>Starter catalog · 3 games</small></div>
        </div>
      </aside>

      <div className="store-content">
        <div className="store-subnav">
          <span className="store-subnav-active">Your Store</span>
          <span>New &amp; Noteworthy</span>
          <span>Categories</span>
          <span>Points Shop</span>
        </div>

        {featured ? (
          <button
            className="store-featured"
            type="button"
            onClick={() => onSelectGame(featured)}
            style={featured.headerUrl ? {
              backgroundImage: "linear-gradient(90deg, rgba(7, 17, 29, .96) 0%, rgba(7, 17, 29, .82) 38%, rgba(7, 17, 29, .16) 100%), url(" + featured.headerUrl + ")"
            } : undefined}
          >
            <span className="store-featured-kicker"><span className="store-live-dot" /> FEATURED GAME</span>
            <span className="store-featured-title">{featured.title}</span>
            <span className="store-featured-description">{featured.description}</span>
            <span className="store-featured-meta">{featured.genre} <span>·</span> {featured.releaseYear}</span>
            <span className="store-featured-button">View game <span>→</span></span>
            <span className="store-featured-mark">STEAM 2 <small>STARTER COLLECTION</small></span>
          </button>
        ) : (
          <div className="store-empty"><h2>No games found</h2><p>Try a different search.</p></div>
        )}

        <div className="store-section-heading">
          <div>
            <div className="store-eyebrow">THE FIRST THREE</div>
            <h1>{search ? "Search results" : "Starter collection"}</h1>
            <p>{catalogIsLive ? "Three games in the Steam 2 catalog." : catalogLoading ? "Connecting to your catalog…" : "Starter catalog preview."}</p>
          </div>
          <button className="store-library-link" type="button" onClick={onOpenLibrary}>Open Library <span>→</span></button>
        </div>

        {games.length > 0 ? (
          <div className="store-game-grid">
            {games.map((game) => (
              <button
                className="store-game-card"
                key={game.slug}
                type="button"
                onClick={() => onSelectGame(game)}
              >
                <div className="store-game-art">
                  {game.coverUrl ? (
                    <img src={game.coverUrl} alt="" loading="lazy" />
                  ) : (
                    <span className={"store-game-art-fallback art-" + game.art}>{game.title}</span>
                  )}
                  <span className="store-game-overlay"><span>View details</span></span>
                </div>
                <span className="store-game-name">{game.title}</span>
                <span className="store-game-genre">{game.genre}</span>
                <span className="store-game-year">{game.releaseYear ?? "Release year unknown"}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="store-empty"><h2>No matching games</h2><p>Try another title.</p></div>
        )}

        <div className="store-bottom-note">
          <span>STEAM 2 BY REWIND</span>
          <span>{games.length} / 3 STARTER GAMES</span>
        </div>
      </div>
    </section>
  );
}

function LibraryView({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [items, setItems] = useState<LibraryEntry[]>([]);
  const [activeSession, setActiveSession] = useState<SimulatedSession | null>(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let mounted = true;

    if (!user) {
      setItems([]);
      setActiveSession(null);
      setLoading(false);
      setError("");
      return () => { mounted = false; };
    }

    setLoading(true);
    setError("");
    Promise.all([fetchUserLibrary(), fetchUserActivity()])
      .then(([library, activity]) => {
        if (!mounted) return;
        setItems(library);
        setActiveSession(activity.find((session) => session.ended_at === null) ?? null);
      })
      .catch((reason: unknown) => {
        if (mounted) setError(reason instanceof Error ? reason.message : "Could not load your library.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => { mounted = false; };
  }, [user?.id]);

  async function handleStart(gameId: number) {
    if (busy || activeSession) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const session = await startSimulatedSession(gameId);
      setActiveSession(session);
      setNotice("Simulated play session started. No game was launched.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start the simulation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStop() {
    if (busy || !activeSession) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await stopSimulatedSession(activeSession.id);
      const [library, activity] = await Promise.all([fetchUserLibrary(), fetchUserActivity()]);
      setItems(library);
      setActiveSession(activity.find((session) => session.ended_at === null) ?? null);
      setNotice("Simulated session saved to your playtime.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not stop the simulation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-section">
      <div className="page-title-row">
        <div><p className="eyebrow">YOUR COLLECTION</p><h1>Library</h1><p className="muted">Your owned games and simulated activity.</p></div>
        <span className="pill">GAME LIBRARY</span>
      </div>
      {!user ? (
        <div className="library-empty">
          <div className="empty-visual"><span>▤</span><i /><b /></div>
          <p className="eyebrow">YOUR COLLECTION STARTS HERE</p>
          <h2>Your games will live here.</h2>
          <p className="muted">Sign in to access your profile and your game library.</p>
          <button className="button button-primary" type="button" onClick={onSignIn}>Sign in</button>
        </div>
      ) : loading ? (
        <div className="empty-panel"><h3>Loading your library…</h3><p>Your collection is being synchronized.</p></div>
      ) : error ? (
        <div className="library-empty">
          <div className="empty-visual"><span>!</span></div>
          <p className="eyebrow">LIBRARY CONNECTION</p>
          <h2>Your library could not be loaded.</h2>
          <p className="muted">{error}</p>
          <p className="muted">The platform Worker must be running and configured before library data is available.</p>
        </div>
      ) : items.length === 0 ? (
        <div className="library-empty">
          <div className="empty-visual"><span>▤</span><i /><b /></div>
          <p className="eyebrow">EMPTY LIBRARY</p>
          <h2>Your collection is ready.</h2>
          <p className="muted">Games you add to your account will appear here. Store ownership and checkout are the next platform feature.</p>
        </div>
      ) : (
        <>
          {notice && <div className="notice library-notice" role="status">{notice}</div>}
          {error && <div className="notice notice-warning library-notice" role="alert">{error}</div>}
          {activeSession && (
            <div className="active-session-panel">
              <div><p className="eyebrow">SIMULATED SESSION ACTIVE</p><strong>{activeSession.game?.title ?? "Your game"}</strong><span>No executable is running. This only records simulated activity.</span></div>
              <button className="button button-primary" type="button" onClick={handleStop} disabled={busy}>{busy ? "Saving…" : "Stop session"}</button>
            </div>
          )}
          <div className="library-list">
            {items.map((item) => (
              <article className="library-row" key={item.id}>
                {item.game?.cover_url ? (
                  <img className="library-cover" src={item.game.cover_url} alt="" loading="lazy" />
                ) : (
                  <div className="library-cover library-cover-fallback">S2</div>
                )}
                <div className="library-game-copy">
                  <strong>{item.game?.title ?? "Unknown game"}</strong>
                  <span>{item.game?.release_year ?? "Release year unknown"}</span>
                  <small>{formatPlaytime(item.playtime_seconds)} played</small>
                </div>
                <div className="library-row-action">
                  {activeSession?.game_id === item.game_id ? (
                    <button className="button button-secondary" type="button" onClick={handleStop} disabled={busy}>{busy ? "Saving…" : "Stop"}</button>
                  ) : (
                    <button className="button button-primary" type="button" onClick={() => handleStart(item.game_id)} disabled={busy || Boolean(activeSession)} title={activeSession ? "Stop the active session first" : "Start simulated playtime"}>
                      {busy ? "Please wait…" : "Play"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
function CommunityView() {
  return (
    <section className="page-section">
      <div className="page-title-row">
        <div><p className="eyebrow">PLAY TOGETHER</p><h1>Community</h1><p className="muted">Conversations, groups and activity from players.</p></div>
        <span className="pill">COMMUNITY HUB</span>
      </div>
      <div className="community-layout">
        <div className="community-main">
          <div className="panel-heading"><h2>Community discussions</h2><span className="preview-label">PREVIEW</span></div>
          {communityTopics.map((topic, index) => (
            <article className="topic-row" key={topic.title}>
              <div className="topic-icon">{["☰", "✧", "⌁"][index]}</div>
              <div className="topic-copy"><strong>{topic.title}</strong><span>{topic.category}</span></div>
              <span className="topic-replies">{topic.replies} replies</span>
            </article>
          ))}
        </div>
        <aside className="community-aside">
          <p className="eyebrow">COMING TO THE HUB</p>
          <h3>More than a friends list.</h3>
          <p className="muted">Groups, player discussions, reviews, screenshots and a live activity feed.</p>
          <div className="aside-divider" />
          <div className="mini-feature"><span>◎</span><div><strong>Player activity</strong><small>See what friends are playing.</small></div></div>
          <div className="mini-feature"><span>▧</span><div><strong>Game hubs</strong><small>One place for every community.</small></div></div>
        </aside>
      </div>
    </section>
  );
}

function ProfileView({
  user,
  userName,
  onSignIn,
  onSignOut
}: {
  user: User | null;
  userName: string;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [progress, setProgress] = useState<{ total_xp: number; badge_count: number } | null>(null);
  const [gamesOwned, setGamesOwned] = useState<number | null>(null);
  const [totalPlaytime, setTotalPlaytime] = useState<number | null>(null);
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    let mounted = true;

    if (!user) {
      setProgress(null);
      setGamesOwned(null);
      setTotalPlaytime(null);
      setStatsError("");
      return () => { mounted = false; };
    }

    Promise.all([fetchUserProgress(), fetchUserLibrary()])
      .then(([playerProgress, library]) => {
        if (!mounted) return;
        setProgress({ total_xp: playerProgress.total_xp, badge_count: playerProgress.badge_count });
        setGamesOwned(library.length);
        setTotalPlaytime(library.reduce((sum, item) => sum + item.playtime_seconds, 0));
      })
      .catch((reason: unknown) => {
        if (mounted) setStatsError(reason instanceof Error ? reason.message : "Player statistics are unavailable.");
      });

    return () => { mounted = false; };
  }, [user?.id]);

  if (!user) {
    return (
      <section className="page-section">
        <div className="page-title-row"><div><p className="eyebrow">PLAYER ID</p><h1>Profile</h1><p className="muted">Your gaming identity.</p></div></div>
        <div className="profile-locked">
          <div className="avatar avatar-large">S2</div>
          <h2>Your profile is waiting.</h2>
          <p className="muted">Sign in or create an account to start building your Steam 2 identity.</p>
          <button className="button button-primary" type="button" onClick={onSignIn}>Sign in</button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <div className="page-title-row"><div><p className="eyebrow">PLAYER ID</p><h1>Profile</h1></div><button className="button button-secondary" type="button" onClick={onSignOut}>Sign out</button></div>
      <div className="profile-header">
        <div className="avatar avatar-large">{initials(userName)}</div>
        <div><p className="eyebrow">STEAM 2 PLAYER</p><h2>{userName}</h2><p className="muted">Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p></div>
        <span className="profile-level">XP <strong>{progress?.total_xp ?? "—"}</strong></span>
      </div>
      <div className="stats-grid">
        <div className="stat-card"><span>GAMES OWNED</span><strong>{gamesOwned ?? "—"}</strong><small>{gamesOwned === null ? "Library sync pending" : "In your collection"}</small></div>
        <div className="stat-card"><span>BADGES</span><strong>{progress?.badge_count ?? "—"}</strong><small>{progress ? `${progress.total_xp} XP from badges` : "Badges grant XP"}</small></div>
        <div className="stat-card"><span>SIMULATED PLAYTIME</span><strong>{totalPlaytime === null ? "—" : (totalPlaytime / 3600).toFixed(1) + "h"}</strong><small>Never grants XP</small></div>
      </div>
      {statsError && <div className="notice notice-warning profile-notice">{statsError}</div>}
      <div className="notice profile-notice">XP comes exclusively from badges. Achievements and simulated playtime grant zero XP.</div>
    </section>
  );
}
export default App;
