import Reveal from "./Reveal";

/**
 * Shared hero block for inner pages (Services, About, Work, Careers, ...).
 * Transparent over the ambient backdrop, with a faint orbit ring behind the
 * title and a glowing teal hairline underneath.
 */
export default function PageHero({ label, title, subtitle, children, maxWidth = 680 }) {
  return (
    <section className="page-hero">
      <span className="page-hero-ring" aria-hidden="true" />
      <div style={{ maxWidth, margin: "0 auto", position: "relative" }}>
        <Reveal>
          {label && <span className="eyebrow">{label}</span>}
          <h1
            style={{
              fontSize: "clamp(2.3rem, 5vw, 3.6rem)",
              fontWeight: 700,
              color: "var(--text)",
              marginBottom: 18,
              lineHeight: 1.1,
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p style={{ color: "var(--muted)", fontSize: "1.02rem", lineHeight: 1.75, marginBottom: children ? 32 : 0 }}>
              {subtitle}
            </p>
          )}
          {children}
        </Reveal>
      </div>
    </section>
  );
}
