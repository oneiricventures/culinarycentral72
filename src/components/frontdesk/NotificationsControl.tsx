import React, { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  disableFrontDeskNotifications,
  enableFrontDeskNotifications,
  getNotificationEnvironment,
  initializeFrontDeskNotifications,
  type NotificationEnvironment,
} from "@/lib/frontdeskNotifications";

type Status = NotificationEnvironment | "loading" | "enabled" | "blocked" | "error";

const unavailableStatuses: Status[] = [
  "loading",
  "unconfigured",
  "unsupported",
  "needs-home-screen",
  "embedded",
  "blocked",
];

const NotificationsControl: React.FC = () => {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const environment = getNotificationEnvironment();
    if (environment !== "ready") {
      setStatus(environment);
      return;
    }

    let active = true;
    void initializeFrontDeskNotifications()
      .then((enabled) => {
        if (!active) return;
        setStatus(enabled ? "enabled" : Notification.permission === "denied" ? "blocked" : "ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });

    return () => {
      active = false;
    };
  }, []);

  const toggleNotifications = async () => {
    setBusy(true);
    try {
      if (status === "enabled") {
        await disableFrontDeskNotifications();
        setStatus("ready");
      } else {
        const enabled = await enableFrontDeskNotifications();
        setStatus(enabled ? "enabled" : Notification.permission === "denied" ? "blocked" : "ready");
      }
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  };

  const hint =
    status === "unconfigured"
      ? "Booking alerts are not set up yet."
      : status === "needs-home-screen"
      ? "Add to Home Screen to get booking alerts."
      : status === "embedded"
        ? "Open Front Desk in a new tab to enable booking alerts."
        : status === "blocked"
          ? "Allow notifications in your browser settings to get booking alerts."
          : null;

  const label =
    status === "enabled"
      ? "Alerts on"
      : status === "blocked"
        ? "Alerts blocked"
        : status === "loading"
          ? "Alerts…"
          : status === "unconfigured" || status === "unsupported"
            ? "Alerts unavailable"
            : "Enable alerts";

  const disabled = busy || unavailableStatuses.includes(status);

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={
          status === "enabled"
            ? "Disable booking alerts"
            : status === "unconfigured"
              ? "Booking alerts are not configured"
              : "Enable booking alerts"
        }
        title={hint ?? label}
        disabled={disabled}
        onClick={toggleNotifications}
        className="min-h-11 min-w-11 shrink-0 border-primary-foreground/30 bg-transparent px-3 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground disabled:opacity-70"
      >
        {status === "enabled" ? (
          <BellRing className="h-4 w-4 sm:mr-2" />
        ) : (
          <Bell className="h-4 w-4 sm:mr-2" />
        )}
        <span className="hidden sm:inline">{busy ? "Updating…" : label}</span>
      </Button>
      {hint && <span className="max-w-32 text-right text-[10px] leading-tight text-primary-foreground/80">{hint}</span>}
    </div>
  );
};

export default NotificationsControl;