import { Link } from "react-router-dom";
import { ArrowRight, Phone, BadgeCheck, MapPin, Layers } from "lucide-react";
import Layout from "../common/Layout";
import SEO, { organizationSchema } from "../components/SEO";
import HeroVisual from "../components/HeroVisual";
import SectionHeading from "../components/SectionHeading";
import ServiceCard from "../components/ServiceCard";
import ProcessSteps from "../components/ProcessSteps";
import TechStack from "../components/TechStack";
import Reveal, { StaggerGroup, StaggerItem } from "../components/Reveal";
import { WhatsAppIcon } from "../components/icons/BrandIcons";
import { homeServices } from "../data/services";
import { processSteps } from "../data/process";
import { techModules } from "../data/techStack";
import { whyBrainlink } from "../data/values";
import { internshipHighlights } from "../data/careers";
import { siteConfig } from "../data/siteConfig";
import pageMeta from "../data/pageMeta.json";

const meta = pageMeta["/"];

export default function Index() {
  return (
    <Layout>
      <SEO
        title={meta.title}
        description={meta.description}
        path="/"
        jsonLd={organizationSchema}
      />

      {/* ── 1. HERO ──────────────────────────────────────────── */}
      <section style={{ padding: "104px 24px 112px", position: "relative" }}>
        <div className="container hero-grid" style={{ display: "grid", gridTemplateColumns: "1.05fr 0.95fr", gap: 56, alignItems: "center" }}>
          <Reveal>
            <span className="eyebrow">Software Engineering & Digital Product Studio</span>
            <h1
              style={{
                fontSize: "clamp(3.25rem, 6vw, 6rem)",
                fontWeight: 700,
                color: "var(--text)",
                lineHeight: 1.06,
                marginBottom: 22,
                letterSpacing: "-0.02em",
              }}
            >
              Digital Products Built For <span className="text-gradient">Real Business Growth.</span>
            </h1>
            <p style={{ fontSize: "1.1rem", color: "var(--muted)", lineHeight: 1.7, marginBottom: 32, maxWidth: 520 }}>
              Brainlink Softwares helps businesses and ambitious founders build scalable software, modern websites,
              mobile applications and digital platforms.
            </p>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 28 }}>
              <Link to="/contact" className="btn btn-primary" style={{ fontSize: "0.95rem", padding: "13px 26px" }}>
                Start A Project <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/work" className="btn btn-outline btn-primary" style={{ fontSize: "0.95rem", padding: "13px 26px" }}>
                View Our Work
              </Link>
            </div>
            <p style={{ fontSize: "0.85rem", color: "var(--muted2)" }}>
              Strategy, design, development and technical support under one roof.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
              <span className="trust-chip"><BadgeCheck size={14} style={{ color: "var(--accent)" }} aria-hidden="true" /> MSME Registered</span>
              <span className="trust-chip"><Layers size={14} style={{ color: "var(--blue)" }} aria-hidden="true" /> Web · Mobile · SaaS</span>
              <span className="trust-chip"><MapPin size={14} style={{ color: "var(--accent)" }} aria-hidden="true" /> Moradabad & Greater Noida</span>
            </div>
          </Reveal>

          <Reveal delay={0.1} className="hero-visual-wrap">
            <HeroVisual />
          </Reveal>
        </div>
      </section>

      {/* ── 2. SERVICES ───────────────────────────────────────── */}
      <section className="section" id="services">
        <div className="container">
          <SectionHeading
            label="What We Do"
            title="Services Built Around Your Product"
            subtitle="From a first working prototype to a fully scaled platform."
          />
          <StaggerGroup style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
            {homeServices.map((s) => (
              <StaggerItem key={s.id}>
                <ServiceCard service={s} />
              </StaggerItem>
            ))}
          </StaggerGroup>
          <div style={{ textAlign: "center", marginTop: 40 }}>
            <Link to="/services" className="btn btn-outline btn-primary" style={{ fontSize: "0.9rem" }}>
              View All Services <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── 3. HOW WE WORK ───────────────────────────────────── */}
      <section className="section band">
        <div className="container">
          <SectionHeading label="Our Process" title="How We Work" subtitle="A clear, proven process — so you always know what's happening next." />
          <ProcessSteps steps={processSteps} />
        </div>
      </section>

      {/* ── 4. WHY BRAINLINK SOFTWARES ───────────────────────── */}
      <section className="section">
        <div className="container">
          <SectionHeading label="Why Brainlink Softwares" title="What You Can Expect Working With Us" />
          <StaggerGroup style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
            {whyBrainlink.map((w, i) => (
              <StaggerItem key={w.title} className="card" style={{ height: "100%" }}>
                <span className="text-gradient" style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "0.85rem", letterSpacing: "0.08em", display: "block", marginBottom: 14 }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "1.15rem", color: "var(--text)", marginBottom: 8 }}>{w.title}</h3>
                <p style={{ fontSize: "0.9rem", color: "var(--muted)", lineHeight: 1.7 }}>{w.desc}</p>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* ── 5. TECHNOLOGY STACK ──────────────────────────────── */}
      <section className="section band">
        <div className="container">
          <SectionHeading
            label="Our Stack"
            title="Technologies We Build With"
            subtitle="Tools we run in production every day — not a wish list."
          />
          <TechStack modules={techModules} />
        </div>
      </section>

      {/* ── 6. CAREERS AND INTERNSHIPS ───────────────────────── */}
      <section className="section" id="careers">
        <div className="container">
          <SectionHeading
            label="Careers & Internships"
            title="Learn By Building Real Digital Products."
            subtitle="For students, fresh graduates and developers who want practical, mentored experience — subject to current availability."
          />
          <StaggerGroup style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 20, marginBottom: 40 }}>
            {internshipHighlights.map((h) => {
              const Icon = h.icon;
              return (
                <StaggerItem key={h.title} className="card" style={{ textAlign: "center" }}>
                  <div style={{ display: "flex", justifyContent: "center", marginBottom: 12, color: "var(--accent)" }}>
                    <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "0.95rem", color: "var(--text)", marginBottom: 6 }}>{h.title}</h3>
                  <p style={{ fontSize: "0.83rem", color: "var(--muted)", lineHeight: 1.6 }}>{h.desc}</p>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
          <div style={{ textAlign: "center" }}>
            <Link to="/careers" className="btn btn-primary" style={{ fontSize: "0.9rem" }}>
              Explore Opportunities <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── 7. FINAL CTA ─────────────────────────────────────── */}
      <section style={{ padding: "40px 24px 112px" }}>
        <div className="container">
          <Reveal>
            <div className="glass-panel" style={{ padding: "72px 32px", textAlign: "center" }}>
              <span className="hero-orb" style={{ inset: "-40% 20%", opacity: 0.35 }} aria-hidden="true" />
              <div style={{ position: "relative" }}>
                <span className="eyebrow">Let's Build</span>
                <h2 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "clamp(2rem, 4.5vw, 3.2rem)", color: "var(--text)", marginBottom: 16 }}>
                  Have A Digital Product <span className="text-gradient">In Mind?</span>
                </h2>
                <p style={{ color: "var(--muted)", fontSize: "1rem", lineHeight: 1.75, maxWidth: 480, margin: "0 auto 36px" }}>
                  Let's discuss your idea and create a practical plan to design, develop and launch it.
                </p>
                <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
                  <Link to="/contact" className="btn btn-primary" style={{ fontSize: "0.95rem", padding: "13px 28px" }}>
                    <Phone size={16} aria-hidden="true" /> Start A Project
                  </Link>
                  <a href={siteConfig.whatsappHref()} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp" style={{ fontSize: "0.95rem", padding: "13px 28px" }}>
                    <WhatsAppIcon width={17} height={17} /> Chat On WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) {
          .hero-grid, .editorial-grid { grid-template-columns: 1fr !important; }
          .hero-visual-wrap { order: -1; margin-bottom: 24px; }
        }
      `}</style>
    </Layout>
  );
}
