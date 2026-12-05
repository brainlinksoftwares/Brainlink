import { useLayoutEffect } from "react";
import { Routes, Route, Navigate, NavLink } from "react-router-dom";
import { LogOut, Award, Users, Loader2, ShieldAlert, RotateCw, Settings } from "lucide-react";
import { AuthProvider, useAuth } from "./auth";
import CertificatesPage from "./pages/CertificatesPage";
import AccessPage from "./pages/AccessPage";
import SettingsPage from "./pages/SettingsPage";
import { GoogleIcon } from "./components/GoogleIcon";
import logo from "../assets/logo/logo.png";
import "./studio.css";

/**
 * Brainlink Studio — internship certificate portal.
 * Mounted at "/" on studio.brainlink.in and at "/studio" on the main site.
 */
export default function StudioApp({ basePath = "/studio" }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", "brainlink-noir");
    root.style.background = "#05090A";
    document.title = "Brainlink Studio — Certificates";
  }, []);

  return (
    <AuthProvider>
      <div className="site-backdrop" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="grid-veil" />
      </div>
      <Gate basePath={basePath.replace(/\/$/, "")} />
    </AuthProvider>
  );
}

function Gate({ basePath }) {
  const a = useAuth();

  if (a.status === "loading" || a.status === "checking") {
    return (
      <Centered>
        <Loader2 size={22} className="st-spin" aria-hidden="true" />
        <p className="st-muted">{a.status === "checking" ? "Checking access…" : "Loading…"}</p>
      </Centered>
    );
  }

  if (a.status === "signed-out") {
    return (
      <Centered>
        <Brand />
        <h1 className="st-title">Brainlink Studio</h1>
        <p className="st-muted" style={{ marginBottom: 28 }}>Internship certificate portal. Authorized team members only.</p>
        <button className="st-google" onClick={a.signIn}>
          <GoogleIcon /> Continue with Google
        </button>
        {a.message && <p className="st-error" role="alert">{a.message}</p>}
      </Centered>
    );
  }

  if (a.status === "denied" || a.status === "error") {
    return (
      <Centered>
        <ShieldAlert size={32} style={{ color: a.status === "denied" ? "var(--danger)" : "var(--warning)" }} aria-hidden="true" />
        <h1 className="st-title">{a.status === "denied" ? "Access not granted" : "Couldn't check access"}</h1>
        <p className="st-muted" style={{ marginBottom: 24 }}>
          {a.message}
          {a.status === "denied" && <><br />Ask a Brainlink Studio owner to add this email.</>}
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {a.status === "error" && <button className="btn btn-primary" onClick={a.retry}><RotateCw size={15} /> Try again</button>}
          <button className="btn btn-outline btn-primary" onClick={a.signOut}><LogOut size={15} /> Use another account</button>
        </div>
      </Centered>
    );
  }

  const to = (p) => `${basePath}${p}` || "/";
  return (
    <div className="st-shell">
      <header className="st-header">
        <div className="st-header-inner">
          <NavLink to={to("/")} className="st-brand" aria-label="Brainlink Studio home">
            <span className="brand-mark" style={{ width: 38, height: 38 }}><img src={logo} alt="" style={{ width: 26, height: 26 }} /></span>
            <span>Studio</span>
          </NavLink>
          <nav className="st-nav" aria-label="Studio">
            <NavLink end to={to("/")} className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}><Award size={15} /> Certificates</NavLink>
            {a.isOwner && <NavLink to={to("/access")} className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}><Users size={15} /> Access</NavLink>}
            {a.isOwner && <NavLink to={to("/settings")} className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}><Settings size={15} /> Settings</NavLink>}
          </nav>
          <div className="st-user">
            {a.firebaseUser?.photoURL && <img src={a.firebaseUser.photoURL} alt="" referrerPolicy="no-referrer" />}
            <span className="st-user-email" title={a.user.email}>{a.user.email}</span>
            <span className={`st-role st-role-${a.user.role}`}>{a.user.role}</span>
            <button className="icon-btn" onClick={a.signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
          </div>
        </div>
      </header>
      <main className="st-main">
        <Routes>
          <Route index element={<CertificatesPage />} />
          <Route path="access" element={a.isOwner ? <AccessPage /> : <Navigate to={to("/")} replace />} />
          <Route path="settings" element={a.isOwner ? <SettingsPage /> : <Navigate to={to("/")} replace />} />
          <Route path="*" element={<Navigate to={to("/")} replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <span className="brand-mark" style={{ width: 64, height: 64, borderRadius: 18, marginBottom: 20 }}>
      <img src={logo} alt="Brainlink Softwares" style={{ width: 44, height: 44 }} />
    </span>
  );
}

function Centered({ children }) {
  return (
    <div className="st-center">
      <div className="glass-panel st-center-card">{children}</div>
    </div>
  );
}
