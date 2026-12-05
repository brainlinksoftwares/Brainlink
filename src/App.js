import { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { AnimatePresence } from "framer-motion";
import ScrollToTop from "./common/ScrollToTop";
import LoadingState from "./components/LoadingState";
import PageFade from "./components/PageFade";
import "./index.css";

const Index = lazy(() => import("./pages/Index"));
const Services = lazy(() => import("./pages/Services"));
const Work = lazy(() => import("./pages/Work"));
const About = lazy(() => import("./pages/About"));
const Careers = lazy(() => import("./pages/Careers"));
const Contact = lazy(() => import("./pages/Contact"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const BlogList = lazy(() => import("./pages/blog/BlogList"));
const BlogDetail = lazy(() => import("./pages/blog/BlogDetail"));
const VerifyCertificate = lazy(() => import("./pages/VerifyCertificate"));
const VerifyCertificateResult = lazy(() => import("./pages/VerifyCertificateResult"));
const NotFound = lazy(() => import("./common/NotFound"));

const StudioApp = lazy(() => import("./studio/StudioApp"));

// Eagerly initiate StudioApp chunk fetch if already on studio domain or /studio path
if (typeof window !== 'undefined' && (
  window.location.hostname === 'studio.brainlink.in' ||
  window.location.hostname.startsWith('studio.') ||
  window.location.pathname.startsWith('/studio')
)) {
  import("./studio/StudioApp");
}

function RouteFallback() {
  return <LoadingState label="Loading..." minHeight="60vh" />;
}

function StudioFallback() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#05090A", color: "#9DB2B0", fontFamily: "Manrope, system-ui, sans-serif", fontSize: 14 }}>
      Loading Brainlink Studio…
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  const isStudioDomain = typeof window !== 'undefined' && (
    window.location.hostname === 'studio.brainlink.in' ||
    window.location.hostname.startsWith('studio.')
  );

  if (isStudioDomain) {
    // On the subdomain Studio lives at "/", so drop a stray "/studio" prefix.
    if (location.pathname.startsWith('/studio')) {
      return <Navigate to={location.pathname.replace(/^\/studio\/?/, '/')} replace />;
    }

    return (
      <Suspense fallback={<StudioFallback />}>
        <Routes>
          <Route path="/*" element={<StudioApp basePath="" />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <PageFade key={location.pathname}>
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location}>
            <Route path="/" element={<Index />} />
            <Route path="/services" element={<Services />} />
            <Route path="/work" element={<Work />} />
            <Route path="/about" element={<About />} />
            <Route path="/careers" element={<Careers />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/blog" element={<BlogList />} />
            <Route path="/blog/:slug" element={<BlogDetail />} />
            <Route path="/privacy-policy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/verify-certificate" element={<VerifyCertificate />} />
            <Route path="/verify-certificate/:certificateSlug" element={<VerifyCertificateResult />} />

            {/* Brainlink Studio Platform */}
            <Route path="/studio/*" element={<StudioApp basePath="/studio" />} />

            {/* Legacy URLs kept working via redirect, not a hard 404 */}
            <Route path="/service" element={<Navigate to="/services" replace />} />
            <Route path="/pricing" element={<Navigate to="/contact" replace />} />
            <Route path="/plans" element={<Navigate to="/contact" replace />} />
            <Route path="/team" element={<Navigate to="/about" replace />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </PageFade>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <Router>
        <ScrollToTop />
        <AnimatedRoutes />
        <SpeedInsights />
      </Router>
    </HelmetProvider>
  );
}
