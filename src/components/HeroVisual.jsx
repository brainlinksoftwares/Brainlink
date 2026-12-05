import { BrowserMockup, PhoneMockup } from "./ProductMockup";

/**
 * Layered product-engineering visual for the homepage hero: glass browser
 * and phone mockups floating over a slowly rotating teal glow.
 */
export default function HeroVisual() {
  return (
    <div style={{ position: "relative", width: "100%", maxWidth: 480, margin: "0 auto" }} aria-hidden="true">
      <span className="hero-orb" />
      <BrowserMockup style={{ width: "100%", position: "relative" }} />
      <PhoneMockup
        style={{
          position: "absolute",
          bottom: -28,
          right: -16,
          transform: "rotate(-3deg)",
        }}
        accent="var(--blue)"
      />
    </div>
  );
}
