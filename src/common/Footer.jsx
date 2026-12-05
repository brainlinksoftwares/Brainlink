import React from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, MapPin, ArrowUp } from "lucide-react";
import { LinkedInIcon, InstagramIcon, XIcon, WhatsAppIcon } from "../components/icons/BrandIcons";
import { siteConfig } from "../data/siteConfig";
import logo from "../assets/logo/logo.png";
import "../index.css";

const linkGroups = [
  {
    title: "Explore",
    links: [
      { l: "Home", h: "/" },
      { l: "Services", h: "/services" },
      { l: "Work", h: "/work" },
      { l: "Insights", h: "/blog" },
    ],
  },
  {
    title: "Company",
    links: [
      { l: "About", h: "/about" },
      { l: "Careers", h: "/careers" },
      { l: "Contact", h: "/contact" },
    ],
  },
];

const headingStyle = {
  fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "0.78rem", color: "var(--text)",
  textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 18,
};

const legalLinks = [
  { l: "Verify Certificate", h: "/verify-certificate" },
  { l: "Privacy Policy", h: "/privacy-policy" },
  { l: "Terms & Conditions", h: "/terms" },
];

const socials = [
  { Icon: LinkedInIcon, href: siteConfig.social.linkedin, label: "LinkedIn" },
  { Icon: InstagramIcon, href: siteConfig.social.instagram, label: "Instagram" },
  { Icon: XIcon, href: siteConfig.social.x, label: "X (Twitter)" },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.015), rgba(45,212,191,0.04))", borderTop: "1px solid var(--glass-border)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", overflow: "hidden" }}>
      <div className="container" style={{ padding: "64px 24px 32px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.6fr 0.8fr 0.8fr 1.3fr", gap: 40, marginBottom: 48 }} className="footer-cols">

          <div className="footer-brand">
            <Link to="/" style={{ display: "inline-flex", alignItems: "center", gap: 9, textDecoration: "none", marginBottom: 16 }}>
              <span className="brand-mark"><img src={logo} alt="" style={{ height: 22, width: 22, objectFit: "contain" }} /></span>
              <span style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "0.95rem", color: "var(--text)" }}>
                Brainlink <span className="text-gradient">Softwares</span>
              </span>
            </Link>
            <p style={{ fontSize: "0.875rem", color: "var(--muted)", lineHeight: 1.7, maxWidth: 300, marginBottom: 24 }}>
              A software engineering and digital product studio designing and building scalable web, mobile and SaaS
              solutions for startups and growing businesses.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              {socials.map(({ Icon, href, label }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="btn btn-ghost btn-square btn-sm"
                  style={{ border: "1px solid var(--glass-border)", background: "var(--bg-card)", color: "var(--muted)", borderRadius: 10 }}
                >
                  <Icon width={15} height={15} />
                </a>
              ))}
            </div>
          </div>

          {linkGroups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h4 style={headingStyle}>{group.title}</h4>
              <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 12, padding: 0, margin: 0 }}>
                {group.links.map((item) => (
                  <li key={item.l}>
                    <Link to={item.h} className="footer-link">{item.l}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="footer-contact">
            <h4 style={headingStyle}>Contact</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <a
                href={`mailto:${siteConfig.email}`}
                style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: "0.875rem", color: "var(--muted)", textDecoration: "none", lineHeight: 1.5, transition: "color 0.15s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--accent)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--muted)")}
              >
                <Mail size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" /> {siteConfig.email}
              </a>
              <a
                href={siteConfig.phoneHref}
                style={{ display: "flex", gap: 10, alignItems: "center", fontSize: "0.875rem", color: "var(--muted)", textDecoration: "none", transition: "color 0.15s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--accent)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--muted)")}
              >
                <Phone size={15} aria-hidden="true" /> {siteConfig.phone}
              </a>
              <a
                href={siteConfig.whatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: "flex", gap: 10, alignItems: "center", fontSize: "0.875rem", color: "var(--green-h)", textDecoration: "none" }}
              >
                <WhatsAppIcon width={15} height={15} /> WhatsApp Us
              </a>
              {siteConfig.offices.map((office) => (
                <div key={office.label} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: "0.8rem", color: "var(--muted2)", lineHeight: 1.55 }}>
                  <MapPin size={15} style={{ flexShrink: 0, marginTop: 2, color: "var(--accent)" }} aria-hidden="true" />
                  <address style={{ fontStyle: "normal" }}>
                    <span style={{ display: "block", fontWeight: 700, color: "var(--muted)", fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>{office.label}</span>
                    {office.address}
                  </address>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ height: 1, background: "var(--border)", marginBottom: 24 }} />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p style={{ fontSize: "0.8rem", color: "var(--muted2)" }}>
              © 2025–{year} Brainlink Softwares. All rights reserved.
            </p>
            <p style={{ fontSize: "0.7rem", color: "var(--muted2)" }}>
              MSME UDYAM: {siteConfig.msmeUdyam}
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            {legalLinks.map((item) => (
              <Link
                key={item.l}
                to={item.h}
                style={{ fontSize: "0.8rem", color: "var(--muted2)", textDecoration: "none" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--muted2)")}
              >
                {item.l}
              </Link>
            ))}
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              style={{
                display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
                color: "var(--muted2)", fontSize: "0.8rem", cursor: "pointer", padding: 0, fontFamily: "var(--font-body)",
              }}
            >
              Back to top <ArrowUp size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="footer-wordmark" aria-hidden="true">BRAINLINK</div>

      <style>{`
        .footer-link {
          display: inline-flex; align-items: center; gap: 6px;
          font-size: 0.875rem; color: var(--muted); text-decoration: none;
          transition: color 0.15s ease, transform 0.15s ease;
        }
        .footer-link:hover { color: var(--accent); transform: translateX(3px); }
        @media (max-width: 1024px) {
          .footer-cols { grid-template-columns: 1fr 1fr 1fr !important; }
          .footer-brand { grid-column: 1 / -1; }
        }
        @media (max-width: 900px) {
          .footer-cols { grid-template-columns: 1fr 1fr !important; gap: 32px !important; }
          .footer-contact { grid-column: 1 / -1; }
        }
      `}</style>
    </footer>
  );
}
