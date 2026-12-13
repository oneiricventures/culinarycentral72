// Google Apps Script backend for the Skylight front desk.
export const CHECKIN_API_URL =
  "https://script.google.com/macros/s/AKfycbwIBgf5LtGLM1QCmpodG4B7jMQD4aFeee_K4z_HQrTDhE8ZvU0CAnOCnweieH9knqex/exec";

const TOKEN_KEY = "skylight_frontdesk_token";
const NAME_KEY = "skylight_frontdesk_name";
// localStorage so the installed app stays signed in when reopened.
// The server decides how long a session lasts (30 days with "Keep me signed in")
// and ends it straight away if the person is removed from the Staff Access sheet.

export type ApiResult<T = unknown> =
  | ({ result: "success" } & T)
  | { result: "error"; message?: string; field?: string }
  | { result: "unauthorized"; reason?: "expired" | "removed"; message?: string };

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const getName = () => localStorage.getItem(NAME_KEY);
export const setSession = (token: string, name?: string) => {
  localStorage.setItem(TOKEN_KEY, token);
  if (name) localStorage.setItem(NAME_KEY, name);
};
export const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(NAME_KEY);
};

export async function apiPost<T = Record<string, unknown>>(payload: Record<string, unknown>): Promise<ApiResult<T>> {
  const res = await fetch(CHECKIN_API_URL, {
    method: "POST",
    // text/plain avoids a CORS preflight; Apps Script still returns JSON.
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as ApiResult<T>;
  } catch {
    return { result: "error", message: "Unexpected server response" };
  }
}

// Signed-in call: adds the token and reports a lost session to the app shell.
let onUnauthorized: ((message: string) => void) | null = null;
export const setUnauthorizedHandler = (fn: ((message: string) => void) | null) => {
  onUnauthorized = fn;
};
export async function api<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<ApiResult<T>> {
  let res: ApiResult<T>;
  try {
    res = await apiPost<T>({ ...payload, action, token: getToken() });
  } catch {
    return { result: "error", message: "Network error. Check the internet connection and try again." };
  }
  if (res.result === "unauthorized" && onUnauthorized) {
    onUnauthorized(
      res.reason === "removed"
        ? res.message || "You have been signed out because your email is no longer on the Staff Access list."
        : "Session expired. Please sign in again.",
    );
  }
  return res;
}
export const errMsg = (r: ApiResult<unknown>, fallback = "Something went wrong. Please try again.") =>
  r.result === "error" ? r.message || fallback : r.result === "unauthorized" ? r.message || "Please sign in again." : fallback;

export type CheckInRow = {
  id?: string;
  loggedAt: string;
  submittedAt: string;
  source: string;
  primaryName: string;
  guestCount: string;
  mobile: string;
  email: string;
  checkin: string;
  checkout: string;
  platform: string;
  from: string;
  to: string;
  consent: string;
  guestNames: string;
  kyc: string;
  // OTA bookings (Airbnb / MakeMyTrip / Agoda) — empty for walk-ins
  bookingRef?: string;
  payment?: string;
  room?: string; // room / listing text from the OTA
  status?: string; // Confirmed | Pending – … | Awaiting verification | Checked in | Checked out | Cancelled | Rejected
  amountPaid?: string;
  amountEarned?: string;
  // Phase 1
  assignedRoom?: string;
  roomType?: string;
  checkedInAt?: string; // "YYYY-MM-DD HH:mm"
  checkedInBy?: string;
  checkedOutAt?: string;
  checkedOutBy?: string;
  notes?: string;
  guestKey?: string; // signs the guest self check-in link
  deskAmount?: string; // ₹ collected at the front desk
  deskMode?: string; // UPI | Cash | Card
  totalAmount?: string; // advance bookings: total agreed
  advanceAmount?: string; // advance received when booking
  advanceMode?: string;
  acknowledged?: string; // "Got it" pressed on Needs attention
};
export type Booking = CheckInRow;

// kept for older components
export type CheckInPrefill = {
  primaryName: string;
  guestCount: string;
  checkin: string;
  checkout: string;
  platform: string;
  bookingRef: string;
};

export type Room = { room: string; type: string; listing?: string; order?: number };
// source "airbnb" = copied from the Airbnb calendar (read-only here); "desk" = blocked in this app
export type Block = { id: string; room: string; from: string; to: string; note: string; by: string; source?: "airbnb" | "desk" };
export type Me = { id: string; email: string; name: string; role: "Front desk" | "Manager" | "Owner" };

export async function fileToResizedDataUrl(file: File, maxSide = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.85);
}
