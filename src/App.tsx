import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { authClient, isAuthConfigured } from "./lib/supabase";

type View = "Store" | "Library" | "Community" | "Profile";
type AuthMode = "login" | "signup";

type Game = {
  title: string;
  genre: string;
  tag: string;
  art: string;
  description: string;
};

const navigation: View[] = ["Store", "Library", "Community", "Profile"];

const featuredGames: Game[] = [
  {
    title: "Cyberpunk 2077",
    genre: "RPG · Open world",
    tag: "FEATURED",
    art: "cyberpunk",
    description: "Explore a dense open-world role-playing experience."
  },
  {
    title: "Elden Ring",
    genre: "Action RPG",
    tag: "POPULAR",
    art: "elden",
    description: "A vast fantasy adventure filled with discovery."
  },
  {
    title: "Counter-Strike 2",
    genre: "FPS · Competitive",
    tag: "COMPETITIVE",
    art: "counterstrike",
    description: "A tactical team-based first-person shooter."
  },
  {
    title: "Baldur's Gate 3",
    genre: "RPG · Turn-based",
    tag: "RPG",
    art: "baldurs",
    description: "A story-rich role-playing adventure."
  },
  {
    title: "Red Dead Redemption 2",
    genre: "Action · Adventure",
    tag: "OPEN WORLD",
    art: "reddead",
    description: "An open-world western adventure."
  },
  {
    title: "Portal 2",
    genre: "Puzzle · Co-op",
    tag: "CLASSIC",
    art: "portal",
    description: "A first-person puzzle game built around portals."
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

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return featuredGames;
    return featuredGames.filter((game) =>
      [game.title, game.genre, game.tag].some((value) => value.toLowerCase().includes(query))
    );
  }, [search]);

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
          <StoreView games={filteredGames} search={search} onSelectGame={setSelectedGame} onOpenLibrary={() => setActiveView("Library")} />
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
            <div className={"game-modal-art art-" + selectedGame.art} />
            <p className="eyebrow">STORE CATALOG PREVIEW</p>
            <h2 id="game-title">{selectedGame.title}</h2>
            <p className="muted">{selectedGame.genre}</p>
            <p>{selectedGame.description}</p>
            <div className="notice">Store listings, prices, ownership and wishlists will connect to the platform database in a later step.</div>
            <button className="button button-primary" type="button" onClick={() => setSelectedGame(null)}>Close</button>
          </section>
        </div>
      )}
    </div>
  );
}

function StoreView({
  games,
  search,
  onSelectGame,
  onOpenLibrary
}: {
  games: Game[];
  search: string;
  onSelectGame: (game: Game) => void;
  onOpenLibrary: () => void;
}) {
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="hero-kicker"><span className="live-dot" /> THE NEXT CHAPTER OF YOUR GAME LIBRARY</span>
          <h1>Your games.<br /><span>Your community.</span></h1>
          <p>Discover games, build your collection and show the world what you play.</p>
          <div className="hero-actions">
            <button className="button button-primary" type="button" onClick={onOpenLibrary}>Open your library <span aria-hidden="true">→</span></button>
            <span className="hero-note">A new home for your gaming life.</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-card hero-card-back">PLAY</div>
          <div className="hero-card hero-card-front"><span>S2</span><small>YOUR NEXT ADVENTURE</small></div>
          <div className="hero-glow" />
        </div>
        <div className="hero-bottom-line"><span>STEAM 2 BY REWIND</span><span>01 / DISCOVER</span></div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">FIND YOUR NEXT GAME</p>
            <h2>{search ? "Search results" : "Featured games"}</h2>
            <p className="muted section-subtitle">A small interface preview while the real game catalog is being connected.</p>
          </div>
          <span className="section-count">{games.length.toString().padStart(2, "0")} TITLES</span>
        </div>
        {games.length > 0 ? (
          <div className="game-grid">
            {games.map((game, index) => (
              <button className="game-card" key={game.title} type="button" onClick={() => onSelectGame(game)}>
                <div className={"game-art art-" + game.art}>
                  <span className="game-art-index">0{index + 1}</span>
                  <span className="game-art-label">{game.tag}</span>
                  <span className="game-art-title">{game.title}</span>
                </div>
                <div className="game-card-info">
                  <strong>{game.title}</strong>
                  <span>{game.genre}</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-panel"><h3>No matching preview titles</h3><p>Try a different search term.</p></div>
        )}
      </section>

      <section className="feature-strip">
        <div className="feature-icon">✦</div>
        <div>
          <p className="eyebrow">YOUR PROGRESSION, YOUR WAY</p>
          <h3>Badges are the source of XP.</h3>
          <p className="muted">Steam 2 uses a custom leveling system. Playtime and achievements won't directly grant XP.</p>
        </div>
        <span className="feature-tag">CUSTOM XP SYSTEM</span>
      </section>
    </>
  );
}

function LibraryView({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  return (
    <section className="page-section">
      <div className="page-title-row">
        <div><p className="eyebrow">YOUR COLLECTION</p><h1>Library</h1><p className="muted">All your games in one place.</p></div>
        <span className="pill">GAME LIBRARY</span>
      </div>
      <div className="library-empty">
        <div className="empty-visual"><span>▤</span><i /><b /></div>
        <p className="eyebrow">{user ? "READY FOR YOUR COLLECTION" : "YOUR COLLECTION STARTS HERE"}</p>
        <h2>{user ? "Your library is being prepared." : "Your games will live here."}</h2>
        <p className="muted">{user ? "The library database is not connected yet. Your collection will appear after the platform backend is configured." : "Sign in to access your profile. Game ownership and library sync will be enabled when the platform database is connected."}</p>
        {!user && <button className="button button-primary" type="button" onClick={onSignIn}>Sign in</button>}
      </div>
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
        <span className="profile-level">LEVEL <strong>1</strong></span>
      </div>
      <div className="stats-grid">
        <div className="stat-card"><span>GAMES OWNED</span><strong>—</strong><small>Library sync pending</small></div>
        <div className="stat-card"><span>BADGES</span><strong>0</strong><small>Badges grant XP</small></div>
        <div className="stat-card"><span>PLAYTIME</span><strong>—</strong><small>Simulation not connected</small></div>
      </div>
      <div className="notice profile-notice">Your account is authenticated with Supabase project 1. Player statistics and game data will load from the platform API after project 2 is connected.</div>
    </section>
  );
}

export default App;
