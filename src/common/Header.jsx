import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, ArrowRight } from "lucide-react";
import logo from "../assets/logo/logo.png";
import "../index.css";

const navLinks = [
  { label: "Home", to: "/" },
  { label: "Services", to: "/services" },
  { label: "Work", to: "/work" },
  { label: "About", to: "/about" },
  { label: "Careers", to: "/careers" },
  { label: "Insights", to: "/blog" },
  { label: "Contact", to: "/contact" },
];

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const menuBtnRef = useRef(null);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 8);
    fn();
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Nested routes (e.g. /blog/:slug) keep their parent tab highlighted.
  const isActive = (to) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`));

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
        <div className="site-header-inner">
          <nav aria-label="Primary" className="navbar" style={{ padding: "6px 10px 6px 14px", minHeight: 60 }}>
            <div className="navbar-start" style={{ width: "auto", flex: 1 }}>
              <Link to="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
                <span className="brand-mark">
                  <img src={logo} alt="" style={{ height: 24, width: 24, objectFit: "contain" }} />
                </span>
                <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "1.05rem", color: "var(--text)", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
                  Brainlink <span className="text-gradient">Softwares</span>
                </span>
              </Link>
            </div>

            <div className="navbar-center desktop-nav">
              <ul className="menu menu-horizontal nav-list">
                {navLinks.map((l) => (
                  <li key={l.label}>
                    <Link
                      to={l.to}
                      className={isActive(l.to) ? "nav-link is-active" : "nav-link"}
                      aria-current={isActive(l.to) ? "page" : undefined}
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="navbar-end" style={{ width: "auto", flex: 1, gap: 8 }}>
              <Link to="/contact" className="btn btn-primary btn-sm cta-desktop-only" style={{ height: 40, minHeight: 40, padding: "0 18px", borderRadius: 12 }}>
                Start a Project <ArrowRight size={14} aria-hidden="true" />
              </Link>

              <button
                ref={menuBtnRef}
                onClick={() => setOpen((o) => !o)}
                className="mobile-nav-btn icon-btn"
                aria-label={open ? "Close menu" : "Open menu"}
                aria-expanded={open}
                aria-controls="mobile-menu"
              >
                {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            </div>
          </nav>

          {/* Mobile menu */}
          <div
            id="mobile-menu"
            className="mobile-nav-btn"
            style={{
              maxHeight: open ? 640 : 0,
              overflow: "hidden",
              transition: "max-height 0.3s ease",
              borderTop: open ? "1px solid var(--border)" : "none",
              flexDirection: "column",
            }}
          >
            <ul className="menu" style={{ padding: "12px 12px 4px", width: "100%" }}>
              {navLinks.map((l) => (
                <li key={l.label}>
                  <Link
                    to={l.to}
                    onClick={() => setOpen(false)}
                    className={isActive(l.to) ? "mobile-nav-link is-active" : "mobile-nav-link"}
                    aria-current={isActive(l.to) ? "page" : undefined}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div style={{ padding: "8px 16px 16px" }}>
              <Link to="/contact" onClick={() => setOpen(false)} className="btn btn-primary btn-block">
                Start a Project <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div style={{ height: 80 }} />
    </>
  );
}
