import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "./config/firebase";
import { api } from "./api";

/**
 * Google-only sign-in. After Firebase signs the person in, the server
 * (/api/studio/me) decides whether that email may use Studio.
 *
 * state.status: "loading" | "signed-out" | "checking" | "allowed" | "denied" | "error"
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: "loading" });

  const check = useCallback(async (firebaseUser) => {
    setState({ status: "checking", firebaseUser });
    try {
      const me = await api("me");
      setState({ status: "allowed", firebaseUser, me });
    } catch (e) {
      setState({ status: e.status === 403 ? "denied" : "error", firebaseUser, message: e.message });
    }
  }, []);

  useEffect(() => {
    // If Firebase is slow to report (bad network), show the sign-in button
    // rather than an endless spinner; a later auth event still takes over.
    const timer = setTimeout(() => setState((s) => (s.status === "loading" ? { status: "signed-out" } : s)), 4000);
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      clearTimeout(timer);
      if (u) check(u);
      else setState({ status: "signed-out" });
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [check]);

  const signIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return;
      setState({ status: "signed-out", message: e?.code === "auth/popup-blocked" ? "Your browser blocked the sign-in window. Allow pop-ups for this site and try again." : "Sign-in failed. Please try again." });
    }
  }, []);

  const value = {
    ...state,
    user: state.me || null,
    isOwner: state.me?.role === "owner",
    signIn,
    signOut: () => signOut(auth),
    retry: () => state.firebaseUser && check(state.firebaseUser),
  };
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  return useContext(AuthContext);
}
