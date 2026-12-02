import React, { useEffect, useState, useCallback } from "react";
import LoginScreen from "@/components/frontdesk/LoginScreen";
import Dashboard from "@/components/frontdesk/Dashboard";
import GuestCheckIn from "@/components/frontdesk/GuestCheckIn";
import { getToken, clearSession } from "@/lib/frontdeskApi";

// Guest self check-in links: /skylight/frontdesk/?checkin=<id>.<key>  or  ?checkin=walkin  (no sign-in needed)
const guestCode = () => {
  const v = new URLSearchParams(window.location.search).get("checkin");
  return v && (v === "walkin" || /^[\w-]+\.[\w-]+$/.test(v)) ? v : null;
};

const FrontDesk: React.FC = () => {
  const [guest] = useState<string | null>(guestCode());
  const [token, setToken] = useState<string | null>(getToken());
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Skylight Front Desk";

    const manifest = document.createElement("link");
    manifest.rel = "manifest";
    manifest.href = "/skylight/frontdesk/manifest.webmanifest";
    manifest.dataset.frontdeskPwa = "true";
    document.head.appendChild(manifest);

    const favicon = document.createElement("link");
    favicon.rel = "icon";
    favicon.type = "image/png";
    favicon.href = "/skylight/frontdesk/icons/icon-192.png";
    favicon.dataset.frontdeskPwa = "true";
    document.head.appendChild(favicon);

    const appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    appleIcon.href = "/skylight/frontdesk/icons/icon-192.png";
    appleIcon.dataset.frontdeskPwa = "true";
    document.head.appendChild(appleIcon);

    const themeColor = document.createElement("meta");
    themeColor.name = "theme-color";
    themeColor.content = "#16233f";
    themeColor.dataset.frontdeskPwa = "true";
    document.head.appendChild(themeColor);

    const appleCapable = document.createElement("meta");
    appleCapable.name = "apple-mobile-web-app-capable";
    appleCapable.content = "yes";
    appleCapable.dataset.frontdeskPwa = "true";
    document.head.appendChild(appleCapable);

    const appleTitle = document.createElement("meta");
    appleTitle.name = "apple-mobile-web-app-title";
    appleTitle.content = "Front Desk";
    appleTitle.dataset.frontdeskPwa = "true";
    document.head.appendChild(appleTitle);

    return () => {
      document.querySelectorAll('[data-frontdesk-pwa="true"]').forEach((element) => element.remove());
      document.title = previousTitle;
    };
  }, []);

  const onLogin = useCallback((t: string) => {
    setSessionMsg(null);
    setToken(t);
  }, []);

  const onLogout = useCallback((msg?: string) => {
    clearSession();
    setToken(null);
    if (msg) setSessionMsg(msg);
  }, []);

  if (guest) return <GuestCheckIn code={guest} />;
  if (!token) return <LoginScreen onLogin={onLogin} notice={sessionMsg} />;
  return <Dashboard onLogout={onLogout} onSessionExpired={() => onLogout("Session expired. Please log in again.")} />;
};

export default FrontDesk;
