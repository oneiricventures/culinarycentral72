import type { Block, Booking, Room } from "./frontdeskApi";

// ---------- dates (YYYY-MM-DD in the device's local time) ----------
const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => isoOf(new Date());
export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (iso: string, n: number) => {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
export const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 864e5);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const isIso = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const fmtShort = (iso?: string) => {
  if (!isIso(iso)) return iso || "—";
  const d = parseIso(iso!);
  return `${d.getDate()} ${MON[d.getMonth()]}`;
};
export const fmtDay = (iso?: string) => {
  if (!isIso(iso)) return iso || "—";
  const d = parseIso(iso!);
  return `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
};
export const weekday = (iso: string) => DAY[parseIso(iso).getDay()];
export const dayNum = (iso: string) => parseIso(iso).getDate();
export const nowHHMM = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const t12 = (hhmm?: string) => {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return hhmm || "";
  const [hh, m] = hhmm.split(":").map(Number);
  let h = hh;
  const ap = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${pad(m)} ${ap}`;
};
// "2026-12-02 16:20" -> "2 Dec, 4:20 pm"
export const fmtStamp = (s?: string) => {
  if (!s) return "";
  const [d, t] = s.split(" ");
  return `${fmtShort(d)}${t ? ", " + t12(t) : ""}`;
};

// ---------- money / contact ----------
export const inr = (v?: string) => {
  const s = (v ?? "").toString().trim();
  if (!s) return "—";
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) && /^[\d.,]+$/.test(s) ? "₹" + n.toLocaleString("en-IN") : s;
};
export const digits = (p?: string) => (p || "").replace(/\D/g, "");
export const maskPhone = (p?: string) => {
  const d = digits(p).slice(-10);
  if (d.length < 7) return p || "—";
  return d.slice(0, 4) + "***" + d.slice(-3);
};
export const maskEmail = (e?: string) => {
  if (!e || !e.includes("@")) return e || "—";
  const [u, dom] = e.split("@");
  const parts = dom.split(".");
  const nm = parts.shift() || "";
  const mu = u.slice(0, Math.min(4, Math.max(1, u.length - 1))) + "***";
  const md = nm.length <= 2 ? (nm[0] || "") + "*" : nm[0] + "**" + nm.slice(-1);
  return `${mu}@${md}${parts.length ? "." + parts.join(".") : ""}`;
};
export const telLink = (p?: string) => `tel:${(p || "").replace(/[^\d+]/g, "")}`;
export const waLink = (p?: string, text?: string) => {
  let d = digits(p);
  if (d.length === 10) d = "91" + d;
  return `https://wa.me/${d}${text ? "?text=" + encodeURIComponent(text) : ""}`;
};
export const validPhone = (p: string) => digits(p).length >= 10 && digits(p).length <= 13;
export const validEmail = (e: string) => !e.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// ---------- bookings ----------
export type Platform = "Airbnb" | "MakeMyTrip" | "Agoda" | "Booking.com" | "Google" | "Direct" | "Other";
export const platformOf = (b: Pick<Booking, "platform" | "source">): Platform => {
  const s = `${b.platform || ""} ${b.source || ""}`;
  if (/airbnb/i.test(s)) return "Airbnb";
  if (/make\s?my\s?trip|goibibo|\bmmt\b/i.test(s)) return "MakeMyTrip";
  if (/agoda/i.test(s)) return "Agoda";
  if (/booking\.?com/i.test(s)) return "Booking.com";
  if (/google/i.test(b.platform || "")) return "Google";
  if (!b.platform || /direct|walk/i.test(b.platform)) return "Direct";
  return "Other";
};
export const platformShort = (p: Platform) => (p === "MakeMyTrip" ? "MMT" : p);

export type StatusKind = "checkedin" | "checkedout" | "cancelled" | "verify" | "pending" | "rejected" | "confirmed";
export const statusOf = (b: Booking): StatusKind => {
  const s = (b.status || "").toLowerCase();
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("checked out")) return "checkedout";
  if (s.includes("checked in")) return "checkedin";
  if (s.includes("awaiting verification")) return "verify";
  if (s.includes("rejected")) return "rejected";
  if (s.startsWith("pending")) return "pending";
  if (!s && b.mobile) return "checkedin";
  return "confirmed";
};
export const isAdvance = (b: Booking) => /^Advance booking/i.test(b.source || "");
export const balanceDue = (b: Booking) => {
  const t = Number(b.totalAmount) || 0;
  return t > 0 ? Math.max(0, t - (Number(b.advanceAmount) || 0) - (Number(b.deskAmount) || 0)) : 0;
};
export const isOpen = (b: Booking) => ["confirmed", "pending"].includes(statusOf(b));
export const isLive = (b: Booking) => !["cancelled", "rejected"].includes(statusOf(b));
export const displayName = (b: Booking) => {
  const n = (b.primaryName || "").trim();
  if (!n || /^(airbnb|makemytrip|agoda|booking\.com|mmt)\s+guest/i.test(n) || /reservation/i.test(n)) {
    return `${platformOf(b)} guest`;
  }
  return n;
};
export const nights = (b: Booking) => (isIso(b.checkin) && isIso(b.checkout) ? Math.max(0, daysBetween(b.checkin, b.checkout)) : 0);
export const roomLabel = (b: Booking) =>
  b.assignedRoom || (b.roomType ? `${b.roomType} · room not set` : b.room ? `${b.room} · room not set` : "Room not set");

// Does the booking use its room on the night of `iso`?
export const occupiesNight = (b: Booking, iso: string) => {
  if (!isLive(b) || !isIso(b.checkin)) return false;
  const end = isIso(b.checkout) ? b.checkout : addDays(b.checkin, 1);
  if (!(b.checkin <= iso && iso < end)) return false;
  if (statusOf(b) === "checkedout" && b.checkedOutAt && iso >= b.checkedOutAt.slice(0, 10)) return false;
  return true;
};
export const blockOn = (blocks: Block[], room: string, iso: string) => blocks.find((k) => k.room === room && k.from <= iso && iso <= k.to);
export const bookingOn = (bookings: Booking[], room: string, iso: string) =>
  bookings.find((b) => b.assignedRoom === room && occupiesNight(b, iso));

export const roomTypes = (rooms: Room[]) => {
  const order: string[] = [];
  rooms.forEach((r) => {
    if (!order.includes(r.type)) order.push(r.type);
  });
  return order.map((t) => ({ type: t, rooms: rooms.filter((r) => r.type === t) }));
};
export const freeCount = (type: string, rooms: Room[], bookings: Booking[], blocks: Block[], iso: string) => {
  const inType = rooms.filter((r) => r.type === type);
  // a room counts once, whether it has a booking, a block, or both
  const freeRoomsTonight = inType.filter((r) => !bookingOn(bookings, r.room, iso) && !blockOn(blocks, r.room, iso)).length;
  const unassigned = bookings.filter((b) => occupiesNight(b, iso) && !b.assignedRoom && b.roomType === type).length;
  return Math.max(0, freeRoomsTonight - unassigned);
};
// Nights of a block that are not covered by a booking in the same room (Airbnb often blocks dates sold elsewhere)
export const blockRuns = (k: Block, bookings: Booking[], from: string, to: string) => {
  const runs: { from: string; to: string }[] = [];
  const start = k.from > from ? k.from : from;
  const end = k.to < to ? k.to : to;
  let cur: { from: string; to: string } | null = null;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (bookingOn(bookings, k.room, d)) {
      cur = null;
      continue;
    }
    if (cur) cur.to = d;
    else {
      cur = { from: d, to: d };
      runs.push(cur);
    }
  }
  return runs;
};
export const airbnbBlocked = (blocks: Block[], room: string, checkin: string, checkout: string) =>
  blocks.some((k) => k.source === "airbnb" && k.room === room && k.from < checkout && k.to >= checkin);
// Rooms free for every night checkin..checkout-1 (ignoring the booking `selfId`)
export const freeRooms = (rooms: Room[], bookings: Booking[], blocks: Block[], checkin: string, checkout: string, selfId?: string) => {
  const list: string[] = [];
  for (let d = checkin; d < checkout && list.length < 60; d = addDays(d, 1)) list.push(d);
  if (!list.length) list.push(checkin);
  return new Set(
    rooms
      .filter((r) =>
        list.every(
          (n) => !blockOn(blocks.filter((k) => k.source !== "airbnb"), r.room, n) && !bookings.some((b) => b.id !== selfId && b.assignedRoom === r.room && occupiesNight(b, n)),
        ),
      )
      .map((r) => r.room),
  );
};

// ---------- ID photos ----------
export type KycEntry = { label: string; url: string; fileId: string; side: "front" | "back" | "" };
export const parseKyc = (kyc?: string): { reservation: string; photos: KycEntry[] } => {
  let reservation = "";
  const photos: KycEntry[] = [];
  (kyc || "").split("\n").forEach((line) => {
    const m = line.match(/^(.*?):\s*(https?:\/\/\S+)/);
    if (!m) return;
    const label = m[1].trim();
    const url = m[2].trim();
    if (/^reservation$/i.test(label)) {
      reservation = url;
      return;
    }
    const id = (url.match(/\/d\/([\w-]{10,})/) || url.match(/[?&]id=([\w-]{10,})/) || [])[1] || "";
    const side = /\(back\)/i.test(label) ? "back" : /\(front\)/i.test(label) ? "front" : "";
    photos.push({ label, url, fileId: id, side });
  });
  return { reservation, photos };
};

export const guestLink = (b?: Booking | null) => {
  const base = `${window.location.origin}/skylight/frontdesk/`;
  return b && b.id && b.guestKey ? `${base}?checkin=${b.id}.${b.guestKey}` : `${base}?checkin=walkin`;
};
