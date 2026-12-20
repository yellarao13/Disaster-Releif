import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Boxes,
  Camera,
  Check,
  ChevronRight,
  CircleUserRound,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  HeartPulse,
  ImagePlus,
  LayoutDashboard,
  LockKeyhole,
  LogIn,
  MapPinned,
  MessageSquare,
  Moon,
  PackageCheck,
  Phone,
  Radio,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import "./styles/theme.css";

type Role = "Field Worker" | "Coordinator" | "Admin";
type Route = "landing" | "login" | "signup" | "forgot" | "app";
type NavigationState = {
  route: Route;
  role: Role;
  page: string;
};

const NAVIGATION_KEY = 'disasterrelief_navigation';

function getSavedNavigation(): NavigationState | null {
  try {
    const value = sessionStorage.getItem(NAVIGATION_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function saveNavigation(state: NavigationState) {
  sessionStorage.setItem(NAVIGATION_KEY, JSON.stringify(state));
}
type User = {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: Role;
  created_at?: string;
};
type Incident = {
  id: string;
  area: string;
  severity: string;
  reason: string;
  population: number;
  food: number;
  water: number;
  medical: number;
  score: number;
  time: string;
  lat: number;
  lng: number;
  emergency_type?: string;
  description?: string;
  photo_path?: string | null;
  submitted_by?: number;
  status: string;
  assigned_coordinator_id?: number | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  allocation_json?: string | null;
  completed_at?: string | null;
  completion_note?: string | null;
};
type Resource = {
  id: number;
  category: string;
  item_name: string;
  quantity: number;
  unit: string;
  location: string;
  created_at: string;
};
type Notice = {
  id: number;
  title: string;
  body: string;
  created_at: string;
  read: number;
};
const API = import.meta.env.VITE_API_URL || "http://localhost:8000",
  TOKEN_KEY = "disasterrelief_token",
  ROLE_KEY = "disasterrelief_role";
const nav: Record<Role, string[]> = {
  "Field Worker": [
    "Dashboard",
    "Submit Report",
    "My Reports",
    "Assigned Tasks",
    "Notifications",
  ],
  Coordinator: [
    "Operations",
    "Real-Time Data",
    "Affected Areas",
    "Reports",
    "Resources",
    "Allocation",
    "Completed Problems",
"Rejected Problems",
    "Analytics",
    "Messages",
  ],
  Admin: [
    "System Overview",
    "Users",
    "Roles & Permissions",
    "Resources",
    "Audit Logs",
    "System Health",
    "Coordinator Workspace",
    "Real-Time Data",
    "Messages",
  ],
};
async function api(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem(TOKEN_KEY),
    role = localStorage.getItem(ROLE_KEY);
  const h = new Headers(options.headers || {});
  if (options.body && typeof options.body === "string")
    h.set("Content-Type", "application/json");
  if (token)
    h.set("Authorization", `${role === "Admin" ? "Admin" : "Bearer"} ${token}`);
  const r = await fetch(`${API}${path}`, { ...options, headers: h });
  const t = await r.text();
  let d: any = {};
  try {
    d = t ? JSON.parse(t) : {};
  } catch {
    d = { detail: t };
  }
  if (!r.ok) throw Error(d.detail || "Request failed");
  return d;
}
declare global {
  interface Window {
    L: any;
  }
}
const loadLeaflet = () =>
  new Promise<any>((resolve, reject) => {
    if (window.L) {
      resolve(window.L);
      return;
    }
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.onload = () => resolve(window.L);
    s.onerror = reject;
    document.body.appendChild(s);
  });
function RealMap({
  reports,
  onSelect,
}: {
  reports: Incident[];
  onSelect?: (r: Incident) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<any>(null);
  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L: any) => {
        if (cancelled || !ref.current) return;
        if (!map.current) {
          map.current = L.map(ref.current).setView(
            reports[0] ? [reports[0].lat, reports[0].lng] : [15.5, 78.5],
            reports.length ? 6 : 5,
          );
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
          }).addTo(map.current);
        }
        const layer =
          map.current._drMarkers ||
          (map.current._drMarkers = L.layerGroup().addTo(map.current));
        layer.clearLayers();
        reports.forEach((r) => {
          const icon = L.divIcon({
            className: "custom-marker",
            html: `<div class="leaflet-marker status-${r.status.toLowerCase()} ${r.severity.toLowerCase()}"><span></span></div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          });
          const m = L.marker([r.lat, r.lng], { icon }).addTo(layer);
          m.bindPopup(
            `<b>${r.area}</b><br>${r.severity} · ${r.status}<br>${r.population} people affected<br>Score ${r.score}/100`,
          );
          m.on("click", () => onSelect?.(r));
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reports, onSelect]);
  useEffect(
    () => () => {
      try {
        map.current?.remove();
      } catch {}
    },
    [],
  );
  return <div ref={ref} className="real-map-canvas" />;
}
function ProjectLogo({ className = "" }: { className?: string }) {
  return (
    <img
      src="/disasterrelief-logo.jpeg"
      alt="DisasterRelief"
      className={"project-logo " + className}
    />
  );
}


function ReportLocationPicker({ value, onChange }: {
  value: {lat:number; lng:number} | null;
  onChange: (p:{lat:number; lng:number}) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const marker = useRef<any>(null);
  const [query,setQuery] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L:any) => {
      if(cancelled || !ref.current || map.current) return;
      map.current = L.map(ref.current).setView(
        value ? [value.lat,value.lng] : [15.5,78.5],
        value ? 13 : 6
      );
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:"&copy; OpenStreetMap contributors"
      }).addTo(map.current);

      const choose = (lat:number,lng:number) => {
        if(marker.current) marker.current.setLatLng([lat,lng]);
        else marker.current = L.marker([lat,lng],{draggable:true}).addTo(map.current);
        marker.current.off("dragend");
        marker.current.on("dragend",() => {
          const p = marker.current.getLatLng();
          onChange({lat:p.lat,lng:p.lng});
        });
        onChange({lat,lng});
      };
      map.current.on("click",(e:any) => choose(e.latlng.lat,e.latlng.lng));
      (map.current as any)._choosePoint = choose;
      if(value) choose(value.lat,value.lng);
      setTimeout(() => map.current?.invalidateSize(),150);
    }).catch(() => setError("Map failed to load. Check your internet connection."));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if(!map.current || !value) return;
    if(marker.current) marker.current.setLatLng([value.lat,value.lng]);
    else marker.current = window.L.marker(
      [value.lat,value.lng],{draggable:true}
    ).addTo(map.current);
    map.current.setView([value.lat,value.lng],Math.max(13,map.current.getZoom()));
  },[value?.lat,value?.lng]);

  async function search() {
    if(!query.trim()) return;
    setBusy(true); setError("");
    try {
      const r = await fetch(
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="+encodeURIComponent(query.trim())
      );
      if(!r.ok) throw Error("Location search failed.");
      const results = await r.json();
      if(!results.length) throw Error("Place not found. Try another search.");
      const lat = Number(results[0].lat), lng = Number(results[0].lon);
      map.current?.setView([lat,lng],15);
      map.current?._choosePoint?.(lat,lng);
    } catch(e:any) { setError(e.message || "Search failed."); }
    finally { setBusy(false); }
  }

  return <section className="report-location">
    <b>Select report location</b>
    <p>Search for a place or click the map to drop a pin. Drag the pin to adjust it.</p>
    <div className="location-search">
      <input value={query} onChange={e=>setQuery(e.target.value)}
        placeholder="Search village, town or landmark" autoComplete="off"
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();search();}}} />
      <button type="button" disabled={busy} onClick={()=>search()}>
        {busy?"Searching…":"Search"}
      </button>
    </div>
    <div ref={ref} className="report-location-map" />
    <p>{value ? `Selected: ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : "Choose a point before submitting. GPS permission is not required."}</p>
    {error && <small className="errorText">{error}</small>}
  </section>;
}


function App(){
const navigationEntry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
const isReload = navigationEntry?.type === "reload";
const savedNavigation = isReload ? getSavedNavigation() : null;

const[route,setRoute]=useState<Route>(savedNavigation?.route||'landing'),
[role,setRole]=useState<Role>(savedNavigation?.role||'Field Worker'),
[page,setPage]=useState(savedNavigation?.page||'Dashboard'),
    [dark, setDark] = useState(
      localStorage.getItem("disasterrelief_theme") !== "light",
    ),
    [user, setUser] = useState<User | null>(null),
    [boot, setBoot] = useState(true),
    [notices, setNotices] = useState<Notice[]>([]),
    [showNotice, setShowNotice] = useState(false),
    [logoutOpen, setLogoutOpen] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("disasterrelief_theme", dark ? "dark" : "light");
  }, [dark]);
useEffect(()=>{
  const token=localStorage.getItem(TOKEN_KEY);

  /*
   * A completely new browser navigation must ALWAYS start
   * from the public landing page.
   *
   * Only a normal page reload inside the same tab is allowed
   * to restore the current navigation state.
   */
  if (!isReload) {
    sessionStorage.removeItem(NAVIGATION_KEY);
    window.history.replaceState(
      { route: "landing", role: "Field Worker", page: "Dashboard" },
      "",
      window.location.href
    );
    setRoute("landing");
    setRole("Field Worker");
    setPage("Dashboard");
    setBoot(false);
    return;
  }

  if(token){
    api('/auth/me')
      .then((u:User)=>{
        const saved=getSavedNavigation();

        setUser(u);
        setRole(u.role);

        const restoredPage=
          saved?.route==='app' && saved.role===u.role
            ? saved.page
            : nav[u.role][0];

        setPage(restoredPage);
        setRoute('app');

        const state:NavigationState={
          route:'app',
          role:u.role,
          page:restoredPage
        };

        window.history.replaceState(state,'',window.location.href);
        saveNavigation(state);
      })
      .catch(()=>{
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ROLE_KEY);
        sessionStorage.removeItem(NAVIGATION_KEY);

        setRoute('landing');
        setRole('Field Worker');
        setPage('Dashboard');
      })
      .finally(()=>setBoot(false));
  }else{
    const saved=getSavedNavigation();

    if(saved){
      setRoute(saved.route);
      setRole(saved.role);
      setPage(saved.page);

      window.history.replaceState(
        saved,
        '',
        window.location.href
      );
    } else {
      setRoute("landing");
      setRole("Field Worker");
      setPage("Dashboard");
    }

    setBoot(false);
  }
},[]);
useEffect(() => {
  const handleBack = (event: PopStateEvent) => {
    const token = localStorage.getItem(TOKEN_KEY);

    /*
     * If the user is logged out, browser Back/Forward
     * must never restore an old authenticated page.
     */
    if (!token) {
      sessionStorage.removeItem(NAVIGATION_KEY);

      const landingState: NavigationState = {
        route: "landing",
        role: "Field Worker",
        page: "Dashboard",
      };

      setUser(null);
      setRoute("landing");
      setRole("Field Worker");
      setPage("Dashboard");

      window.history.replaceState(
        landingState,
        "",
        window.location.href
      );

      return;
    }

    /*
     * USER IS LOGGED IN.
     *
     * Browser Back / touchpad Back must NOT directly
     * navigate to the previous login/public page.
     *
     * Instead show the same Logout / Cancel dialog.
     */
    if (user) {
      const currentState: NavigationState = {
        route: "app",
        role: user.role,
        page,
      };

      /*
       * Restore the current authenticated history entry.
       * This keeps the user inside the protected application.
       */
      window.history.pushState(
        currentState,
        "",
        window.location.href
      );

      setLogoutOpen(true);

      return;
    }

    /*
     * Normal public-page navigation.
     */
    const state = event.state as NavigationState | null;

    if (!state) {
      return;
    }

    setRoute(state.route);
    setRole(state.role);
    setPage(state.page);
    saveNavigation(state);
  };

  window.addEventListener("popstate", handleBack);

  return () => {
    window.removeEventListener("popstate", handleBack);
  };
}, [user, page]);
  useEffect(() => {
    if (!user) return;
    const f = () =>
      api("/notifications")
        .then(setNotices)
        .catch(() => {});
    f();
    const t = setInterval(f, 5000);
    return () => clearInterval(t);
  }, [user, refresh]);
  useEffect(() => {
    if (!showNotice) return;
    const closeNoticeOnOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".notify") || target?.closest(".notification-panel")) return;
      setShowNotice(false);
    };
    const closeNoticeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowNotice(false);
    };
    document.addEventListener("pointerdown", closeNoticeOnOutside);
    document.addEventListener("keydown", closeNoticeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeNoticeOnOutside);
      document.removeEventListener("keydown", closeNoticeOnEscape);
    };
  }, [showNotice]);

const go=(r:Route,p?:string,rr?:Role)=>{
  const nextRole=rr||role;
  const nextPage=p||nav[nextRole][0];

  const state:NavigationState={
    route:r,
    role:nextRole,
    page:nextPage
  };

  setRoute(r);
  setRole(nextRole);
  setPage(nextPage);

  saveNavigation(state);

  window.history.pushState(
    state,
    '',
    window.location.href
  );
};
  async function logout() {
    /*
     * Logout must invalidate the authenticated session
     * before showing the public landing page.
     */
    try {
      await api("/auth/logout");
    } catch {}

    // Remove every client-side authentication value.
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);

    // Remove saved authenticated navigation.
    sessionStorage.removeItem(NAVIGATION_KEY);

    // Clear authenticated React state.
    setUser(null);
    setLogoutOpen(false);

    const state: NavigationState = {
      route: "landing",
      role: "Field Worker",
      page: "Dashboard"
    };

    setRoute("landing");
    setRole("Field Worker");
    setPage("Dashboard");

    /*
     * Replace the current authenticated history entry.
     * Do NOT push an authenticated page after logout.
     */
    window.history.replaceState(
      state,
      "",
      window.location.href
    );

    /*
     * Make the landing state the only saved navigation
     * state for this tab.
     */
    sessionStorage.setItem(
      NAVIGATION_KEY,
      JSON.stringify(state)
    );
  }
  if (boot)
    return (
      <div className="boot">
        <div className="bootmark">
          <ProjectLogo />
        </div>
        <h2>DisasterRelief</h2>
        <p>Restoring your secure session…</p>
      </div>
    );
  if (route === "landing")
    return (
      <Landing
        dark={dark}
        setDark={setDark}
        choose={(r) => go("login", undefined, r)}
        signup={() => go("signup")}
      />
    );
  if (route === "login")
    return (
      <Login
        role={role}
        dark={dark}
        setDark={setDark}
        back={() => go("landing")}
        signup={() =>
          go("signup", undefined, role === "Admin" ? "Field Worker" : role)
        }
        forgot={() => go("forgot", undefined, role)}
onLogin={(u)=>{
  setUser(u);
  setRole(u.role);

  const firstPage=nav[u.role][0];

  setPage(firstPage);
  setRoute('app');

  const state:NavigationState={
    route:'app',
    role:u.role,
    page:firstPage
  };

  saveNavigation(state);

  window.history.pushState(
    state,
    '',
    window.location.href
  );
}}
      />
    );
  if (route === "signup")
    return (
      <Signup
        dark={dark}
        setDark={setDark}
        back={() => go("landing")}
        onDone={(r) => go("login", undefined, r)}
      />
    );
  if (route === "forgot")
    return (
      <Forgot
        dark={dark}
        setDark={setDark}
        back={() => go("login", undefined, role)}
        done={() => go("login", undefined, role)}
      />
    );
const select=(p:string)=>{
  const state:NavigationState={
    route:'app',
    role,
    page:p
  };

  setPage(p);
  saveNavigation(state);

  window.history.pushState(
    state,
    '',
    window.location.href
  );
};
  const unread = notices.filter((n) => !n.read).length;
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">
            <ProjectLogo />
          </div>
          <div>
            <b>DisasterRelief</b>
            <small>Disaster Relief Allocation System</small>
          </div>
        </div>
        <div className="identity">
          <span>AUTHENTICATED ROLE</span>
          <strong>{role}</strong>
          <small>{user?.username}</small>
        </div>
        <nav>
          {nav[role].map((x) => (
            <button
              key={x}
              onClick={() => select(x)}
              className={"nav " + (page === x ? "active" : "")}
            >
              {iconFor(x)}
              <span>{x}</span>
            </button>
          ))}
        </nav>
        <div className="sidefoot">
          <div>
            <i />
            All systems operational
          </div>
          <small>Live operations · GPS verified</small>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <span className="eyebrow">{role.toUpperCase()}</span>
            <h1>{page}</h1>
          </div>
          <div className="actions">
            <button
              className="icon notify"
              onClick={() => setShowNotice(!showNotice)}
            >
              <Bell />
              <b>{unread}</b>
            </button>
            <button className="icon" onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="profile" onClick={() => select("Profile")}>
              <CircleUserRound />
              <span>{user?.username}</span>
            </button>
            <button className="logout" onClick={() => setLogoutOpen(true)}>
              Logout
            </button>
          </div>
          {showNotice && (
            <NotificationPanel
              notices={notices}
              onRead={async (id) => {
                await api(`/notifications/${id}/read`, { method: "POST" });
                setRefresh((x) => x + 1);
                setShowNotice(false);
              }}
            />
          )}
        </header>
        {role === "Field Worker" ? (
          <FieldWorker
            page={page}
            user={user!}
            refresh={() => setRefresh((x) => x + 1)}
          />
        ) : role === "Coordinator" ? (
          <Coordinator
            page={page}
            user={user!}
            refresh={() => setRefresh((x) => x + 1)}
          />
        ) : (
          <Admin
            page={page}
            user={user!}
            refresh={() => setRefresh((x) => x + 1)}
          />
        )}
      </main>
      {logoutOpen && (
        <div className="modal-backdrop">
          <div className="confirm-modal">
            <h3>Logout</h3>
            <p>Are you sure you want to logout?</p>
            <div className="confirm-actions">
              <button
                className="secondary"
                onClick={() => setLogoutOpen(false)}
              >
                Cancel
              </button>
              <button className="primary" onClick={logout}>
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function iconFor(x: string) {
  const p = { size: 18 };
  if (x.includes("Map") || x.includes("Area")) return <MapPinned {...p} />;
  if (x.includes("Report") || x.includes("Problem")) return <FileText {...p} />;
  if (x.includes("Resource")) return <Boxes {...p} />;
  if (x.includes("Allocation")) return <PackageCheck {...p} />;
  if (x.includes("User")) return <Users {...p} />;
  if (x.includes("Role")) return <ShieldCheck {...p} />;
  if (x.includes("Health")) return <Activity {...p} />;
  if (x.includes("Message")) return <MessageSquare {...p} />;
  if (x.includes("Profile")) return <CircleUserRound {...p} />;
  return <LayoutDashboard {...p} />;
}
function Shell({
  dark,
  setDark,
  children,
}: {
  dark: boolean;
  setDark: (x: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="public">
      <header className="publicbar">
        <div className="brand">
          <div className="brandmark">
            <ProjectLogo />
          </div>
          <div>
            <b>DisasterRelief</b>
            <small>Disaster Relief Allocation System</small>
          </div>
        </div>
        <button className="icon" onClick={() => setDark(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      {children}
    </div>
  );
}
function Landing({

  dark,

  setDark,

  choose,

  signup,

}: {

  dark: boolean;

  setDark: (x: boolean) => void;

  choose: (r: Role) => void;

  signup: () => void;

}) {

  const goToStart = () => {

    document.getElementById("landing-start")?.scrollIntoView({

      behavior: "smooth",

      block: "center",

    });

  };



  return (

    <Shell dark={dark} setDark={setDark}>

      <div className="landing-modern">



        <header className="landing-modern-nav">

          <a href="#landing-home" className="landing-brand">

            <span className="landing-brand-logo">

              <ProjectLogo />

            </span>

            <span className="landing-brand-text">

              <b>DisasterRelief</b>

              <small>Disaster Relief Allocation System</small>

            </span>

          </a>



          <nav className="landing-nav-links">

            <a href="#landing-home">Home</a>

            <a href="#landing-about">About</a>

            <a href="#landing-features">Features</a>

            <a href="#landing-how">How It Works</a>

            <a href="#landing-impact">Impact</a>

            <a href="#landing-contact">Contact</a>

          </nav>



          <div className="landing-nav-actions">

            <button

              className="landing-top-role landing-worker"

              onClick={() => choose("Field Worker")}

            >

              <MapPinned />

              <span>Field Worker</span>

            </button>



            <button

              className="landing-top-role landing-coordinator"

              onClick={() => choose("Coordinator")}

            >

              <Activity />

              <span>Coordinator</span>

            </button>



            <button

              className="landing-admin-top"

              onClick={() => choose("Admin")}

            >

              Admin Login

            </button>

          </div>

        </header>



        <main>



          <section className="landing-hero-modern" id="landing-home">

            <div className="landing-hero-copy">

              <span className="landing-eyebrow-pill">

                <Radio />

                Secure · Real-time · Impactful

              </span>



              <h1>

                Respond Faster.

                <br />

                <em>Allocate Smarter.</em>

              </h1>



              <p>

                A connected disaster-relief platform for verified field

                reports, live location mapping, resource management,

                coordinator decisions and administrator governance.

              </p>



              <div className="landing-hero-buttons">

                <button

                  className="landing-main-button"

                  onClick={goToStart}

                >

                  Get Started

                  <ChevronRight />

                </button>



                <a

                  className="landing-learn-button"

                  href="#landing-features"

                >

                  Learn More ↓

                </a>

              </div>



              <div className="landing-trust-row">

                <div>

                  <ShieldCheck />

                  <span>

                    <b>Verified Users</b>

                    <small>Secure & trusted</small>

                  </span>

                </div>



                <div>

                  <Zap />

                  <span>

                    <b>Real-time Updates</b>

                    <small>Live data and alerts</small>

                  </span>

                </div>



                <div>

                  <Users />

                  <span>

                    <b>Better Communities</b>

                    <small>Stronger together</small>

                  </span>

                </div>

              </div>

            </div>



            <div className="landing-hero-visual">

              <div className="landing-glow" />



              <div className="landing-orbit landing-orbit-one">

                <span />

              </div>



              <div className="landing-orbit landing-orbit-two">

                <span />

              </div>



              <div className="landing-orbit landing-orbit-three">

                <span />

              </div>



              <div className="landing-hero-logo">

                <ProjectLogo />

              </div>



              <div className="landing-visual-message">

                <i />

                Realtime infrastructure ready

              </div>

            </div>

          </section>



          <section

            className="landing-content-section"

            id="landing-features"

          >

            <div className="landing-section-title">

              <span>CAPABILITIES</span>

              <h2>Key Features</h2>

              <p>

                Everything needed for effective disaster management in one

                integrated platform.

              </p>

            </div>



            <div className="landing-feature-grid">

              <article>

                <div className="landing-feature-icon">

                  <MapPinned />

                </div>

                <h3>Field Reports</h3>

                <p>

                  Submit verified reports with photos, GPS locations and

                  details from affected areas.

                </p>

              </article>



              <article>

                <div className="landing-feature-icon">

                  <Boxes />

                </div>

                <h3>Resource Management</h3>

                <p>

                  Track and manage food, water, medical supplies and other

                  resources in real-time.

                </p>

              </article>



              <article>

                <div className="landing-feature-icon">

                  <PackageCheck />

                </div>

                <h3>Smart Allocation</h3>

                <p>

                  AI-powered need prediction and intelligent resource

                  distribution based on priority.

                </p>

              </article>



              <article>

                <div className="landing-feature-icon">

                  <Activity />

                </div>

                <h3>Real-Time Analytics</h3>

                <p>

                  Live dashboards, maps and insights for faster,

                  data-driven decisions.

                </p>

              </article>

            </div>

          </section>



          <section

            className="landing-content-section landing-about-section"

            id="landing-about"

          >

            <div className="landing-section-title">

              <span>ABOUT THE PROJECT</span>

              <h2>Built for Faster Disaster Response</h2>

              <p>

                DisasterRelief connects field workers, coordinators and

                administrators through one coordinated relief workflow.

              </p>

            </div>



            <div className="landing-about-grid">

              <div className="landing-about-card">

                <ShieldCheck />

                <h3>Verified Field Information</h3>

                <p>

                  Reports can include affected population details,

                  emergency information, GPS location and supporting

                  evidence.

                </p>

              </div>



              <div className="landing-about-card">

                <PackageCheck />

                <h3>Smarter Resource Decisions</h3>

                <p>

                  Report priority and available resources support faster

                  and more informed allocation decisions.

                </p>

              </div>



              <div className="landing-about-card">

                <Users />

                <h3>Connected Relief Teams</h3>

                <p>

                  Field workers and coordinators work together while

                  administrators maintain protected system governance.

                </p>

              </div>

            </div>

          </section>



          <section

            className="landing-content-section landing-how-section"

            id="landing-how"

          >

            <div className="landing-section-title">

              <span>WORKFLOW</span>

              <h2>How It Works</h2>

              <p>A simple flow from field report to completed relief.</p>

            </div>



            <div className="landing-workflow">

              <div className="landing-step">

                <strong>01</strong>

                <div className="landing-step-icon"><FileText /></div>

                <h3>Submit Report</h3>

                <p>

                  Field workers submit verified disaster reports.

                </p>

              </div>



              <div className="landing-arrow">→</div>



              <div className="landing-step">

                <strong>02</strong>

                <div className="landing-step-icon"><Eye /></div>

                <h3>Review & Assess</h3>

                <p>

                  Coordinators review reports and assess the situation.

                </p>

              </div>



              <div className="landing-arrow">→</div>



              <div className="landing-step">

                <strong>03</strong>

                <div className="landing-step-icon"><PackageCheck /></div>

                <h3>Allocate Resources</h3>

                <p>

                  Available resources are allocated according to need.

                </p>

              </div>



              <div className="landing-arrow">→</div>



              <div className="landing-step">

                <strong>04</strong>

                <div className="landing-step-icon"><Send /></div>

                <h3>Distribute & Complete</h3>

                <p>

                  Relief is distributed and the report is completed.

                </p>

              </div>

            </div>

          </section>



          <section

            className="landing-impact-section"

            id="landing-impact"

          >

            <div className="landing-impact-copy">

              <span>OUR IMPACT</span>

              <h2>

                Real People.

                <br />

                <em>Real Impact.</em>

              </h2>

              <p>

                When communities work together, response becomes faster,

                smarter and more coordinated.

              </p>

            </div>



            <div className="landing-impact-stats">

              <div>

                <strong>1,200+</strong>

                <span>Affected People Supported</span>

              </div>



              <div>

                <strong>50+</strong>

                <span>Areas Covered</span>

              </div>



              <div>

                <strong>5,000+</strong>

                <span>Resources Allocated</span>

              </div>



              <div>

                <strong>98%</strong>

                <span>Response Success</span>

              </div>

            </div>

          </section>



          <section className="landing-mission-section">

            <div>

              <span>OUR MISSION</span>

              <h2>

                Safer Communities.

                <br />

                Stronger Tomorrow.

              </h2>

              <p>

                To build a safer, more resilient world by enabling faster

                response, smarter allocation and stronger collaboration

                during disasters.

              </p>

            </div>



            <div className="landing-mission-cards">

              <div>

                <ShieldCheck />

                <b>Prepared</b>

                <small>Ready to respond</small>

              </div>



              <div>

                <Users />

                <b>Supported</b>

                <small>Connected communities</small>

              </div>



              <div>

                <Zap />

                <b>Resilient</b>

                <small>Faster recovery</small>

              </div>

            </div>

          </section>



          <section

            className="landing-start-section"

            id="landing-start"

          >

            <span>JOIN THE RELIEF NETWORK</span>

            <h2>Ready to Make a Difference?</h2>

            <p>Choose your role to continue.</p>



            <button

              className="landing-bottom-get-started"

              onClick={goToStart}

            >

              Get Started

            </button>



            <div className="landing-role-panel">

              <button

                className="landing-bottom-role active"

                onClick={() => choose("Field Worker")}

              >

                <MapPinned />

                <span>

                  <b>Field Worker</b>

                  <small>Login</small>

                </span>

              </button>



              <button

                className="landing-bottom-role"

                onClick={() => choose("Coordinator")}

              >

                <Activity />

                <span>

                  <b>Coordinator</b>

                  <small>Login</small>

                </span>

              </button>

            </div>



            <button className="landing-create-account" onClick={signup}>

              Don't have an account?

              <strong>Create new account</strong>

            </button>



            <button

              className="landing-bottom-admin"

              onClick={() => choose("Admin")}

            >

              <LockKeyhole />

              Administrator access · <b>Admin Login</b>

            </button>

          </section>



        </main>



        <footer
          className="landing-modern-footer"
          id="landing-contact"
        >
          <span className="landing-copyright">
            © 2026 DisasterRelief. All Rights Reserved.
          </span>
        </footer>

      </div>

    </Shell>

  );

}

function Login({
  role,
  dark,
  setDark,
  back,
  signup,
  forgot,
  onLogin,
}: {
  role: Role;
  dark: boolean;
  setDark: (x: boolean) => void;
  back: () => void;
  signup: () => void;
  forgot: () => void;
  onLogin: (u: any) => void;
}) {
  const [u, setU] = useState(""),
    [p, setP] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const d = await api(
        role === "Admin" ? "/auth/admin/login" : "/auth/login",
        {
          method: "POST",
          body: JSON.stringify(
            role === "Admin"
              ? { username: u, password: p }
              : { role, identifier: u, password: p },
          ),
        },
      );
      localStorage.setItem(TOKEN_KEY, d.token);
      localStorage.setItem(ROLE_KEY, d.role);
      onLogin({
        id: d.id || 0,
        name: d.name,
        username: d.username,
        email: d.email || "",
        phone: d.phone || "",
        role: d.role,
      });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Shell dark={dark} setDark={setDark}>
      <div className="authwrap">
        <form className="authcard" onSubmit={submit} autoComplete="off">
          <button type="button" className="back" onClick={back}>
            <ArrowLeft /> Back
          </button>
          <div className="authicon">
            <ProjectLogo />
          </div>
          <span className="eyebrow">{role.toUpperCase()} LOGIN</span>
          <h2>Welcome back</h2>
          <p>Sign in to access your authorized workspace.</p>
          <label>
            Username or email
            <input value={u} onChange={(e) => setU(e.target.value)} required />
          </label>
          <PasswordField
            label="Password"
            value={p}
            onChange={setP}
            autoComplete="off"
          />
          {err && <TimedMessage message={err} type="error" />}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ChevronRight />
          </button>
          {role !== "Admin" && (
            <>
              <button type="button" className="textbtn" onClick={forgot}>
                Forgot password?
              </button>
              <button type="button" className="textbtn" onClick={signup}>
                Don't have an account? Create one
              </button>
            </>
          )}
        </form>
      </div>
    </Shell>
  );
}
function passwordChecks(p: string) {
  return {
    length: p.length >= 8 && p.length <= 15,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    digit: /\d/.test(p),
    special: /[^A-Za-z0-9]/.test(p),
  };
}
function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "new-password",
}: {
  label: string;
  value: string;
  onChange: (x: string) => void;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="password-field">
      {label}
      <div className="password-wrap">
        <input
          maxLength={15}
          required
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setShow(!show)}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </label>
  );
}
function PasswordRules({ password }: { password: string }) {
  const c = passwordChecks(password);
  return (
    <div className="password-rules">
      <span className={c.length ? "ok" : ""}>✓ 8–15 characters</span>
      <span className={c.upper ? "ok" : ""}>✓ Capital</span>
      <span className={c.lower ? "ok" : ""}>✓ Small</span>
      <span className={c.special ? "ok" : ""}>✓ Special</span>
      <span className={c.digit ? "ok" : ""}>✓ Digit</span>
    </div>
  );
}
function TimedMessage({
  message,
  type = "success",
}: {
  message: string;
  type?: "success" | "error";
}) {
  return message ? <div className={type}>{message}</div> : null;
}
function Signup({
  dark,
  setDark,
  back,
  onDone,
}: {
  dark: boolean;
  setDark: (x: boolean) => void;
  back: () => void;
  onDone: (r: Role) => void;
}) {
  const [role, setRole] = useState<Role>("Field Worker"),
    [name, setName] = useState(""),
    [username, setUsername] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [otp, setOtp] = useState(""),
    [step, setStep] = useState(1),
    [err, setErr] = useState(""),
    [dev, setDev] = useState(""),
    [busy, setBusy] = useState(false),
    [duplicate, setDuplicate] = useState({
      username: false,
      email: false,
      phone: false,
    }),
    valid =
      Object.values(passwordChecks(password)).every(Boolean) &&
      password === confirm &&
      !duplicate.username &&
      !duplicate.email &&
      !duplicate.phone;
  useEffect(() => {
    if (step !== 1) return;

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams();

        if (username.trim()) {
          params.set("username", username.trim());
        }

        if (email.trim()) {
          params.set("email", email.trim());
        }

        if (phone.trim()) {
          params.set("phone", phone.trim());
        }

        const result = await api(
          `/auth/signup/check?${params.toString()}`
        );

        setDuplicate({
          username: Boolean(result.username_used),
          email: Boolean(result.email_used),
          phone: Boolean(result.phone_used),
        });
      } catch {
        setDuplicate({
          username: false,
          email: false,
          phone: false,
        });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [username, email, phone, step]);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      setErr(
        "Complete all password requirements and make both passwords match.",
      );
      return;
    }
    setBusy(true);
    try {
      const d = await api("/auth/signup/request-otp", {
        method: "POST",
        body: JSON.stringify({
          name,
          username,
          email,
          phone,
          role: role === "Field Worker" ? "Field Worker" : "Coordinator",
          password,
        }),
      });
      setDev(d.dev_otp || "");
      setStep(2);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/auth/signup/verify", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      });
      setStep(3);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Shell dark={dark} setDark={setDark}>
      <div className="authwrap">
        <form
          className="authcard wide"
          onSubmit={step === 1 ? request : verify}
          autoComplete="off"
        >
          <button type="button" className="back" onClick={back}>
            <ArrowLeft /> Back
          </button>
          <span className="eyebrow">ACCOUNT CREATION</span>
          <h2>Create your account</h2>
          {step === 1 && (
            <>
              <label>
                Full name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                Username
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              {duplicate.username && (
                  <small className="field-error">
                    Username is already taken.
                  </small>
                )}
</label>
              <label>
                Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              {duplicate.email && (
                  <small className="field-error">
                    Email is already used.
                  </small>
                )}
</label>
              <label>
                Mobile
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              {duplicate.phone && (
                  <small className="field-error">
                    Phone number is already used.
                  </small>
                )}
</label>
              <label>
                Account type
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                >
                  <option>Field Worker</option>
                  <option>Coordinator</option>
                </select>
              </label>
              <PasswordField
                label="Password"
                value={password}
                onChange={setPassword}
              />
              <PasswordRules password={password} />
              <PasswordField
                label="Confirm password"
                value={confirm}
                onChange={setConfirm}
              />

              {confirm.length > 0 && password !== confirm && (
                <small className="field-error">
                  Passwords do not match.
                </small>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <p>
                Enter the verification code sent to <b>{email}</b>.
              </p>
              {dev && (
                <div className="auto-note">
                  <ShieldCheck />
                  <div>
                    <b>Development OTP</b>
                    <small>{dev}</small>
                  </div>
                </div>
              )}
              <label>
                Verification OTP
                <input
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                />
              </label>
            </>
          )}
          {step === 3 && (
            <TimedMessage message="Account created successfully." />
          )}
          {err && <TimedMessage message={err} type="error" />}
          {step < 3 ? (
            <button className="primary" disabled={busy}>
              {busy
                ? "Please wait…"
                : step === 1
                  ? "Send verification OTP"
                  : "Verify OTP"}{" "}
              <ChevronRight />
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => onDone(role)}
            >
              Go to login <LogIn />
            </button>
          )}
        </form>
      </div>
    </Shell>
  );
}
function Forgot({
  dark,
  setDark,
  back,
  done,
}: {
  dark: boolean;
  setDark: (x: boolean) => void;
  back: () => void;
  done: () => void;
}) {
  const [email, setEmail] = useState(""),
    [otp, setOtp] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [dev, setDev] = useState(""),
    [step, setStep] = useState(1),
    [err, setErr] = useState("");
  const valid =
    Object.values(passwordChecks(password)).every(Boolean) &&
    password === confirm;
  async function req(e: React.FormEvent) {
    e.preventDefault();
    try {
      const d = await api("/auth/forgot/request-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setDev(d.dev_otp || "");
      setStep(2);
    } catch (e: any) {
      setErr(e.message);
    }
  }
  async function reset(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      setErr("Invalid password or confirmation.");
      return;
    }
    try {
      await api("/auth/forgot/reset", {
        method: "POST",
        body: JSON.stringify({ email, otp, new_password: password }),
      });
      setStep(3);
    } catch (e: any) {
      setErr(e.message);
    }
  }
  return (
    <Shell dark={dark} setDark={setDark}>
      <div className="authwrap">
        <form className="authcard wide" onSubmit={step === 1 ? req : reset}>
          <button type="button" className="back" onClick={back}>
            <ArrowLeft /> Back
          </button>
          <span className="eyebrow">PASSWORD RECOVERY</span>
          <h2>{step === 3 ? "Password changed" : "Forgot password"}</h2>
          {step === 1 && (
            <label>
              Email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {step === 2 && (
            <>
              <p>Enter the OTP and choose a new password.</p>
              {dev && (
                <div className="auto-note">
                  <ShieldCheck />
                  <div>
                    <b>Development OTP</b>
                    <small>{dev}</small>
                  </div>
                </div>
              )}
              <label>
                OTP
                <input
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                />
              </label>
              <PasswordField
                label="New password"
                value={password}
                onChange={setPassword}
              />
              <PasswordRules password={password} />
              <PasswordField
                label="Confirm new password"
                value={confirm}
                onChange={setConfirm}
              />

              {confirm.length > 0 && password !== confirm && (
                <small className="field-error">
                  Passwords do not match.
                </small>
              )}
            </>
          )}
          {step === 3 && (
            <TimedMessage message="Password updated successfully." />
          )}
          {err && <TimedMessage message={err} type="error" />}
          {step < 3 ? (
            <button className="primary">
              {step === 1 ? "Send OTP" : "Reset password"} <ChevronRight />
            </button>
          ) : (
            <button type="button" className="primary" onClick={done}>
              Return to login <LogIn />
            </button>
          )}
        </form>
      </div>
    </Shell>
  );
}
function NotificationPanel({
  notices,
  onRead,
}: {
  notices: Notice[];
  onRead: (id: number) => void;
}) {
  return (
    <div className="notification-panel" onClick={(e) => e.stopPropagation()}>
      <div className="nphead">
        <div>
          <span className="eyebrow">INBOX</span>
          <h3>New activity</h3>
        </div>
        <span>{notices.filter((n) => !n.read).length} unread</span>
      </div>
      {notices.some((n) => !n.read) ? (
        notices.filter((n) => !n.read).slice(0, 6).map((n) => (
          <div className="notice" key={n.id}>
            <div className="noticeicon">
              <Bell size={16} />
            </div>
            <div>
              <strong>{n.title}</strong>
              <p>{n.body}</p>
              <small>{new Date(n.created_at).toLocaleString()}</small>
            </div>
            <button onClick={() => onRead(n.id)}>
              <Check />
            </button>
          </div>
        ))
      ) : (
        <div className="empty">You're all caught up.</div>
      )}
    </div>
  );
}
function FieldWorker({
  page,
  user,
  refresh,
}: {
  page: string;
  user: User;
  refresh: () => void;
}) {
  const [reports, setReports] = useState<Incident[]>([]);
  const load = () =>
    api("/reports")
      .then(setReports)
      .catch(() => {});
  useEffect(() => {
    load();
  }, [page, refresh]);
  if (page === "Profile") return <Profile user={user} />;
  if (page === "Submit Report") return <ReportForm onDone={refresh} />;
  if (page === "My Reports") return <ReportList reports={reports} editable />;
  if (page === "Notifications") return <UserNotifications />;
  if (page === "Dashboard")
    return <FieldDashboard reports={reports} user={user} />;
  return (
    <Empty
      title={page}
      text="This field-worker module is connected to verified reports and coordinator decisions."
    />
  );
}
function FieldDashboard({
  reports,
  user,
}: {
  reports: Incident[];
  user: User;
}) {
  const pending = reports.filter((r) =>
      ["COMPLETED", "REJECTED"].includes(r.status),
    ).length,
    completed = reports.filter((r) => r.status === "COMPLETED").length;
  return (
    <div className="content">
      <WelcomeBanner name={user.name} />
      <div className="headline">
        <div>
          <div className="live">
            <span />
            FIELD OPERATIONS
          </div>
          <h2>
            Your reports.
            <br />
            <em>Verified at the source.</em>
          </h2>
          <p>
            Track every submission from pending review through approval and
            completion.
          </p>
        </div>
      </div>
      <div className="metrics">
        <div>
          <span>MY REPORTS</span>
          <strong>{reports.length}</strong>
        </div>
        <div>
          <span>PENDING</span>
          <strong>{pending}</strong>
        </div>
        <div>
          <span>COMPLETED</span>
          <strong>{completed}</strong>
        </div>
        <div>
          <span>GPS VERIFIED</span>
          <strong>{reports.length}</strong>
        </div>
      </div>
      <div className="panel info">
        <MapPinned />
        <div>
          <b>Location verification is mandatory</b>
          <p>
            Every report stores verified GPS coordinates and remains pending
            until a coordinator reviews it.
          </p>
        </div>
      </div>
    </div>
  );
}
function ReportForm({ onDone }: { onDone: () => void }) {
  const [gps, setGps] = useState<any>(null),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [photo, setPhoto] = useState(""),
    [saved, setSaved] = useState(false),
    [form, setForm] = useState({
      area: "",
      population: "",
      food: "",
      water: "",
      medical: "",
      emergency_type: "Flood",
      description: "",
    });
  const file = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => setPhoto(String(r.result));
    r.readAsDataURL(f);
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!gps) {
      setErr("Select a point on the map before submitting.");
      return;
    }
    setBusy(true);
    try {
      await api("/reports", {
        method: "POST",
        body: JSON.stringify({
          area: form.area,
          people_affected: Number(form.population),
          food: Number(form.food || 0),
          water: Number(form.water || 0),
          medical: Number(form.medical || 0),
          emergency_type: form.emergency_type,
          description: form.description,
          latitude: gps.lat,
          longitude: gps.lng,
          photo_data: photo || null,
        }),
      });
      setSaved(true);
      setErr("");
      onDone();
      setForm({
        area: "",
        population: "",
        food: "",
        water: "",
        medical: "",
        emergency_type: "Flood",
        description: "",
      });
      setGps(null);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (saved) {
    return (
      <div className="content">
        <div className="panel success">
          <ShieldCheck />
          <div>
            <h2>Report Submitted Successfully</h2>
            <p>Waiting for Coordinator Approval.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">FIELD REPORT</span>
        <h2>Submit affected-area report</h2>
        <p>Selected map location, time and optional evidence travel with the report.</p>
      </div>
      <form className="reportform" onSubmit={submit}>
        <ReportLocationPicker value={gps} onChange={p => { setGps(p); setErr(""); }} />
        {err && <small className="errorText">{err}</small>}
        <div className="formgrid">
          <label>
            Area / village
            <input
              required
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            />
          </label>
          <label>
            People affected
            <input
              required
              type="number"
              min="1"
              value={form.population}
              onChange={(e) => setForm({ ...form, population: e.target.value })}
            />
          </label>
          <label>
            Food required
            <input
              type="number"
              min="0"
              value={form.food}
              onChange={(e) => setForm({ ...form, food: e.target.value })}
            />
          </label>
          <label>
            Water required (L)
            <input
              type="number"
              min="0"
              value={form.water}
              onChange={(e) => setForm({ ...form, water: e.target.value })}
            />
          </label>
          <label>
            Medical kits required
            <input
              type="number"
              min="0"
              value={form.medical}
              onChange={(e) => setForm({ ...form, medical: e.target.value })}
            />
          </label>
          <label>
            Emergency type
            <select
              value={form.emergency_type}
              onChange={(e) =>
                setForm({ ...form, emergency_type: e.target.value })
              }
            >
              <option>Flood</option>
              <option>Cyclone</option>
              <option>Earthquake</option>
              <option>Fire</option>
              <option>Landslide</option>
              <option>Other</option>
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        <div className="evidence">
          <div>
            <span className="eyebrow">PHOTO EVIDENCE</span>
            <h3>Attach field evidence</h3>
          </div>
          <label className="secondary">
            <ImagePlus /> Choose photo
            <input hidden type="file" accept="image/*" onChange={file} />
          </label>
          {photo && (
            <img className="photo-preview" src={photo} alt="evidence" />
          )}
        </div>
        <div className="submitrow">
          <span>
            <ShieldCheck /> Report remains pending until coordinator review.
          </span>
          <button className="primary" disabled={!gps || busy}>
            Submit report <Send />
          </button>
        </div>
      </form>
    </div>
  );
}
function ReportList({
  reports,
  editable = false,
}: {
  reports: Incident[];
  editable?: boolean;
}) {
  const [items, setItems] = useState(reports);
  useEffect(() => setItems(reports), [reports]);
  async function del(id: string) {
    if (!confirm("Delete this pending report?")) return;
    try {
      await api(`/reports/${id}`, { method: "DELETE" });
      setItems((x) => x.filter((r) => r.id !== id));
    } catch (e: any) {
      console.error(e.message);
    }
  }
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">MY REPORTS</span>
        <h2>Submitted reports</h2>
        <p>
          Approved, rejected and completed reports are locked. Only pending
          reports can be changed.
        </p>
      </div>
      <div className="problem-list">
        {items.length ? (
          items.map((r) => (
            <ProblemCard
              key={r.id}
              report={r}
              actions={
                editable && r.status === "PENDING" ? (
                  <button className="danger-btn" onClick={() => del(r.id)}>
                    <Trash2 />
                  </button>
                ) : null
              }
            />
          ))
        ) : (
          <Empty
            title="No reports yet"
            text="Your verified field submissions will appear here."
          />
        )}
      </div>
    </div>
  );
}
function ProblemCard({
  report,
  actions,
  review,
}: {
  report: Incident;
  actions?: React.ReactNode;
  review?: boolean;
}) {
  return (
    <article className={"problem-card " + report.severity.toLowerCase()}>
      <div className="problem-top">
        <span className={"badge " + report.severity.toLowerCase()}>
          {report.severity}
        </span>
        <span className="status-badge">{report.status}</span>
        <small>{new Date(report.time).toLocaleString()}</small>
      </div>
      <h3>{report.area}</h3>
      <p>{report.reason}</p>
      <div className="problem-stats">
        <span>
          <b>{report.population}</b>Affected
        </span>
        <span>
          <b>{report.food}</b>Food
        </span>
        <span>
          <b>{report.water}</b>Water
        </span>
        <span>
          <b>{report.medical}</b>Medical
        </span>
      </div>
      <div className="problem-bottom">
        <span>
          Need score <b>{report.score}/100</b>
        </span>
        <span>
          {report.lat.toFixed(4)}, {report.lng.toFixed(4)}
        </span>
      </div>
      {report.status === "ESCALATED" && (
        <div className="auto-note">
          <AlertTriangle />
          <div>
            <b>Escalated</b>
            <small>
              Current coordinator has insufficient resources; another
              coordinator was notified.
            </small>
          </div>
        </div>
      )}
      {report.status === "REJECTED" && (
        <div className="rejection-note">
          Rejected: {report.rejection_reason}
        </div>
      )}
      {actions && <div className="card-actions">{actions}</div>}
    </article>
  );
}
function UserNotifications() {
  const [items, setItems] = useState<Notice[]>([]);
  useEffect(() => {
    const loadNotifications = () => {
      api("/notifications").then(setItems).catch(() => {});
    };
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 5000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">NOTIFICATIONS</span>
        <h2>Notification center</h2>
      </div>
      {items.some((n) => !n.read) ? (
        items.filter((n) => !n.read).map((n) => (
          <div
            className="notice-full"
            key={n.id}
            role="button"
            tabIndex={0}
            onClick={async () => {
              try {
                await api(`/notifications/${n.id}/read`, { method: "POST" });
                setItems((current) => current.filter((item) => item.id !== n.id));
              } catch {}
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                api(`/notifications/${n.id}/read`, { method: "POST" })
                  .then(() => setItems((current) => current.filter((item) => item.id !== n.id)))
                  .catch(() => {});
              }
            }}
          >
            <div className="noticeicon">
              <Bell />
            </div>
            <div>
              <b>{n.title}</b>
              <p>{n.body}</p>
              <small>{new Date(n.created_at).toLocaleString()}</small>
            </div>
          </div>
        ))
      ) : (
        <Empty title="No notifications" text="You are all caught up." />
      )}
    </div>
  );
}
function Coordinator({
  page,
  user,
  refresh,
}: {
  page: string;
  user: User;
  refresh: () => void;
}) {
  const [reports, setReports] = useState<Incident[]>([]),
    [resources, setResources] = useState<Resource[]>([]);
  const load = () =>
    Promise.all([api("/reports"), api("/resources")])
      .then(([r, s]) => {
        setReports(r);
        setResources(s);
      })
      .catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [refresh]);
  if (page === "Profile") return <Profile user={user} />;
  if (page === "Resources")
    return <Resources resources={resources} refresh={refresh} />;
  if (page === "Notifications") return <UserNotifications />;
  if (page === "Messages") return <Messages />;
  if (page === "Completed Problems")
    return <CompletedProblems reports={reports} />;
if (page === "Rejected Problems")
  return <RejectedProblems reports={reports} />;
  if (page === "Reports" || page === "Affected Areas")
    return <ReportsBoard reports={reports} review />;
  if (page === "Real-Time Data")
    return <RealTimeData reports={reports} user={user} />;
  if (page === "Allocation")
    return (
      <Allocation reports={reports} resources={resources} refresh={refresh} />
    );
  if (page === "Analytics") return <Analytics reports={reports} />;
  if (page === "Operations" || page === "Dashboard")
    return (
      <CoordinatorDashboard
        reports={reports}
        resources={resources}
        user={user}
        refresh={refresh}
      />
    );
  return (
    <Empty
      title={page}
      text="Coordinator operations are linked to live field reports and resources."
    />
  );
}
function RealTimeData({
  reports,
  user,
}: {
  reports: Incident[];
  user: User;
}) {
  const completed = reports.filter((r) => r.status === "COMPLETED");

  const upcoming = reports.filter(
    (r) => !["COMPLETED", "REJECTED"].includes(r.status),
  );

  function groupProblems(items: Incident[]) {
    const grouped: Record<string, number> = {};

    items.forEach((report) => {
      const type =
        report.emergency_type?.trim() ||
        report.reason?.trim() ||
        "Other Problem";

      grouped[type] = (grouped[type] || 0) + 1;
    });

    return Object.entries(grouped)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }

  const completedData = groupProblems(completed);
  const upcomingData = groupProblems(upcoming);

  function HorizontalProblemChart({
    title,
    eyebrow,
    data,
    type,
  }: {
    title: string;
    eyebrow: string;
    data: { name: string; count: number }[];
    type: "completed" | "upcoming";
  }) {
    const max = Math.max(1, ...data.map((item) => item.count));

    return (
      <div className="realtime-chart panel">
        <div className="panelhead realtime-chart-head">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h3>{title}</h3>
          </div>
          <strong className={`realtime-total ${type}`}>
            {data.reduce((sum, item) => sum + item.count, 0)}
          </strong>
        </div>

        {data.length ? (
          <div className="horizontal-bars">
            {data.map((item) => {
              const percentage = (item.count / max) * 100;

              return (
                <div className="horizontal-bar-row" key={item.name}>
                  <div className="horizontal-bar-label" title={item.name}>
                    {item.name}
                  </div>

                  <div className="horizontal-bar-track">
                    <div
                      className={`horizontal-bar-fill ${type}`}
                      style={{ width: `${Math.max(percentage, 3)}%` }}
                    />
                  </div>

                  <div className="horizontal-bar-value">
                    {item.count}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="realtime-empty">
            <b>
              {type === "completed"
                ? "No completed problems yet"
                : "No upcoming problems"}
            </b>
            <span>
              {type === "completed"
                ? "Completed problems will appear here automatically."
                : "New field reports will appear here automatically."}
            </span>
          </div>
        )}

        {data.length > 0 && (
          <div className="horizontal-axis">
            <span>0</span>
            <span>{Math.ceil(max / 2)}</span>
            <span>{max}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">REAL-TIME DATA VISUALIZATION</span>
        <h2>Disaster problem monitoring</h2>
        <p>
          Live horizontal graphs showing upcoming problems and completed
          problems. When a problem is completed, it automatically moves from
          the upcoming graph to the completed graph.
        </p>
      </div>

      <div className="realtime-status-card">
        <div>
          <span className="live">
            <span />
            REAL-TIME MONITORING
          </span>
          <h3>Welcome, {user.name}</h3>
          <p>
            Problem data is refreshed automatically every 5 seconds.
          </p>
        </div>

        <div className="realtime-status-right">
          <span className="livebtn on">
            <Radio /> Realtime on
          </span>
        </div>
      </div>

      <div className="realtime-summary">
        <div className="realtime-summary-card">
          <span>UPCOMING PROBLEMS</span>
          <strong>{upcoming.length}</strong>
          <small>Active / new reports</small>
        </div>

        <div className="realtime-summary-card completed">
          <span>COMPLETED PROBLEMS</span>
          <strong>{completed.length}</strong>
          <small>Successfully completed</small>
        </div>

        <div className="realtime-summary-card">
          <span>TOTAL PROBLEMS</span>
          <strong>{reports.length}</strong>
          <small>All live reports</small>
        </div>
      </div>

      <div className="realtime-chart-grid">
        <HorizontalProblemChart
          title="Completed Problems"
          eyebrow="COMPLETED"
          data={completedData}
          type="completed"
        />

        <HorizontalProblemChart
          title="Upcoming / New Problems"
          eyebrow="UPCOMING"
          data={upcomingData}
          type="upcoming"
        />
      </div>
    </div>
  );
}

function CoordinatorDashboard({
  reports,
  resources,
  user,
  refresh,
  mapOnly = false,
}: {
  reports: Incident[];
  resources: Resource[];
  user: User;
  refresh: () => void;
  mapOnly?: boolean;
}) {
  const [selected, setSelected] = useState<Incident | null>(null),
    pending = reports.filter((r) =>
      ["PENDING", "ESCALATED"].includes(r.status),
    ),
    completed = reports.filter((r) => r.status === "COMPLETED");
  useEffect(() => {
    if (!selected && pending[0]) setSelected(pending[0]);
  }, [reports]);
  return (
    <div className="content">
      <WelcomeBanner name={user.name} />
      <div className="headline">
        <div>
          <div className="live">
            <span />
            COORDINATOR OPERATIONS
          </div>
          <h2>
            {mapOnly ? "Live affected-area map" : "Disaster response center"}
          </h2>
          <p>
            Pending problems stay on the dashboard. A coordinator must approve
            or reject each problem before allocation.
          </p>
        </div>
        <span className="livebtn on">
          <Radio /> Realtime on
        </span>
      </div>
      <div className="metrics">
        <div>
          <span>PENDING PROBLEMS</span>
          <strong>{pending.length}</strong>
          <small className="danger">
            <i />
            Needs decision
          </small>
        </div>
        <div>
          <span>COMPLETED PROBLEMS</span>
          <strong>{completed.length}</strong>
          <small>
            <i />
            Closed
          </small>
        </div>
        <div>
          <span>CRITICAL</span>
          <strong>
            {pending.filter((r) => r.severity === "CRITICAL").length}
          </strong>
          <small className="danger">
            <i />
            Immediate
          </small>
        </div>
        <div>
          <span>RESOURCES</span>
          <strong>{resources.filter((r) => r.quantity > 0).length}</strong>
          <small>
            <i />
            Available stock
          </small>
        </div>
      </div>
      <div className="grid">
        <div className="panel map-panel">
          <div className="panelhead">
            <div>
              <span className="eyebrow">REAL-TIME MAP</span>
              <h3>Pending and escalated problems</h3>
            </div>
          </div>
          <div className="real-map">
            <RealMap
  reports={reports.filter((r) => r.status !== "COMPLETED" && r.status !== "REJECTED")}
  onSelect={setSelected}
/>
          </div>
        </div>
        <div className="panel problem-column">
          <div className="panelhead">
            <div>
              <span className="eyebrow">PENDING REVIEW</span>
              <h3>Approve or reject</h3>
            </div>
          </div>
          <div className="problem-scroll">
            {pending.length ? (
              pending.map((r) => (
                <ReviewCard key={r.id} report={r} refresh={refresh} />
              ))
            ) : (
              <Empty
                title="No pending problems"
                text="New field reports will appear here."
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
function ReviewCard({
  report,
  refresh,
}: {
  report: Incident;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [reason, setReason] = useState("");

  async function act(decision: string) {
    if (busy) return;

    const rejectionReason = reason.trim();
    if (decision === "reject" && !rejectionReason) return;

    setBusy(true);
    try {
      await api(`/reports/${report.id}/review`, {
        method: "PUT",
        body: JSON.stringify({
          decision,
          rejection_reason: decision === "reject" ? rejectionReason : "",
        }),
      });
      setShowReject(false);
      setReason("");
      refresh();
    } catch (e: any) {
      console.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="review-card">
      <ProblemCard report={report} />

      {(report.status === "PENDING" || report.status === "ESCALATED") && (
        <div className="review-actions">
          <button
            className="primary"
            disabled={busy}
            onClick={() => act("approve")}
          >
            <Check /> {busy ? "Approving..." : "Approve"}
          </button>
          <button
            className="danger-outline"
            disabled={busy}
            onClick={() => {
              setReason("");
              setShowReject(true);
            }}
          >
            <X /> Reject
          </button>
        </div>
      )}

      {showReject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.7)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              width: "min(460px, 100%)",
              padding: 24,
              borderRadius: 14,
              background: "var(--panel)",
              color: "var(--text)",
              border: "1px solid var(--border)",
            }}
          >
            <h3 id="reject-title">Reject report</h3>
            <p>Please enter a reason for rejecting this report.</p>
            <textarea
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter rejection reason..."
              rows={4}
              style={{
                boxSizing: "border-box",
                width: "100%",
                padding: 12,
                borderRadius: 9,
                border: "1px solid var(--border)",
                background: "var(--panel2)",
                color: "var(--text)",
                resize: "vertical",
              }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 16,
              }}
            >
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setShowReject(false);
                  setReason("");
                }}
              >
                Cancel
              </button>
              <button
                className="danger-outline"
                disabled={busy || !reason.trim()}
                onClick={() => act("reject")}
              >
                {busy ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}

      {report.status === "ESCALATED" && (
        <div className="auto-note">
          <AlertTriangle />
          <div>
            <b>Escalated for resources</b>
            <small>
              This coordinator can review it again after reassignment.
            </small>
          </div>
        </div>
      )}

      {report.status === "APPROVED" && (
        <AllocationPreview report={report} refresh={refresh} />
      )}
    </div>
  );
}

function AllocationPreview({
  report,
  refresh,
}: {
  report: any;
  refresh: () => void;
}) {
  const plan =
    typeof report.allocation === "string"
      ? JSON.parse(report.allocation)
      : report.allocation;

  const [busy, setBusy] = useState(false);

  async function distribute() {
    if (busy) return;

    setBusy(true);

    try {
      await api(`/reports/${report.id}/complete`, {
        method: "POST",
        body: JSON.stringify({
          note: "Resources distributed by coordinator.",
        }),
      });

      refresh();
    } catch (e: any) {
      console.error(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="allocation-preview">
      <b>Resource check: {report.resource_status}</b>

      {Object.entries(plan || {}).map(([k, v]: any) => (
        <span key={k}>
          {k}: {v.covered}/{v.required} covered · shortage {v.shortage}
        </span>
      ))}

      {report.status === "APPROVED" && (
        <button
          className="secondary"
          disabled={busy}
          onClick={distribute}
        >
          <PackageCheck />
          {busy ? "Distributing..." : "Distribute & Complete"}
        </button>
      )}
    </div>
  );
}

function CompletedProblems({ reports }: { reports: Incident[] }) {
  const done = reports.filter((r) =>
    ["COMPLETED", "REJECTED"].includes(r.status),
  );
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">COMPLETED PROBLEMS</span>
        <h2>Completion history</h2>
        <p>
          Approved work that was distributed and rejected cases are kept here.
          Completed records are locked.
        </p>
      </div>
      <div className="problem-grid">
        {done.length ? (
          done.map((r) => <ProblemCard key={r.id} report={r} />)
        ) : (
          <Empty
            title="No completed problems"
            text="Approved allocations will appear here after distribution."
          />
        )}
      </div>
    </div>
  );
}
function RejectedProblems({ reports }: { reports: Incident[] }) {
  const rejected = reports
    .filter((r) => r.status === "REJECTED")
    .sort(
      (a, b) =>
        new Date(b.reviewed_at || b.time).getTime() -
        new Date(a.reviewed_at || a.time).getTime(),
    );

  return (
    <div className="content">
      <div className="headline">
        <span className="eyebrow">COORDINATOR RECORDS</span>
        <h2>Rejected Problems</h2>
        <p>Reports rejected by the coordinator, with reasons recorded.</p>
      </div>

      {rejected.length ? (
        <div className="problem-list">
          {rejected.map((r) => (
            <div className="problem-card" key={r.id}>
              <div className="problem-top">
                <span className="eyebrow">REJECTED</span>
                <small>
                  {r.reviewed_at || r.time
                    ? new Date(r.reviewed_at || r.time).toLocaleString()
                    : "Date unavailable"}
                </small>
              </div>
              <h3>{r.area}</h3>
              <p>
                <b>Severity:</b> {r.severity}
              </p>
              <p>
                <b>Reason for rejection:</b>{" "}
                {r.rejection_reason?.trim() || "No reason recorded"}
              </p>
              <p>
                <b>Report ID:</b> {r.id}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No rejected problems"
          text="Rejected reports will appear here with their reasons."
        />
      )}
    </div>
  );
}
function ReportsBoard({
  reports,
  review,
}: {
  reports: Incident[];
  review?: boolean;
}) {
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">FIELD REPORTS</span>
        <h2>All problem records</h2>
      </div>
      <div className="problem-grid">
        {reports.map((r) => (
          <ProblemCard key={r.id} report={r} />
        ))}
      </div>
    </div>
  );
}
function Resources({
  resources,
  refresh,
}: {
  resources: Resource[];
  refresh: () => void;
}) {
  const [edit, setEdit] = useState<Resource | null>(null);
  const [form, setForm] = useState({
    category: "",
    item_name: "",
    quantity: "",
    unit: "",
    location: "",
  });
  const [teamSize, setTeamSize] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (edit) {
      setForm({
        category: edit.category,
        item_name: edit.item_name,
        quantity: String(edit.quantity),
        unit: edit.unit,
        location: edit.location,
      });

      const match = edit.item_name.match(/(\d+)\s*members\/team/i);
      setTeamSize(match ? match[1] : "");
    }
  }, [edit]);

  function categoryChange(category: string) {
    if (category === "Food") {
      setForm({
        category,
        item_name: "1 kg Food Packets",
        quantity: "",
        unit: "packets",
        location: "",
      });
      setTeamSize("");
    } else if (category === "Water") {
      setForm({
        category,
        item_name: "Drinking Water",
        quantity: "",
        unit: "litres",
        location: "",
      });
      setTeamSize("");
    } else if (category === "Medical Team") {
      setForm({
        category,
        item_name: "Medical Team",
        quantity: "",
        unit: "teams",
        location: "",
      });
      setTeamSize("");
    } else {
      setForm({
        category,
        item_name: "",
        quantity: "",
        unit: "units",
        location: "",
      });
      setTeamSize("");
    }

    setErr("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");

    if (!form.category) {
      setErr("Please select a resource category.");
      return;
    }

    if (!form.quantity || Number(form.quantity) <= 0) {
      setErr("Please enter a quantity greater than 0.");
      return;
    }

    if (!form.location.trim()) {
      setErr("Please enter the resource location.");
      return;
    }

    if (form.category === "Medical Team") {
      if (!teamSize || Number(teamSize) <= 0) {
        setErr("Please enter the medical team size.");
        return;
      }
    }

    try {
      let itemName = form.item_name;
      let unit = form.unit;

      if (form.category === "Food") {
        itemName = "1 kg Food Packets";
        unit = "packets";
      } else if (form.category === "Water") {
        itemName = "Drinking Water";
        unit = "litres";
      } else if (form.category === "Medical Team") {
        itemName = `Medical Team (${teamSize} members/team)`;
        unit = "teams";
      }

      const body = {
        category: form.category,
        item_name: itemName,
        quantity: Number(form.quantity),
        unit,
        location: form.location.trim(),
      };

      if (edit) {
        await api(`/resources/${edit.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      } else {
        await api("/resources", {
          method: "POST",
          body: JSON.stringify(body),
        });
      }

      setEdit(null);
      setTeamSize("");
      setForm({
        category: "",
        item_name: "",
        quantity: "",
        unit: "",
        location: "",
      });

      refresh();
    } catch (e: any) {
      setErr(e.message || "Failed to save resource.");
    }
  }

  async function del(id: number) {
    if (!confirm("Delete this resource?")) return;

    try {
      await api(`/resources/${id}`, {
        method: "DELETE",
      });
      refresh();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const cats = [
    "Food",
    "Water",
    "Medical Team",
    "Medical Supplies",
    "Shelter",
    "Transport",
    "Other",
  ];

  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">COORDINATOR RESOURCE PAGE</span>
        <h2>{edit ? "Edit resource" : "Manually enter resources"}</h2>
        <p>
          Select a resource type and enter the available quantity and location.
        </p>
      </div>

      <div className="resource-layout">
        <form className="reportform" onSubmit={save}>
          <label>
            Resource Category
            <select
              required
              value={form.category}
              onChange={(e) => categoryChange(e.target.value)}
            >
              <option value="">Select resource category</option>
              {cats.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>

          {form.category === "Food" && (
            <>
              <label>
                Number of 1 kg packets
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Enter number of packets"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                />
              </label>

              <label>
                Location
                <input
                  required
                  placeholder="Enter food storage location"
                  value={form.location}
                  onChange={(e) =>
                    setForm({ ...form, location: e.target.value })
                  }
                />
              </label>
            </>
          )}

          {form.category === "Water" && (
            <>
              <label>
                Water quantity (litres)
                <input
                  required
                  type="number"
                  min="1"
                  step="0.1"
                  placeholder="Enter litres"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                />
              </label>

              <label>
                Location
                <input
                  required
                  placeholder="Enter water storage location"
                  value={form.location}
                  onChange={(e) =>
                    setForm({ ...form, location: e.target.value })
                  }
                />
              </label>
            </>
          )}

          {form.category === "Medical Team" && (
            <>
              <label>
                Number of medical teams
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Enter number of teams"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                />
              </label>

              <label>
                Team size (members per team)
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Enter team size"
                  value={teamSize}
                  onChange={(e) => setTeamSize(e.target.value)}
                />
              </label>

              <label>
                Location
                <input
                  required
                  placeholder="Enter medical team location"
                  value={form.location}
                  onChange={(e) =>
                    setForm({ ...form, location: e.target.value })
                  }
                />
              </label>
            </>
          )}

          {form.category &&
            !["Food", "Water", "Medical Team"].includes(form.category) && (
              <>
                <label>
                  Resource name
                  <input
                    required
                    placeholder="Enter resource name"
                    value={form.item_name}
                    onChange={(e) =>
                      setForm({ ...form, item_name: e.target.value })
                    }
                  />
                </label>

                <label>
                  Quantity
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.quantity}
                    onChange={(e) =>
                      setForm({ ...form, quantity: e.target.value })
                    }
                  />
                </label>

                <label>
                  Location
                  <input
                    required
                    placeholder="Enter location"
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                  />
                </label>
              </>
            )}

          {err && <TimedMessage message={err} type="error" />}

          <div className="form-actions">
            <button
              className="primary"
              type="submit"
              disabled={!form.category}
            >
              {edit ? "Save changes" : "Add resource"} <PackageCheck />
            </button>

            {edit && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEdit(null);
                  setTeamSize("");
                  setForm({
                    category: "",
                    item_name: "",
                    quantity: "",
                    unit: "",
                    location: "",
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="resource-list">
          {resources.map((r) => (
            <div className="resource-card" key={r.id}>
              <span className="resource-icon">
                <Boxes />
              </span>

              <div>
                <b>{r.item_name}</b>
                <small>
                  {r.category} · {r.location}
                </small>
              </div>

              <strong>
                {r.quantity} {r.unit}
              </strong>

              <div className="row-actions">
                <button
                  className="secondary"
                  onClick={() => setEdit(r)}
                >
                  <Edit3 />
                </button>

                <button
                  className="danger-btn"
                  onClick={() => del(r.id)}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Allocation({
  reports,
  resources,
  refresh,
}: {
  reports: Incident[];
  resources: Resource[];
  refresh: () => void;
}) {
  const approved = reports
    .filter((r) => r.status === "APPROVED")
    .sort((a, b) => b.score - a.score);
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ALLOCATION</span>
        <h2>Emergency allocation workspace</h2>
        <p>
          Critical and high priority approved problems are handled first.
          Distribution consumes stock so the next decision uses the remaining
          resources.
        </p>
      </div>
      <div className="allocation-grid">
        {approved.length ? (
          approved.map((r) => (
            <ReviewCard key={r.id} report={r} refresh={refresh} />
          ))
        ) : (
          <Empty
            title="Nothing ready for allocation"
            text="Approve a pending problem first. If resources are insufficient, it will be escalated to another coordinator."
          />
        )}
      </div>
    </div>
  );
}
function Analytics({ reports }: { reports: Incident[] }) {
  const max = Math.max(1, ...reports.map((r) => r.score));
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ANALYTICS</span>
        <h2>Operational analytics</h2>
        <p>Explainable priority scores by affected area.</p>
      </div>
      <div className="chart-card">
        <h3>Need score</h3>
        <div className="bar-chart">
          {reports.map((r) => (
            <div className="bar-row" key={r.id}>
              <span>{r.area}</span>
              <div>
                <i style={{ width: `${(r.score / max) * 100}%` }} />
              </div>
              <b>{r.score}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Messages() {
  const [items, setItems] = useState<any[]>([]),
    [body, setBody] = useState(""),
    [err, setErr] = useState("");
  const load = () => api("/messages").then(setItems).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, []);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      await api("/messages", {
        method: "POST",
        body: JSON.stringify({ recipient_id: 0, recipient_role: "Admin", body: body.trim() }),
      });
      setBody("");
      setErr("");
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">MESSAGES</span>
        <h2>Operational messages</h2>
        <p>Your private conversation with Admin. Messages remain saved in your account.</p>
      </div>
      {err && <TimedMessage message={err} type="error" />}
      <div className="message-list">
        {items.map((m) => (
          <div className="message" key={m.id}>
            <small>{m.sender_username || m.sender_role} · {new Date(m.created_at).toLocaleString()}</small>
            <p>{m.body}</p>
          </div>
        ))}
        {!items.length && <p className="muted">No messages yet.</p>}
      </div>
      <form className="message-compose" onSubmit={send}>
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…" maxLength={2000} />
        <button className="primary" type="submit" aria-label="Send message"><Send /></button>
      </form>
    </div>
  );
}
function Profile({ user }: { user: User }) {
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">PROFILE</span>
        <h2>{user.name}</h2>
        <p>Account information.</p>
      </div>
      <div className="profile-card">
        <div className="profile-avatar">
          <CircleUserRound />
        </div>
        <div className="profile-grid">
          <label>
            Username
            <input value={user.username} disabled />
          </label>
          <label>
            Role
            <input value={user.role} disabled />
          </label>
          <label>
            Email
            <input value={user.email} disabled />
          </label>
          <label>
            Mobile
            <input value={user.phone} disabled />
          </label>
        </div>
      </div>
    </div>
  );
}
function WelcomeBanner({ name }: { name: string }) {
  return (
    <div className="welcome-banner">
      <div>
        <span className="eyebrow">WELCOME</span>
        <h3>Welcome {name}</h3>
        <p>Your DisasterRelief workspace is ready.</p>
      </div>
    </div>
  );
}
function Admin({
  page,
  user,
  refresh,
}: {
  page: string;
  user: User;
  refresh: () => void;
}) {
  const [reports, setReports] = useState<Incident[]>([]);

  useEffect(() => {
    const loadReports = () => {
      api("/admin/coordinator-data").then((d: any) => d.reports || [])
        .then(setReports)
        .catch(() => {});
    };

    loadReports();

    const timer = setInterval(loadReports, 5000);

    return () => clearInterval(timer);
  }, [refresh]);

  if (page === "Profile") return <AdminProfile user={user} />;
  if (page === "Users") return <AdminUsers refresh={refresh} />;
  if (page === "Messages") return <AdminMessages />;
  if (page === "Coordinator Workspace")
    return <AdminCoordinator refresh={refresh} />;
  if (page === "Real-Time Data")
    return <RealTimeData reports={reports} user={user} />;
  if (page === "Resources") return <AdminResources />;
  if (page === "Audit Logs") return <AuditLogs />;
  if (page === "Roles & Permissions") return <Roles />;
  return <AdminOverview page={page} />;
}
function AdminProfile({ user }: { user: User }) {
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ADMIN PROFILE</span>
        <h2>{user.username}</h2>
        <p>
          Administrator identity is protected. Passwords are never displayed or
          editable here.
        </p>
      </div>
      <div className="profile-card">
        <div className="profile-avatar">
          <LockKeyhole />
        </div>
        <div className="profile-grid">
          <label>
            Username
            <input value={user.username} disabled />
          </label>
          <label>
            Role
            <input value="Admin" disabled />
          </label>
          <label>
            Email
            <input value={user.email || "Configured on server"} disabled />
          </label>
          <label>
            Mobile
            <input value="Hidden" disabled />
          </label>
        </div>
      </div>
    </div>
  );
}
function AdminOverview({ page }: { page: string }) {
  const [s, setS] = useState<any>();
  useEffect(() => {
    api("/admin/summary")
      .then(setS)
      .catch(() => {});
  }, []);
  return (
    <div className="content">
      <WelcomeBanner name="Admin" />
      <div className="headline">
        <div>
          <div className="live">
            <span />
            SYSTEM ADMINISTRATION
          </div>
          <h2>{page}</h2>
          <p>
            Administrator controls remain protected while the operational
            workflow is available in Coordinator Workspace.
          </p>
        </div>
      </div>
      <div className="metrics">
        <div>
          <span>ACTIVE USERS</span>
          <strong>{s?.total_users ?? 0}</strong>
        </div>
        <div>
          <span>FIELD WORKERS</span>
          <strong>{s?.field_workers ?? 0}</strong>
        </div>
        <div>
          <span>COORDINATORS</span>
          <strong>{s?.coordinators ?? 0}</strong>
        </div>
        <div>
          <span>PENDING / COMPLETED</span>
          <strong>
            {s ? `${s.reports_pending}/${s.reports_completed}` : "0/0"}
          </strong>
        </div>
      </div>
      <div className="adminpanel">
        <ShieldCheck />
        <div>
          <h3>Admin protected</h3>
          <p>
            The administrator credentials are configured on the server and are
            not stored as a normal user record.
          </p>
        </div>
      </div>
    </div>
  );
}
function AdminUsers({ refresh }: { refresh: () => void }) {
  const [users, setUsers] = useState<any[]>([]);
  const load = () =>
    api("/admin/users")
      .then(setUsers)
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  async function del(id: number) {
    if (!confirm("Delete this user and all their user-related records?"))
      return;
    await api(`/admin/users/${id}`, { method: "DELETE" });
    load();
    refresh();
  }
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ADMINISTRATION</span>
        <h2>Manage users</h2>
        <p>The Admin row is protected and cannot be changed.</p>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.username}</td>
                <td>{u.role}</td>
                <td>{u.active ? "Active" : "Removed"}</td>
                <td>
                  {u.role === "Admin" ? (
                    <span className="muted-note">Protected</span>
                  ) : (
                    <button className="danger-btn" onClick={() => del(u.id)}>
                      <Trash2 />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function AdminMessages() {
  const [users, setUsers] = useState<any[]>([]),
    [items, setItems] = useState<any[]>([]),
    [recipient, setRecipient] = useState(""),
    [body, setBody] = useState(""),
    [status, setStatus] = useState("");

  const loadMessages = () => api("/messages").then(setItems).catch((e) => setStatus(e.message));
  useEffect(() => {
    api("/admin/users").then(setUsers).catch((e) => setStatus(e.message));
    loadMessages();
    const timer = window.setInterval(loadMessages, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedUser = users.find((u) => String(u.id) === recipient);
  const thread = items.filter((m) => {
    const adminToUser = Number(m.sender_id) === 0 && Number(m.recipient_id) === Number(recipient);
    const userToAdmin = Number(m.sender_id) === Number(recipient) && Number(m.recipient_id) === 0;
    return Boolean(recipient) && (adminToUser || userToAdmin);
  });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!recipient || !body.trim()) return;
    try {
      await api("/messages", {
        method: "POST",
        body: JSON.stringify({ recipient_id: Number(recipient), body: body.trim() }),
      });
      setBody("");
      setStatus("Message sent and saved.");
      await loadMessages();
    } catch (e: any) {
      setStatus(e.message || "Unable to send message.");
    }
  }

  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ADMIN MESSAGING</span>
        <h2>Operational messages</h2>
        <p>Select a user to open the private conversation. Messages and replies remain saved.</p>
      </div>

      <div className="message-compose-card">
        <label>
          Conversation with
          <select value={recipient} onChange={(e) => { setRecipient(e.target.value); setStatus(""); }}>
            <option value="">Select user</option>
            {users.filter((u) => u.active && u.role !== "Admin").map((u) => (
              <option key={u.id} value={u.id}>{u.name} · {u.username} · {u.role}</option>
            ))}
          </select>
        </label>
      </div>

      {status && <TimedMessage message={status} type={status.toLowerCase().includes("unable") || status.toLowerCase().includes("error") ? "error" : "success"} />}

      {recipient ? (
        <>
          <div className="formhead" style={{ marginTop: 24 }}>
            <span className="eyebrow">PRIVATE CHAT</span>
            <h2>{selectedUser?.name || selectedUser?.username || "Selected user"}</h2>
            <p>Your conversation with {selectedUser?.username || "this user"}. Only Admin and this user can access it.</p>
          </div>
          <div className="message-list">
            {thread.map((m) => {
              const fromAdmin = Number(m.sender_id) === 0;
              return (
                <div className="message" key={m.id}>
                  <small><strong>{fromAdmin ? "Admin" : (m.sender_username || selectedUser?.username || "User")}</strong> · {new Date(m.created_at).toLocaleString()}</small>
                  <p>{m.body}</p>
                </div>
              );
            })}
            {!thread.length && <p className="muted">No messages in this conversation yet. Send the first message below.</p>}
          </div>
          <form className="message-compose" onSubmit={send}>
            <input value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Message ${selectedUser?.username || "user"}…`} maxLength={2000} />
            <button className="primary" type="submit" aria-label="Send message" disabled={!body.trim()}><Send /></button>
          </form>
        </>
      ) : (
        <p className="muted" style={{ marginTop: 20 }}>Choose a user above to view their conversation and send a message.</p>
      )}
    </div>
  );
}

function AdminCoordinator({ refresh }: { refresh: () => void }) {
  const [data, setData] = useState<any>({ reports: [], resources: [] });
  useEffect(() => {
    api("/admin/coordinator-data")
      .then(setData)
      .catch(() => {});
  }, [refresh]);
  const pending = (data.reports || []).filter((r: any) =>
    ["PENDING", "ESCALATED"].includes(r.status),
  );
  return (
    <div className="content">
      <div className="headline">
        <div>
          <div className="live">
            <span />
            ADMIN COORDINATOR MODE
          </div>
          <h2>Coordinator workspace</h2>
          <p>
            Admin can observe the same pending/completed workflow without
            changing the protected admin identity.
          </p>
        </div>
      </div>
      <div className="metrics">
        <div>
          <span>PENDING</span>
          <strong>{pending.length}</strong>
        </div>
        <div>
          <span>COMPLETED</span>
          <strong>
            {
              (data.reports || []).filter((r: any) => r.status === "COMPLETED")
                .length
            }
          </strong>
        </div>
        <div>
          <span>CRITICAL</span>
          <strong>
            {pending.filter((r: any) => r.severity === "CRITICAL").length}
          </strong>
        </div>
        <div>
          <span>RESOURCES</span>
          <strong>
            {(data.resources || []).filter((r: any) => r.quantity > 0).length}
          </strong>
        </div>
      </div>
      <div className="panel">
        <div className="panelhead">
          <div>
            <span className="eyebrow">PENDING PROBLEMS</span>
            <h3>Read-only operational view</h3>
          </div>
        </div>
        <div className="problem-grid">
          {pending.map((r: any) => (
            <ProblemCard key={r.id} report={r} />
          ))}
        </div>
      </div>
    </div>
  );
}
function AdminResources() {
  const [d, setD] = useState<any>();
  useEffect(() => {
    api("/admin/coordinator-data")
      .then(setD)
      .catch(() => {});
  }, []);
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ADMIN RESOURCE VIEW</span>
        <h2>All resources</h2>
      </div>
      <div className="resource-list">
        {(d?.resources || []).map((r: any) => (
          <div className="resource-card" key={r.id}>
            <span className="resource-icon">
              <Boxes />
            </span>
            <div>
              <b>{r.item_name}</b>
              <small>
                {r.category} · {r.location}
              </small>
            </div>
            <strong>
              {r.quantity} {r.unit}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}
function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    api("/admin/audit-logs")
      .then(setLogs)
      .catch(() => {});
  }, []);
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">AUDIT LOGS</span>
        <h2>Audit history</h2>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Username</th>
              <th>Type</th>
              <th>Action</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l, i) => (
              <tr key={i}>
                <td>{l.actor_username}</td>
                <td>{l.actor_role}</td>
                <td>{l.action}</td>
                <td>{l.created_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function Roles() {
  return (
    <div className="content">
      <div className="formhead">
        <span className="eyebrow">ROLES & PERMISSIONS</span>
        <h2>Role control</h2>
      </div>
      <div className="role-grid">
        <div>
          <ShieldCheck />
          <h3>Admin</h3>
          <p>Protected identity and system governance.</p>
        </div>
        <div>
          <Activity />
          <h3>Coordinator</h3>
          <p>
            Approve/reject reports, check resources and distribute approved
            allocations.
          </p>
        </div>
        <div>
          <MapPinned />
          <h3>Field Worker</h3>
          <p>Submit GPS-verified disaster reports.</p>
        </div>
      </div>
    </div>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="content">
      <div className="panel emptyPage">
        <Activity />
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
    </div>
  );
}
rootRender();
function rootRender() {
  createRoot(document.getElementById("root")!).render(<App />);
}
