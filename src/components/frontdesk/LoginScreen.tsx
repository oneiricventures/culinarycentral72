import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Brand from "./Brand";
import { apiPost, setSession } from "@/lib/frontdeskApi";
 
type Props = { onLogin: (token: string) => void; notice?: string | null };
 
// Minimal typing for Google Identity Services (loaded from accounts.google.com)
type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; auto_select?: boolean; ux_mode?: "popup" | "redirect" }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
};
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}
 
type LoginResponse = { result: string; message?: string; email?: string; token?: string; name?: string; username?: string };
 
const GIS_SRC = "https://accounts.google.com/gsi/client";
 
const loadGoogleScript = () =>
  new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("Could not load Google sign-in")));
    if (!existing) {
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
 
const isInstalledIos = () =>
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) &&
  ((navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches);
 
const LoginScreen: React.FC<Props> = ({ onLogin, notice }) => {
  // Google sign-in state: "loading" until we know whether Google sign-in is configured
  const [google, setGoogle] = useState<"loading" | "ready" | "unavailable">("loading");
  const [showPassword, setShowPassword] = useState(false);
  const [denied, setDenied] = useState<string | null>(null); // email that is not on the approved list
  const googleBtn = useRef<HTMLDivElement>(null);
 
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "Keep me signed in" (30 days). Read through a ref so the Google callback always sees the latest value.
  const [keep, setKeep] = useState(() => localStorage.getItem("skylight_frontdesk_keep") !== "0");
  const keepRef = useRef(keep);
  useEffect(() => {
    keepRef.current = keep;
    localStorage.setItem("skylight_frontdesk_keep", keep ? "1" : "0");
  }, [keep]);
 
  const finishLogin = useCallback(
    (res: LoginResponse) => {
      if (res.result === "success" && res.token) {
        setSession(res.token, res.name ?? res.username);
        onLogin(res.token);
        return true;
      }
      return false;
    },
    [onLogin],
  );
 
  const onGoogleCredential = useCallback(
    async (r: { credential?: string }) => {
      if (!r.credential) return;
      setError(null);
      setDenied(null);
      setBusy(true);
      try {
        const res = (await apiPost({ action: "googleLogin", credential: r.credential, keep: keepRef.current })) as LoginResponse;
        if (finishLogin(res)) return;
        if (res.result === "unauthorised") {
          setDenied(res.email || "this Google account");
          window.google?.accounts?.id?.disableAutoSelect();
        } else {
          setError(res.message || "Google sign-in failed. Please try again.");
        }
      } catch {
        setError("Network error. Please try again.");
      } finally {
        setBusy(false);
      }
    },
    [finishLogin],
  );
 
  // Ask the backend for the Google Client ID, then load and draw the Google button.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cfg = (await apiPost({ action: "config" })) as { result: string; googleClientId?: string };
        const clientId = cfg.result === "success" ? (cfg.googleClientId || "").trim() : "";
        if (!clientId) throw new Error("not configured");
        await loadGoogleScript();
        const gid = window.google?.accounts?.id;
        if (!active || !gid || !googleBtn.current) return;
        gid.initialize({ client_id: clientId, callback: onGoogleCredential, auto_select: false, ux_mode: "popup" });
        gid.renderButton(googleBtn.current, {
          type: "standard",
          theme: "filled_blue",
          size: "large",
          shape: "rectangular",
          text: "signin_with",
          logo_alignment: "left",
          width: Math.min(360, googleBtn.current.offsetWidth || 320),
        });
        setGoogle("ready");
      } catch {
        // Google sign-in not set up (or blocked) — show the username/password form so nobody is locked out
        if (active) {
          setGoogle("unavailable");
          setShowPassword(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [onGoogleCredential]);
 
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = (await apiPost({ action: "login", username: username.trim(), password, keep })) as LoginResponse;
      if (!finishLogin(res)) setError(res.message || "Invalid username or password.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };
 
  return (
    <div className="min-h-screen bg-[#16233f] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-4 mb-8">
          <img
            src="/skylight/frontdesk/icons/icon-192.png"
            alt="Skylight Suites"
            width={88}
            height={88}
            className="h-[88px] w-[88px] rounded-2xl ring-1 ring-[#c9a24b]/50 shadow-lg"
          />
          <Brand />
        </div>
 
        <div className="bg-white rounded-lg shadow-xl p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-[#16233f]">Sign in</h1>
            <p className="text-sm text-slate-500 mt-1">Staff access only. Sign in with your approved Google account.</p>
          </div>
 
          {notice && (
            <div className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded px-3 py-2">{notice}</div>
          )}
 
          {denied && (
            <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-center">
              <div className="text-sm font-semibold text-red-700">You are not authorised to access this page.</div>
              <div className="mt-1 text-xs text-red-600">
                Signed in as {denied}. If you used the wrong account, choose a different one below.
              </div>
            </div>
          )}
 
          {/* Google button */}
          <div className={google === "unavailable" ? "hidden" : "space-y-2"}>
            <div ref={googleBtn} className="flex min-h-[44px] w-full justify-center" />
            {google === "loading" && <div className="text-center text-xs text-slate-400">Loading Google sign-in…</div>}
            {busy && !showPassword && <div className="text-center text-xs text-slate-500">Signing in…</div>}
            {google === "ready" && isInstalledIos() && (
              <p className="text-center text-[11px] leading-snug text-slate-400">
                If the Google window doesn't open from the Home-Screen app, use “Other sign-in options” below.
              </p>
            )}
          </div>
 
          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#16233f]" />
            <span>
              Keep me signed in on this device
              <span className="block text-xs text-slate-500">For 30 days. Access ends straight away if your email is removed from Staff Access.</span>
            </span>
          </label>

          {error && !showPassword && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded px-3 py-2">{error}</div>
          )}
 
          {/* Backup: username / password (hidden behind a link while Google sign-in is available) */}
          {google !== "unavailable" && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-xs text-slate-500 underline-offset-2 hover:text-[#16233f] hover:underline"
              >
                {showPassword ? "Hide other sign-in options" : "Other sign-in options"}
              </button>
            </div>
          )}
 
          {showPassword && (
            <form onSubmit={submit} className="space-y-4 border-t border-slate-100 pt-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              {error && (
                <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded px-3 py-2">{error}</div>
              )}
              <Button type="submit" disabled={busy} className="w-full bg-[#16233f] hover:bg-[#0f1a30] text-white">
                {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
 
export default LoginScreen;
 
