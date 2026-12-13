import React, { useEffect, useMemo, useState } from "react";
import { api, errMsg, type Block, type Booking, type Room } from "@/lib/frontdeskApi";
import { addDays, airbnbBlocked, daysBetween, freeRooms, inr, roomTypes, todayIso, validEmail, validPhone } from "@/lib/frontdeskUtils";
import { scrollToFirstError } from "./GuestIdBlocks";
import { Btn, FieldError, Label, Modal, Stepper, inputCls } from "./ui";

// Advance booking (direct / Google / other). No ID photos now — they are taken at "Complete check-in" when the guest arrives.
const SOURCES = ["Direct", "Google", "Other"] as const;
const PAY_MODES = ["UPI", "Cash", "Card"] as const;

type Props = {
  rooms: Room[];
  prefill?: { room?: string; from?: string; checkout?: string };
  onClose: () => void;
  onSaved: (msg: string) => void;
};

const NewBookingForm: React.FC<Props> = ({ rooms, prefill, onClose, onSaved }) => {
  const today = todayIso();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState<(typeof SOURCES)[number]>("Direct");
  const [sourceOther, setSourceOther] = useState("");
  const [checkin, setCheckin] = useState(prefill?.from && prefill.from >= today ? prefill.from : today);
  const [checkout, setCheckout] = useState(prefill?.checkout && prefill.checkout > checkin ? prefill.checkout : addDays(prefill?.from && prefill.from >= today ? prefill.from : today, 1));
  const [guests, setGuests] = useState(2);
  const [picked, setPicked] = useState<string[]>(prefill?.room ? [prefill.room] : []);
  const [total, setTotal] = useState("");
  const [advance, setAdvance] = useState("");
  const [advMode, setAdvMode] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [avail, setAvail] = useState<{ bookings: Booking[]; blocks: Block[] } | null>(null);
  useEffect(() => {
    let live = true;
    setAvail(null);
    if (!(checkout > checkin)) return;
    api<{ rows: Booking[]; blocks: Block[] }>("bookings", { from: checkin, to: checkout }).then((r) => {
      if (live && r.result === "success") setAvail({ bookings: r.rows || [], blocks: r.blocks || [] });
    });
    return () => {
      live = false;
    };
  }, [checkin, checkout]);
  const free = useMemo(() => (avail ? freeRooms(rooms, avail.bookings, avail.blocks, checkin, checkout) : null), [avail, rooms, checkin, checkout]);

  const setErr = (k: string, msg: string | null) =>
    setErrors((e) => {
      const n = { ...e };
      if (msg) n[k] = msg;
      else delete n[k];
      return n;
    });

  const nights = checkout > checkin ? daysBetween(checkin, checkout) : 0;
  const totalN = Number(total) || 0;
  const advN = Number(advance) || 0;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Enter the guest’s name";
    if (!mobile.trim()) e.phone = "Enter the mobile number";
    else if (!validPhone(mobile)) e.phone = "Enter a 10-digit mobile number";
    if (!validEmail(email)) e.email = "Check the email address";
    if (source === "Other" && !sourceOther.trim()) e.sourceOther = "Type the booking source";
    if (!(checkin >= today)) e.checkin = "Check-in must be today or later";
    if (!(checkout > checkin)) e.checkout = "Check-out must be after check-in";
    const notFree = free ? picked.filter((r) => !free.has(r)) : [];
    if (!picked.length) e.room = "Choose at least one room";
    else if (notFree.length) e.room = `${notFree.join(", ")} ${notFree.length > 1 ? "are" : "is"} not free for these dates`;
    if (!(totalN > 0)) e.total = "Enter the total amount agreed";
    if (advance.trim() && advN > totalN && totalN > 0) e.advance = "Advance can’t be more than the total";
    if (advN > 0 && !advMode) e.advanceMode = "Choose how the advance was paid";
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
    const r = await api("addBooking", {
      primaryName: name.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      platform: source === "Other" ? `Other: ${sourceOther.trim()}` : source,
      checkin,
      checkout,
      guestCount: guests,
      rooms: picked,
      room: picked[0],
      total: totalN,
      advance: advN,
      advanceMode: advN > 0 ? advMode : "",
      note: note.trim(),
    });
    setBusy(false);
    if (r.result === "success") {
      onSaved(`Booking saved · ${picked.join(", ")} · ${checkin === today ? "today" : checkin}`);
      return;
    }
    const map: Record<string, string> = { name: "name", phone: "phone", checkin: "checkin", checkout: "checkout", room: "room", total: "total", advance: "advance", advanceMode: "advanceMode" };
    if (r.result === "error" && r.field && map[r.field]) {
      setErr(map[r.field], r.message || "Please check");
      scrollToFirstError();
    } else setSubmitError(errMsg(r, "Could not save the booking. Please try again."));
  };

  const errCount = Object.keys(errors).length;
  const field = (k: string) => ({ "data-err": errors[k] ? "1" : undefined });

  return (
    <Modal
      title="New booking"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Save booking"}
          </Btn>
        </>
      }
    >
      <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] text-slate-600">
        For direct, phone and Google bookings for today or a future date. ID photos are taken when the guest arrives (Complete check-in).
      </div>

      <div className="mb-3">
        <Label>Guest name *</Label>
        <input className={inputCls(!!errors.name)} {...field("name")} value={name} onChange={(e) => (setName(e.target.value), setErr("name", null))} />
        <FieldError msg={errors.name} />
      </div>
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
        <div className="min-w-0">
          <Label>Mobile *</Label>
          <input className={inputCls(!!errors.phone)} {...field("phone")} inputMode="tel" placeholder="10-digit mobile" value={mobile} onChange={(e) => (setMobile(e.target.value), setErr("phone", null))} />
          <FieldError msg={errors.phone} />
        </div>
        <div>
          <Label>{picked.length > 1 ? "Guests (all rooms) *" : "Guests *"}</Label>
          <Stepper value={guests} onChange={setGuests} />
        </div>
      </div>
      <div className="mb-3">
        <Label>Booking source</Label>
        <select className={inputCls()} value={source} onChange={(e) => setSource(e.target.value as (typeof SOURCES)[number])}>
          {SOURCES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {source === "Other" && (
          <>
            <input className={`${inputCls(!!errors.sourceOther)} mt-1.5`} {...field("sourceOther")} placeholder="Which?" value={sourceOther} onChange={(e) => (setSourceOther(e.target.value), setErr("sourceOther", null))} />
            <FieldError msg={errors.sourceOther} />
          </>
        )}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label>Check-in *</Label>
          <input
            type="date"
            className={inputCls(!!errors.checkin)}
            {...field("checkin")}
            min={today}
            value={checkin}
            onChange={(e) => {
              const v = e.target.value;
              setCheckin(v);
              setErr("checkin", null);
              if (v && checkout <= v) setCheckout(addDays(v, 1));
            }}
          />
          <FieldError msg={errors.checkin} />
        </div>
        <div>
          <Label>Check-out *</Label>
          <input type="date" className={inputCls(!!errors.checkout)} {...field("checkout")} min={addDays(checkin, 1)} value={checkout} onChange={(e) => (setCheckout(e.target.value), setErr("checkout", null))} />
          <FieldError msg={errors.checkout} />
        </div>
      </div>
      <div className="mb-3">
        <Label>Rooms * <span className="font-normal text-slate-400">· tap one or more · {nights} night{nights === 1 ? "" : "s"}</span></Label>
        <div {...field("room")} className={`rounded-xl border p-2.5 ${errors.room ? "border-red-500 bg-red-50/40" : "border-slate-200"}`}>
          {!free && <div className="py-1 text-xs text-slate-500">Checking free rooms…</div>}
          {free &&
            roomTypes(rooms).map((t) => (
              <div key={t.type} className="mb-1.5 last:mb-0">
                <div className="mb-1 text-[11px] font-bold tracking-wider text-slate-500">{t.type.toUpperCase()}</div>
                <div className="flex flex-wrap gap-1.5">
                  {t.rooms.map((r) => {
                    const busyRoom = !free.has(r.room);
                    const on = picked.includes(r.room);
                    const ab = !busyRoom && avail && airbnbBlocked(avail.blocks, r.room, checkin, checkout);
                    return (
                      <button
                        key={r.room}
                        type="button"
                        disabled={busyRoom && !on}
                        onClick={() => {
                          setPicked((p) => (p.includes(r.room) ? p.filter((x) => x !== r.room) : [...p, r.room]));
                          setErr("room", null);
                        }}
                        className={`min-h-[38px] rounded-lg border px-3 text-[13px] font-semibold ${
                          on ? "border-[#16233f] bg-[#16233f] text-white" : busyRoom ? "border-slate-200 bg-slate-100 text-slate-400 line-through" : "border-slate-300 bg-white text-[#16233f]"
                        }`}
                        title={busyRoom ? "Not free" : ab ? "Blocked on Airbnb" : ""}
                      >
                        {on ? "✓ " : ""}
                        {r.room}
                        {ab ? " ·A" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
        </div>
        {picked.length > 1 && (
          <div className="mt-1 text-[11.5px] text-slate-500">
            {picked.length} rooms — saved as one group; total, advance and guests are split across the rooms. Each room is checked in separately on arrival.
          </div>
        )}
        <FieldError msg={errors.room} />
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label>Total agreed (₹) *</Label>
          <input className={inputCls(!!errors.total)} {...field("total")} inputMode="decimal" placeholder="e.g. 4400" value={total} onChange={(e) => (setTotal(e.target.value.replace(/[^\d.]/g, "")), setErr("total", null))} />
          <FieldError msg={errors.total} />
        </div>
        <div>
          <Label optional>Advance received (₹)</Label>
          <input className={inputCls(!!errors.advance)} {...field("advance")} inputMode="decimal" placeholder="0" value={advance} onChange={(e) => (setAdvance(e.target.value.replace(/[^\d.]/g, "")), setErr("advance", null))} />
          <FieldError msg={errors.advance} />
        </div>
      </div>
      {advN > 0 && (
        <div className="mb-3">
          <Label>Advance paid by *</Label>
          <div {...field("advanceMode")} className={`inline-flex h-[42px] overflow-hidden rounded-lg border ${errors.advanceMode ? "border-red-500" : "border-slate-300"}`}>
            {PAY_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => (setAdvMode(m), setErr("advanceMode", null))}
                className={`border-l border-slate-300 px-3 text-sm font-semibold first:border-l-0 ${advMode === m ? "bg-[#16233f] text-white" : "bg-white text-[#16233f]"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <FieldError msg={errors.advanceMode} />
        </div>
      )}
      {totalN > 0 && (
        <div className="mb-3 text-[12.5px] text-slate-600">
          Balance to collect at check-in: <b className="text-[#16233f]">{inr(String(Math.max(0, totalN - advN)))}</b>
        </div>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label optional>Email</Label>
          <input className={inputCls(!!errors.email)} {...field("email")} inputMode="email" value={email} onChange={(e) => (setEmail(e.target.value), setErr("email", null))} />
          <FieldError msg={errors.email} />
        </div>
        <div>
          <Label optional>Note</Label>
          <input className={inputCls()} placeholder="e.g. Early arrival" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      {errCount > 0 && <div className="mt-1 text-xs font-medium text-red-600">⚠ {errCount} field{errCount > 1 ? "s need" : " needs"} attention — marked in red above.</div>}
      {submitError && <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</div>}
    </Modal>
  );
};

export default NewBookingForm;
