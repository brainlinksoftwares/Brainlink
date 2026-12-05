import { useEffect, useLayoutEffect } from "react";
import Header from "./Header";
import Footer from "./Footer";
import WhatsAppFAB from "../components/WhatsAppFAB";
import BackToTop from "../components/BackToTop";

const SITE_THEME = "brainlink-noir";

export default function Layout({ children }) {
  // Public pages use the black + teal glass theme. Studio switches the root
  // back to its own light theme, so re-assert ours when a public page mounts.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-theme") !== SITE_THEME) root.setAttribute("data-theme", SITE_THEME);
    root.style.background = "#05090A";
  }, []);

  // Cursor-following teal spotlight on glass cards (.card / .glass-spot).
  // One passive listener; it only writes two CSS variables on the hovered card.
  useEffect(() => {
    if (window.matchMedia?.("(hover: none)").matches) return undefined;
    let last = null;
    const onMove = (e) => {
      const el = e.target instanceof Element ? e.target.closest(".card, .glass-spot") : null;
      if (last && last !== el) {
        last.style.removeProperty("--mx");
        last.style.removeProperty("--my");
      }
      last = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <>
      <div className="site-backdrop" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
        <span className="grid-veil" />
      </div>
      <Header />
      <main id="main-content">{children}</main>
      <Footer />
      <WhatsAppFAB />
      <BackToTop />
    </>
  );
}
