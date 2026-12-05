import React, { useEffect, useMemo, useState } from "react";
import { QrCode } from "lucide-react";
import { api, errMsg, fileToResizedDataUrl, type Block, type Booking, type Room } from "@/lib/frontdeskApi";
import {
  addDays,
  airbnbBlocked,
  displayName,
  fmtDay,
  freeRooms,
  inr,
  nights,
  roomTypes,
  todayIso,
  validEmail,
  validPhone,
} from "@/lib/frontdeskUtils";
import GuestIdBlocks, { resizeGuests, scrollToFirstError, type GuestEntry } from "./GuestIdBlocks";
import { Btn, FieldError, Label, Modal, SourceBadge, Stepper, inputCls } from "./ui";

const PAY_MODES = ["UPI", "Cash", "Card"] as const;
const OTA_RE = /airbnb|make\s?my\s?trip|goibibo|mmt|agoda|booking\.?com/i;
const SOURCES = ["Direct", "Google", "Airbnb", "MakeMyTrip", "Agoda", "Booking.com", "Other"] as const;

type Props = {
  booking: Booking | null; // null = new walk-in / direct check-in
  rooms: Room[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onShowQr: (b: Booking | null) => void;
};

const blankGuest = (name = ""): GuestEntry => ({ name, front: null, back: null });

const CheckInForm: React.FC<Props> = ({ booking: b, rooms, onClose, onSaved, onShowQr }) => {
  const today = todayIso();
  const [checkinNew, setCheckinNew] = useState(today); // new check-ins can be backdated
  const checkin = b?.checkin || checkinNew;
  const [name, setName] = useState("");
  const [source, setSource] = useState<(typeof SOURCES)[number]>("Direct");
  const [sourceOther, setSourceOther] = useState("");
  // Direct / walk-in check-ins must record the money taken; OTA bookings were paid online
  const [checkout, setCheckout] = useState(b?.checkout || addDays(today, 1));
  const [mobile, setMobile] = useState(b?.mobile || "");
  const [email, setEmail] = useState(b?.email || "");
  const [room, setRoom] = useState(b?.assignedRoom || "");
  const advTotal = Number(b?.totalAmount) || 0;
  const advBalance = advTotal > 0 ? Math.max(0, advTotal - (Number(b?.advanceAmount) || 0)) : 0;
  const [amount, setAmount] = useState(advBalance > 0 ? String(advBalance) : "");
  const [payMode, setPayMode] = useState("");
  const amountRequired = b ? (advTotal > 0 ? advBalance > 0 : !OTA_RE.test(b.platform || b.source || "")) : source === "Direct" || source === "Google" || source === "Other";
  const [from, setFrom] = useState(b?.from || "");
  const [to, setTo] = useState(b?.to || "");
  const [consent, setConsent] = useState(true);
  const initialCount = Math.min(12, Math.max(1, Number(b?.guestCount) || 1));
  const knownName = b && !/ guest$/.test(displayName(b)) ? displayName(b) : "";
  const [guests, setGuests] = useState<GuestEntry[]>(() =>
    Array.from({ length: initialCount }, (_, i) => blankGuest(i === 0 ? knownName : "")),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // availability for the room picker
  const [avail, setAvail] = useState<{ bookings: Booking[]; blocks: Block[] } | null>(null);
  useEffect(() => {
    let live = true;
    api<{ rows: Booking[]; blocks: Block[] }>("bookings", { from: checkin, to: checkout }).then((r) => {
      if (live && r.result === "success") setAvail({ bookings: r.rows || [], blocks: r.blocks || [] });
    });
    return () => {
      live = false;
    };
  }, [checkin, checkout]);
  const free = useMemo(
    () => (avail ? freeRooms(rooms, avail.bookings, avail.blocks, checkin, checkout, b?.id) : null),
    [avail, rooms, checkin, checkout, b?.id],
  );

  const setErr = (k: string, msg: string | null) =>
    setErrors((e) => {
      const n = { ...e };
      if (msg) n[k] = msg;
      else delete n[k];
      return n;
    });
  const setCount = (n: number) =>
    setGuests((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push(blankGuest());
      return next;
    });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!b && !name.trim()) e.name = "Enter the guest’s full name";
    if (!b && source === "Other" && !sourceOther.trim()) e.sourceOther = "Type the booking source";
    if (!b && !(checkinNew <= today)) e.checkin = "Check-in can't be a future date";
    if (!b && !(checkout > checkin)) e.checkout = "Check-out must be after check-in";
    if (!mobile.trim()) e.phone = "Enter the mobile number";
    else if (!validPhone(mobile)) e.phone = "Enter a 10-digit mobile number";
    if (!validEmail(email)) e.email = "Check the email address";
    if (!room) e.room = "Choose the room";
    else if (free && !free.has(room)) e.room = `${room} is not free for these dates`;
    // amount collected: required for direct check-ins, optional extra for OTA bookings
    const amt = Number(amount);
    if (amountRequired && !(amt > 0)) e.amount = "Enter the amount collected";
    else if (amount.trim() && !(amt > 0)) e.amount = "Enter a valid amount";
    if (amt > 0 && !payMode) e.payMode = "Choose how the guest paid";
    guests.forEach((g, i) => {
      if (!g.name.trim()) e[`gn${i}`] = "Enter the name as on the ID";
      if (!g.front) e[`gf${i}`] = "Add the front of the ID";
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    setSubmitError(null);
    if (!validate()) {
      scrollToFirstError();
      return;
    }
    setBusy(true);
    try {
      const payloadGuests = await resizeGuests(guests, (f) => fileToResizedDataUrl(f));
      const platform = b ? b.platform : source === "Other" ? `Other: ${sourceOther.trim()}` : source;
      const res = await api("checkin", {
        id: b?.id || "",
        bookingRef: b?.bookingRef || "",
        primaryName: b ? payloadGuests[0]?.name || b.primaryName : name.trim(),
        guestCount: guests.length,
        mobile: mobile.trim(),
        email: email.trim(),
        checkin,
        checkout,
        platform,
        room,
        deskAmount: Number(amount) > 0 ? Number(amount) : "",
        deskMode: Number(amount) > 0 ? payMode : "",
        from: from.trim(),
        to: to.trim(),
        consent: consent ? "Yes" : "No",
        submittedAt: new Date().toISOString(),
        guests: payloadGuests,
      });
      if (res.result === "success") {
        onSaved(`Checked in · ${room}`);
        return;
      }
      if (res.result === "error" && res.field === "room") {
        setErr("room", res.message || "Room not free");
        scrollToFirstError();
      } else if (res.result === "error" && (res.field === "checkin" || res.field === "checkout")) {
        setErr(res.field, res.message || "Check the dates");
        scrollToFirstError();
      } else if (res.result === "error" && (res.field === "deskAmount" || res.field === "deskMode")) {
        setErr(res.field === "deskAmount" ? "amount" : "payMode", res.message || "Check the payment");
        scrollToFirstError();
      } else setSubmitError(errMsg(res, "Could not save. Please try again."));
    } catch {
      setSubmitError("Could not read a photo. Please retake it and try again.");
    } finally {
      setBusy(false);
    }
  };

  const errCount = Object.keys(errors).length;
  return (
    <Modal
      title={b ? "Complete check-in" : "New check-in"}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Save check-in"}
          </Btn>
        </>
      }
    >
      {b ? (
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed">
          <div className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-[#16233f]">
            {displayName(b)} <SourceBadge b={b} />
          </div>
          {fmtDay(b.checkin)} → {fmtDay(b.checkout)} · {nights(b)} night{nights(b) === 1 ? "" : "s"}
          <div className="text-xs text-slate-500">
            {b.bookingRef}
            {advTotal > 0
              ? ` · Total ${inr(String(advTotal))} · Advance ${inr(b.advanceAmount)}${b.advanceMode ? " " + b.advanceMode : ""} · Balance ${inr(String(advBalance))}`
              : b.amountPaid
                ? ` · ${inr(b.amountPaid)}`
                : ""}
            {b.payment ? ` · ${b.payment}` : ""}
          </div>
        </div>
      ) : null}
      {(!b || b.guestKey) && (
        <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-[#e8cf96] bg-[#fbf1dc] px-3 py-2 text-[12.5px] text-[#5b420c]">
          <span>{b ? "Guest can fill this on their own phone." : "Busy desk? Let the guest fill it on their phone."}</span>
          <Btn size="sm" className="ml-auto shrink-0" onClick={() => onShowQr(b)}>
            <QrCode className="h-4 w-4" /> Show QR
          </Btn>
        </div>
      )}

      {!b && (
        <>
          <div className="mb-3">
            <Label>Primary guest full name *</Label>
            <input
              className={inputCls(!!errors.name)}
              data-err={errors.name ? "1" : undefined}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErr("name", null);
                setGuests((g) => (g.length ? [{ ...g[0], name: e.target.value }, ...g.slice(1)] : g));
              }}
            />
            <FieldError msg={errors.name} />
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <div>
              <Label>Booking source</Label>
              <select className={inputCls()} value={source} onChange={(e) => setSource(e.target.value as (typeof SOURCES)[number])}>
                {SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {source === "Other" && (
                <>
                  <input
                    className={`${inputCls(!!errors.sourceOther)} mt-1.5`}
                    data-err={errors.sourceOther ? "1" : undefined}
                    placeholder="Which?"
                    value={sourceOther}
                    onChange={(e) => {
                      setSourceOther(e.target.value);
                      setErr("sourceOther", null);
                    }}
                  />
                  <FieldError msg={errors.sourceOther} />
                </>
              )}
            </div>
            <div>
              <Label>Check-in *</Label>
              <input
                type="date"
                className={inputCls(!!errors.checkin)}
                data-err={errors.checkin ? "1" : undefined}
                max={today}
                value={checkinNew}
                onChange={(e) => {
                  const v = e.target.value;
                  setCheckinNew(v);
                  setErr("checkin", null);
                  if (v && checkout <= v) setCheckout(addDays(v, 1));
                }}
              />
              <FieldError msg={errors.checkin} />
            </div>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <div>
              <Label>Check-out *</Label>
              <input
                type="date"
                className={inputCls(!!errors.checkout)}
                data-err={errors.checkout ? "1" : undefined}
                min={addDays(checkin, 1)}
                value={checkout}
                onChange={(e) => {
                  setCheckout(e.target.value);
                  setErr("checkout", null);
                }}
              />
              <FieldError msg={errors.checkout} />
            </div>
            <div className="self-end pb-1 text-[11.5px] leading-snug text-slate-500">
              {checkinNew < today
                ? checkout < today
                  ? "Past stay — it will be saved as checked out."
                  : "Backdated check-in."
                : "Check-in today. Pick an earlier date for a past stay."}
            </div>
          </div>
        </>
      )}

      <div className="mb-3 grid grid-cols-[1fr_auto] gap-2.5">
        <div className="min-w-0">
          <Label>Mobile *</Label>
          <input
            className={inputCls(!!errors.phone)}
            data-err={errors.phone ? "1" : undefined}
            inputMode="tel"
            placeholder="10-digit mobile"
            value={mobile}
            onChange={(e) => {
              setMobile(e.target.value);
              setErr("phone", null);
            }}
          />
          <FieldError msg={errors.phone} />
        </div>
        <div>
          <Label>Guests *</Label>
          <Stepper value={guests.length} onChange={setCount} />
        </div>
      </div>

      <div className="mb-3">
        <Label>Room *</Label>
        <select
          className={inputCls(!!errors.room)}
          data-err={errors.room ? "1" : undefined}
          value={room}
          onChange={(e) => {
            setRoom(e.target.value);
            setErr("room", null);
          }}
        >
          <option value="">{free ? "Choose room" : "Checking free rooms…"}</option>
          {roomTypes(rooms).map((t) => (
            <optgroup key={t.type} label={t.type}>
              {t.rooms.map((r) => {
                const busyRoom = free ? !free.has(r.room) : false;
                return (
                  <option key={r.room} value={r.room} disabled={busyRoom && r.room !== b?.assignedRoom}>
                    {r.room}
                    {busyRoom ? " — not free" : avail && airbnbBlocked(avail.blocks, r.room, checkin, checkout) ? " — blocked on Airbnb" : ""}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
        {b && !b.assignedRoom && !errors.room && (
          <div className="mt-1 text-[11.5px] text-slate-500">{b.roomType ? `Booked as ${b.roomType} — pick which room.` : "Pick the room."}</div>
        )}
        <FieldError msg={errors.room} />
      </div>

      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
        <div className="min-w-0">
          <Label optional={!amountRequired}>{advBalance > 0 ? "Balance collected (₹) *" : amountRequired ? "Amount collected (₹) *" : "Extra collected at desk (₹)"}</Label>
          <input
            className={inputCls(!!errors.amount)}
            data-err={errors.amount ? "1" : undefined}
            inputMode="decimal"
            placeholder="e.g. 2200"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.]/g, ""));
              setErr("amount", null);
            }}
          />
          <FieldError msg={errors.amount} />
        </div>
        <div>
          <Label>{amountRequired || Number(amount) > 0 ? "Paid by *" : "Paid by"}</Label>
          <div data-err={errors.payMode ? "1" : undefined} className={`inline-flex h-[42px] overflow-hidden rounded-lg border ${errors.payMode ? "border-red-500" : "border-slate-300"}`}>
            {PAY_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setPayMode(m);
                  setErr("payMode", null);
                }}
                className={`px-3 text-sm font-semibold ${payMode === m ? "bg-[#16233f] text-white" : "bg-white text-[#16233f]"} border-l border-slate-300 first:border-l-0`}
              >
                {m}
              </button>
            ))}
          </div>
          <FieldError msg={errors.payMode} />
        </div>
      </div>

      <div className="mb-3">
        <Label>ID photos</Label>
        <GuestIdBlocks
          guests={guests}
          errors={errors}
          onError={setErr}
          onChange={(i, patch) => setGuests((g) => g.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))}
        />
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label optional>Coming from</Label>
          <input className={inputCls()} placeholder="City" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label optional>Heading to</Label>
          <input className={inputCls()} placeholder="City" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div className="mb-3">
        <Label optional>Email</Label>
        <input
          className={inputCls(!!errors.email)}
          data-err={errors.email ? "1" : undefined}
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErr("email", null);
          }}
        />
        <FieldError msg={errors.email} />
      </div>
      <label className="mb-1 flex items-start gap-2 text-[12.5px] text-slate-600">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#16233f]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        Guest agrees to receive messages from Skylight Suites about this booking.
      </label>
      {errCount > 0 && <div className="mt-2 text-xs font-medium text-red-600">⚠ {errCount} field{errCount > 1 ? "s need" : " needs"} attention — marked in red above.</div>}
      {submitError && <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</div>}
    </Modal>
  );
};

export default CheckInForm;
