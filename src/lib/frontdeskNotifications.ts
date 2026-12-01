type OneSignalPushSubscription = {
  optedIn?: boolean;
  optIn: () => Promise<void>;
  optOut: () => Promise<void>;
};

type OneSignalInstance = {
  init: (options: {
    appId: string;
    serviceWorkerPath: string;
    serviceWorkerParam: { scope: string };
  }) => Promise<void>;
  Notifications: {
    requestPermission: () => Promise<unknown>;
  };
  User: {
    PushSubscription: OneSignalPushSubscription;
  };
};

type OneSignalDeferredCallback = (oneSignal: OneSignalInstance) => void | Promise<void>;

declare global {
  interface Window {
    OneSignalDeferred?: OneSignalDeferredCallback[];
  }
}

const APP_ID = import.meta.env.VITE_ONESIGNAL_APP_ID?.trim() || "136d121f-a707-4abb-9681-f2db3c6b72d7";
const WORKER_PATH = "/skylight/frontdesk/OneSignalSDKWorker.js";
const WORKER_SCOPE = "/skylight/frontdesk/";
let oneSignalPromise: Promise<OneSignalInstance> | null = null;

export type NotificationEnvironment =
  | "ready"
  | "unconfigured"
  | "unsupported"
  | "needs-home-screen"
  | "embedded";

const isIosDevice = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isInstalledApp = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const getNotificationEnvironment = (): NotificationEnvironment => {
  if (!APP_ID) return "unconfigured";
  if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return "unsupported";
  }
  if (window.top !== window.self) return "embedded";
  if (isIosDevice() && !isInstalledApp()) return "needs-home-screen";
  return "ready";
};

const getOneSignal = (): Promise<OneSignalInstance> => {
  if (!APP_ID) return Promise.reject(new Error("OneSignal App ID is not configured."));
  if (oneSignalPromise) return oneSignalPromise;

  const deferred = window.OneSignalDeferred ?? [];
  window.OneSignalDeferred = deferred;

  const pending = new Promise<OneSignalInstance>((resolve, reject) => {
    deferred.push(async (oneSignal) => {
      try {
        await oneSignal.init({
          appId: APP_ID,
          serviceWorkerPath: WORKER_PATH,
          serviceWorkerParam: { scope: WORKER_SCOPE },
        });
        resolve(oneSignal);
      } catch (error) {
        reject(error);
      }
    });

    const existingScript = document.querySelector<HTMLScriptElement>("script[data-frontdesk-onesignal]");
    if (existingScript) return;

    const script = document.createElement("script");
    script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    script.async = true;
    script.dataset.frontdeskOnesignal = "true";
    script.onerror = () => reject(new Error("Could not load the notification service."));
    document.head.appendChild(script);
  });

  oneSignalPromise = pending.catch((error: unknown) => {
    oneSignalPromise = null;
    throw error;
  });
  return oneSignalPromise;
};

export const initializeFrontDeskNotifications = async (): Promise<boolean> => {
  const oneSignal = await getOneSignal();
  return Boolean(oneSignal.User.PushSubscription.optedIn);
};

export const enableFrontDeskNotifications = async (): Promise<boolean> => {
  const oneSignal = await getOneSignal();
  await oneSignal.Notifications.requestPermission();
  if (Notification.permission !== "granted") return false;
  await oneSignal.User.PushSubscription.optIn();
  return oneSignal.User.PushSubscription.optedIn ?? true;
};

export const disableFrontDeskNotifications = async (): Promise<void> => {
  const oneSignal = await getOneSignal();
  await oneSignal.User.PushSubscription.optOut();
};
