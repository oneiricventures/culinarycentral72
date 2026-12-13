import React, { useEffect, useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Copy, ExternalLink, MessageCircle } from "lucide-react";
import { api, errMsg, type Block, type Booking, type Room } from "@/lib/frontdeskApi";
import {
  displayName,
  fmtDay,
  fmtShort,
  fmtStamp,
  freeRooms,
  guestLink,
  maskPhone,
  nowHHMM,
  roomLabel,
  roomTypes,
  todayIso,
  waLink,
  addDays,
  daysBetween,
  airbnbBlocked,
} from "@/lib/frontdeskUtils";
import IdPhotos from "./IdPhotos";
import { BookingDetails, type Actions } from "./BookingViews";
import { Btn, FieldError, Label, Modal, SourceBadge, inputCls } from "./ui";

type Done = (msg: string) => void;

// ---------- details ----------
export const DetailsDialog: React.FC<{ b: Booking; a: Actions; onClose: () => void }> = ({ b, a, onClose }) => (
  <Modal title="Booking" onClose={onClose}>
    <BookingDetails b={b} a={a} />
  </Modal>
);

// ---------- check-out ----------
export const CheckoutDialog: React.FC<{ b: Booking; onClose: () => void; onDone: Done }> = ({ b, onClose, onDone }) => {
  const [time, setTime] = useState(nowHHMM());
  const [note, setNote] = useState("");
  const today = todayIso();
  const early = !!b.checkout && b.checkout > today;
  const nightsFreed = early ? daysBetween(today, b.checkout) : 0;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    const r = await api("checkout", { id: b.id, time, note });
    setBusy(false);
    if (r.result === "success") onDone(early ? `${displayName(b)} checked out early · ${nightsFreed} night${nightsFreed === 1 ? "" : "s"} freed` : `${displayName(b)} checked out`);
    else setErr(errMsg(r));
  };
  return (
    <Modal
      title="Mark checked out"
      size="sheet"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Confirm check-out"}
          </Btn>
        </>
      }
    >
      <p className="mb-3 text-sm">
        <b>{displayName(b)}</b> · {roomLabel(b)}
        <br />
        <span className="text-xs text-slate-500">{b.checkedInAt ? `Checked in ${fmtStamp(b.checkedInAt)}` : `Stay ${fmtShort(b.checkin)} → ${fmtShort(b.checkout)}`}</span>
      </p>
      {early && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Leaving early — booked till {fmtShort(b.checkout)}. {roomLabel(b)} becomes free from tonight ({nightsFreed} night{nightsFreed === 1 ? "" : "s"}
          {nightsFreed > 1 ? `: ${fmtShort(today)} – ${fmtShort(addDays(b.checkout, -1))}` : `: ${fmtShort(today)}`}) for new bookings. Airbnb updates within ~3 hours.
        </div>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label>Date</Label>
          <input className={inputCls()} value={fmtDay(todayIso())} disabled />
        </div>
        <div>
          <Label>Time</Label>
          <input type="time" className={inputCls()} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>
      <Label optional>Note</Label>
      <input className={inputCls()} placeholder="e.g. Late check-out · ₹500 pending" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <FieldError msg={err} />}
    </Modal>
  );
};

// ---------- guest QR ----------
export const GuestQrDialog: React.FC<{ b: Booking | null; onClose: () => void; onToast: Done }> = ({ b, onClose, onToast }) => {
  const link = guestLink(b);
  const svg = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(link);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }, [link]);
  const text = b ? `Hi ${displayName(b)}, please complete your Skylight Suites check-in here: ${link}` : `Skylight Suites check-in: ${link}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      onToast("Link copied");
    } catch {
      onToast("Could not copy — long-press the link instead");
    }
  };
  return (
    <Modal title={b ? `Guest QR · ${displayName(b)}` : "Walk-in guest QR"} size="sheet" onClose={onClose}>
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-56 rounded-xl border border-slate-200 bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
        {b ? (
          <div className="text-sm">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <b>{displayName(b)}</b> <SourceBadge b={b} /> <span className="text-slate-500">{b.bookingRef}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {fmtShort(b.checkin)} → {fmtShort(b.checkout)} · {roomLabel(b)}
              <br />
              Name, dates and booking are already filled in. The guest adds mobile, guest names and ID photos. You verify and confirm.
            </div>
          </div>
        ) : (
          <div className="text-sm">
            <b>Scan to check in</b>
            <div className="text-xs text-slate-500">For walk-in and direct guests. They fill everything on their phone; you verify and confirm.</div>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Btn onClick={copy}>
            <Copy className="h-4 w-4" /> Copy link
          </Btn>
          {b?.mobile ? (
            <a href={waLink(b.mobile, text)} target="_blank" rel="noreferrer" className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-[#16233f]">
              <MessageCircle className="h-4 w-4" /> Send on WhatsApp
            </a>
          ) : (
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-[#16233f]"
            >
              <MessageCircle className="h-4 w-4" /> Share on WhatsApp
            </a>
          )}
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-[#16233f]">
            <ExternalLink className="h-4 w-4" /> Open
          </a>
        </div>
        {b && !b.mobile && <div className="text-xs text-slate-500">No phone number yet for this booking — show this QR on your screen for the guest to scan.</div>}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {b ? "This QR works only for this booking." : "This QR can be printed and kept at the desk."}
        </div>
      </div>
    </Modal>
  );
};

// ---------- verify guest form ----------
const REJECT_REASONS = ["ID photo is not clear", "Name does not match ID", "ID missing for a guest"];
export const VerifyDialog: React.FC<{ b: Booking; rooms: Room[]; onClose: () => void; onDone: Done }> = ({ b, rooms, onClose, onDone }) => {
  const [room, setRoom] = useState(b.assignedRoom || "");
  const [mode, setMode] = useState<"verify" | "reject">("verify");
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ room?: string; general?: string }>({});
  const [avail, setAvail] = useState<{ bookings: Booking[]; blocks: Block[] } | null>(null);
  useEffect(() => {
    api<{ rows: Booking[]; blocks: Block[] }>("bookings", { from: b.checkin, to: b.checkout }).then((r) => {
      if (r.result === "success") setAvail({ bookings: r.rows || [], blocks: r.blocks || [] });
    });
  }, [b.checkin, b.checkout]);
  const free = avail ? freeRooms(rooms, avail.bookings, avail.blocks, b.checkin, b.checkout || addDays(b.checkin, 1), b.id) : null;

  const verify = async () => {
    if (!room) {
      setErr({ room: "Choose the room" });
      return;
    }
    setBusy(true);
    const r = await api("verify", { id: b.id, room });
    setBusy(false);
    if (r.result === "success") onDone(`${displayName(b)} verified and checked in`);
    else if (r.result === "error" && r.field === "room") setErr({ room: r.message });
    else setErr({ general: errMsg(r) });
  };
  const reject = async () => {
    if (!reason.trim()) return;
    setBusy(true);
    const r = await api("reject", { id: b.id, reason });
    setBusy(false);
    if (r.result === "success") onDone("Guest form rejected");
    else setErr({ general: errMsg(r) });
  };

  return (
    <Modal
      title={mode === "verify" ? "Verify guest form" : "Reject guest form"}
      onClose={onClose}
      footer={
        mode === "verify" ? (
          <>
            <Btn tone="danger" onClick={() => setMode("reject")}>
              Reject
            </Btn>
            <Btn tone="gold" onClick={verify} disabled={busy}>
              {busy ? "Saving…" : "✓ Verify and check in"}
            </Btn>
          </>
        ) : (
          <>
            <Btn onClick={() => setMode("verify")}>Back</Btn>
            <Btn tone="danger" onClick={reject} disabled={busy || !reason.trim()}>
              {busy ? "Saving…" : "Reject"}
            </Btn>
          </>
        )
      }
    >
      {mode === "verify" ? (
        <>
          <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Sent by the guest{b.submittedAt ? ` at ${fmtStamp(b.submittedAt)}` : ""}. Match the ID photos with the guest at the desk, then confirm.
          </div>
          <div className="grid grid-cols-[96px_1fr] gap-x-2.5 gap-y-1 text-[13.5px] sm:grid-cols-[110px_1fr_110px_1fr]">
            <span className="text-slate-500">Name</span>
            <b>{displayName(b)}</b>
            <span className="text-slate-500">Mobile</span>
            <span>{maskPhone(b.mobile)}</span>
            <span className="text-slate-500">Guests</span>
            <span>{b.guestNames || b.guestCount}</span>
            <span className="text-slate-500">Stay</span>
            <span>
              {fmtShort(b.checkin)} → {fmtShort(b.checkout)} ({Math.max(1, daysBetween(b.checkin, b.checkout || addDays(b.checkin, 1)))} n)
            </span>
            <span className="text-slate-500">Booking</span>
            <span>
              <SourceBadge b={b} /> {b.bookingRef}
            </span>
            <span className="text-slate-500">From → To</span>
            <span>{b.from || b.to ? `${b.from || "—"} → ${b.to || "—"}` : "—"}</span>
          </div>
          <div className="mt-3">
            <Label>Room *</Label>
            <select
              className={inputCls(!!err.room)}
              value={room}
              onChange={(e) => {
                setRoom(e.target.value);
                setErr({});
              }}
            >
              <option value="">{free ? "Choose room" : "Checking free rooms…"}</option>
              {roomTypes(rooms).map((t) => (
                <optgroup key={t.type} label={t.type}>
                  {t.rooms.map((r) => (
                    <option key={r.room} value={r.room} disabled={!!free && !free.has(r.room) && r.room !== b.assignedRoom}>
                      {r.room}
                      {free && !free.has(r.room) ? " — not free" : avail && airbnbBlocked(avail.blocks, r.room, b.checkin, b.checkout || addDays(b.checkin, 1)) ? " — blocked on Airbnb" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <FieldError msg={err.room} />
          </div>
          <div className="mb-1.5 mt-3 text-[11px] font-bold tracking-wider text-slate-500">ID PHOTOS</div>
          <IdPhotos kyc={b.kyc} auto big />
          {err.general && <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err.general}</div>}
        </>
      ) : (
        <>
          <p className="mt-0 text-xs text-slate-500">
            {b.bookingRef
              ? `The booking goes back to “Pending check-in”. Ask ${displayName(b)} to fill the form again (same QR) or complete the check-in at the desk.`
              : `The form is marked rejected. Ask ${displayName(b)} to scan the walk-in QR again or complete the check-in at the desk.`}
          </p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {REJECT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`rounded-full border px-3 py-1.5 text-xs ${reason === r ? "border-[#16233f] bg-[#16233f] text-white" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <Label>Reason *</Label>
          <input className={inputCls(!reason.trim())} value={reason} onChange={(e) => setReason(e.target.value)} />
          {!reason.trim() && <FieldError msg="Add a reason" />}
          {err.general && <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err.general}</div>}
        </>
      )}
    </Modal>
  );
};

// ---------- room blocks ----------
const NOTE_CHIPS = ["Maintenance", "Deep cleaning", "Owner / family use", "Staff use"];
export const BlockDialog: React.FC<{ room: string; from: string; last: string; onClose: () => void; onDone: Done }> = ({ room, from: f0, last: l0, onClose, onDone }) => {
  const [from, setFrom] = useState(f0);
  const [last, setLast] = useState(l0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ dates?: string; note?: string; general?: string }>({});
  const save = async () => {
    const e: typeof err = {};
    if (!from || !last || last < from) e.dates = "Last night must be on or after the first night";
    if (!note.trim()) e.note = "Add a short note so the team knows why";
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const r = await api("addBlock", { room, from, to: last, note: note.trim() });
    setBusy(false);
    if (r.result === "success") onDone(`${room} blocked ${fmtShort(from)}${last > from ? " – " + fmtShort(last) : ""}`);
    else if (r.result === "error" && (r.field === "dates" || r.field === "note")) setErr({ [r.field]: r.message });
    else setErr({ general: errMsg(r) });
  };
  return (
    <Modal
      title={`Block ${room}`}
      size="sheet"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Block room"}
          </Btn>
        </>
      }
    >
      <p className="mt-0 text-xs text-slate-500">The room shows as not available on these nights. Remember to also block it on Airbnb, MakeMyTrip and Agoda.</p>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label>First night</Label>
          <input type="date" className={inputCls(!!err.dates)} value={from} onChange={(e) => (setFrom(e.target.value), setErr({}))} />
        </div>
        <div>
          <Label>Last night</Label>
          <input type="date" className={inputCls(!!err.dates)} value={last} min={from} onChange={(e) => (setLast(e.target.value), setErr({}))} />
        </div>
      </div>
      <FieldError msg={err.dates} />
      <div className="mt-3">
        <Label>Note *</Label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {NOTE_CHIPS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => (setNote(n), setErr({}))}
              className={`rounded-full border px-3 py-1.5 text-xs ${note === n ? "border-[#16233f] bg-[#16233f] text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {n}
            </button>
          ))}
        </div>
        <input className={inputCls(!!err.note)} placeholder="e.g. AC repair, geyser replacement" value={note} onChange={(e) => (setNote(e.target.value), setErr({}))} />
        <FieldError msg={err.note} />
      </div>
      {err.general && <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err.general}</div>}
    </Modal>
  );
};

export const ViewBlockDialog: React.FC<{ k: Block; onClose: () => void; onDone: Done }> = ({ k, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const unblock = async () => {
    setBusy(true);
    const r = await api("removeBlock", { id: k.id });
    setBusy(false);
    if (r.result === "success") onDone(`${k.room} unblocked`);
    else setErr(errMsg(r));
  };
  const n = daysBetween(k.from, k.to) + 1;
  const fromAirbnb = k.source === "airbnb";
  return (
    <Modal
      title={`${k.room} · blocked`}
      size="sheet"
      onClose={onClose}
      footer={
        fromAirbnb ? (
          <Btn onClick={onClose}>Close</Btn>
        ) : (
          <>
            <Btn tone="danger" onClick={unblock} disabled={busy}>
              {busy ? "Removing…" : "Unblock"}
            </Btn>
            <Btn onClick={onClose}>Close</Btn>
          </>
        )
      }
    >
      {fromAirbnb && (
        <p className="mb-3 mt-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          These nights are blocked in the Airbnb app. To open them, change the Airbnb calendar — it updates here within 15 minutes. You can still check a guest into this room.
        </p>
      )}
      <div className="grid grid-cols-[100px_1fr] gap-x-2.5 gap-y-1 text-[13.5px]">
        <span className="text-slate-500">Nights</span>
        <span>
          {fmtDay(k.from)} → {fmtDay(k.to)} ({n})
        </span>
        <span className="text-slate-500">Note</span>
        <b>{k.note}</b>
        <span className="text-slate-500">Blocked by</span>
        <span>{fromAirbnb ? "Airbnb calendar" : k.by}</span>
      </div>
      <FieldError msg={err || undefined} />
    </Modal>
  );
};

// ---------- cancel an advance booking ----------
export const CancelBookingDialog: React.FC<{ b: Booking; onClose: () => void; onDone: Done }> = ({ b, onClose, onDone }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const isGroup = /^GRP-/.test(b.bookingRef || "");
  const [all, setAll] = useState(isGroup);
  const go = async () => {
    setBusy(true);
    const r = await api<{ cancelled: number }>("cancelBooking", { id: b.id, reason: reason.trim(), all });
    setBusy(false);
    if (r.result === "success") onDone(r.cancelled > 1 ? `${r.cancelled} rooms cancelled · group ${b.bookingRef}` : `Booking cancelled · ${displayName(b)}`);
    else setErr(errMsg(r));
  };
  return (
    <Modal
      title="Cancel booking"
      size="sheet"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Keep booking</Btn>
          <Btn tone="danger" onClick={go} disabled={busy}>
            {busy ? "Cancelling…" : "Cancel booking"}
          </Btn>
        </>
      }
    >
      <p className="mt-0 text-sm">
        <b>{displayName(b)}</b> · {roomLabel(b)} · {fmtShort(b.checkin)} → {fmtShort(b.checkout)}
      </p>
      {Number(b.advanceAmount) > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Advance of ₹{b.advanceAmount} was received — settle any refund with the guest.</p>
      )}
      {isGroup && (
        <label className="mb-3 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#16233f]" checked={all} onChange={(e) => setAll(e.target.checked)} />
          <span>
            Cancel all rooms of group {b.bookingRef}
            <span className="block text-xs text-slate-500">Untick to cancel only {roomLabel(b)}.</span>
          </span>
        </label>
      )}
      <Label optional>Reason</Label>
      <input className={inputCls()} placeholder="e.g. Guest changed plans" value={reason} onChange={(e) => setReason(e.target.value)} />
      <FieldError msg={err || undefined} />
    </Modal>
  );
};

// ---------- choose what to do (phone + button / calendar dates) ----------
export const ChoiceDialog: React.FC<{
  title: string;
  options: { label: string; hint: string; onPick: () => void; tone?: "primary" | "default" }[];
  onClose: () => void;
}> = ({ title, options, onClose }) => (
  <Modal title={title} size="sheet" onClose={onClose}>
    <div className="space-y-2.5 pb-1">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          onClick={o.onPick}
          className={`w-full rounded-xl border px-4 py-3 text-left ${o.tone === "primary" ? "border-[#16233f] bg-[#16233f] text-white" : "border-slate-300 bg-white text-[#16233f]"}`}
        >
          <div className="text-[15px] font-bold">{o.label}</div>
          <div className={`text-xs ${o.tone === "primary" ? "text-slate-200" : "text-slate-500"}`}>{o.hint}</div>
        </button>
      ))}
    </div>
  </Modal>
);
