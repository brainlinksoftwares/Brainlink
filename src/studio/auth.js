import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, reauthenticateWithPopup, signOut, GoogleAuthProvider } from "firebase/auth";
import { auth, googleProvider } from "./config/firebase";
import { api } from "./api";

/**
 * Google-only sign-in. After Firebase signs the person in, the server
 * (/api/studio/me) decides whether that email may use Studio.
 *
 * Sign-in also asks for the limited Google Drive scope (drive.file: only
 * files this app creates), so generated certificate PDFs can be uploaded to
 * the signed-in person's Drive. Google gives that access token only at
 * sign-in and it lasts about an hour; getDriveToken() refreshes it with a
 * quick account confirmation popup when needed.
 *
 * state.status: "loading" | "signed-out" | "checking" | "allowed" | "denied" | "error"
 */
const AuthContext = createContext(null);
const DRIVE_TOKEN_KEY = "bl_studio_drive_token";
const TOKEN_TTL_MS = 50 * 60 * 1000;

function rememberDriveToken(result) {
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (token) sessionStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + TOKEN_TTL_MS, uid: result.user.uid }));
  return token || null;
}

/** The cached Drive token, if still fresh for the current user. */
export function cachedDriveToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(DRIVE_TOKEN_KEY) || "null");
    return t && t.exp > Date.now() && t.uid === auth.currentUser?.uid ? t.token : null;
  } catch {
    return null;
  }
}

export function forgetDriveToken() {
  sessionStorage.removeItem(DRIVE_TOKEN_KEY);
}

/**
 * Returns a Google Drive access token, opening a Google confirmation popup if
 * the cached one is missing or expired. Call it directly from a click
 * handler (before any other await) so the browser doesn't block the popup.
 */
export async function getDriveToken() {
  const cached = cachedDriveToken();
  if (cached) return cached;
  if (!auth.currentUser) throw new Error("Please sign in.");
  const result = await reauthenticateWithPopup(auth.currentUser, googleProvider);
  const token = rememberDriveToken(result);
  if (!token) throw new Error("Google Drive access was not granted.");
  return token;
}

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
      const result = await signInWithPopup(auth, googleProvider);
      rememberDriveToken(result);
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
    signOut: () => { forgetDriveToken(); return signOut(auth); },
    retry: () => state.firebaseUser && check(state.firebaseUser),
  };
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  return useContext(AuthContext);
}
