import React, { useEffect, useState } from "react";
import { apiPost, fileToResizedDataUrl } from "@/lib/frontdeskApi";
import { addDays, fmtDay, todayIso, validEmail, validPhone } from "@/lib/frontdeskUtils";
import Brand from "./Brand";
import GuestIdBlocks, { resizeGuests, scrollToFirstError, type GuestEntry } from "./GuestIdBlocks";
import { Btn, FieldError, Label, Stepper, inputCls } from "./ui";

// Public page opened from the guest QR: /skylight/frontdesk/?checkin=<id>.<key>  or  ?checkin=walkin
type BookingInfo = { name: string; platform: string; checkin: string; checkout: string; guests: string; ref: string; closed: string };

const GuestCheckIn: React.FC<{ code: string }> = ({ code }) => {
  const walkin = code === "walkin";
  const [id, key] = walkin ? ["", ""] : code.split(".");
  const [info, setInfo] = useState<BookingInfo | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(!walkin);
  const [sent, setSent] = useState(false);

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [checkout, setCheckout] = useState(addDays(todayIso(), 1));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [consent, setConsent] = useState(true);
  const [guests, setGuests] = useState<GuestEntry[]>([{ name: "", front: null, back: null }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Skylight Suites · Online check-in";
    if (walkin) return;
    apiPost<{ booking: BookingInfo }>({ action: "guestBooking", id, k: key })
      .then((r) => {
        setLoading(false);
        if (r.result === "success") {
          setInfo(r.booking);
          const n = Math.min(12, Math.max(1, Number(r.booking.guests) || 1));
          setGuests(Array.from({ length: n }, (_, i) => ({ name: i === 0 ? r.booking.name : "", front: null, back: null })));
        } else setLoadErr(r.result === "error" ? r.message || "This link is not valid." : "This link is not valid.");
      })
      .catch(() => {
        setLoading(false);
        setLoadErr("Could not connect. Please check your internet and reload this page.");
      });
  }, [walkin, id, key]);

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
      while (next.length < n) next.push({ name: "", front: null, back: null });
      return next;
    });

  const submit = async () => {
    setSubmitErr(null);
    const e: Record<string, string> = {};
    if (walkin && !name.trim()) e.name = "Enter your full name";
    if (!mobile.trim()) e.phone = "Enter your mobile number";
    else if (!validPhone(mobile)) e.phone = "Enter a 10-digit mobile number";
    if (!validEmail(email)) e.email = "Check the email address";
    if (walkin && !(checkout > todayIso())) e.checkout = "Choose your check-out date";
    guests.forEach((g, i) => {
      if (!g.name.trim()) e[`gn${i}`] = "Enter the name as on the ID";
      if (!g.front) e[`gf${i}`] = "Add the front of the ID";
    });
    setErrors(e);
    if (Object.keys(e).length) {
      scrollToFirstError();
      return;
    }
    setBusy(true);
    try {
      const payloadGuests = await resizeGuests(guests, (f) => fileToResizedDataUrl(f));
      const r = await apiPost({
        action: "guestSubmit",
        walkin,
        id,
        k: key,
        primaryName: walkin ? name.trim() : info?.name,
        mobile: mobile.trim(),
        email: email.trim(),
        checkout,
        from: from.trim(),
        to: to.trim(),
        consent,
        guests: payloadGuests,
      });
      if (r.result === "success") setSent(true);
      else if (r.result === "error" && r.field === "mobile") setErr("phone", r.message || "Check the mobile number");
      else if (r.result === "error" && r.field === "checkout") setErr("checkout", r.message || "Choose your check-out date");
      else setSubmitErr(r.result === "error" ? r.message || "Could not send. Please try again." : "Could not send. Please try again.");
    } catch {
      setSubmitErr("Could not send. Please check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  const errCount = Object.keys(errors).length;
  const shell = (body: React.ReactNode) => (
    <div className="min-h-screen bg-[#f4f6fa]">
      <header className="flex justify-center bg-[#16233f] px-4 py-4">
        <Brand subtitle="Online check-in" />
      </header>
      <main className="mx-auto max-w-xl px-3 py-4">{body}</main>
    </div>
  );

  if (loading) return shell(<div className="py-10 text-center text-sm text-slate-500">Loading your booking…</div>);
  if (loadErr) return shell(<div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadErr}</div>);
  if (info?.closed) return shell(<div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">{info.closed} Please speak to the front desk if you need help.</div>);
  if (sent)
    return shell(
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">✓</div>
        <h2 className="mt-3 text-lg font-bold text-[#16233f]">Thank you!</h2>
        <p className="mt-1 text-sm text-slate-600">Your details have been sent. The front desk will check your ID and hand over your room.</p>
      </div>,
    );

  return shell(
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      {info ? (
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed">
          <div className="text-[15px] font-bold text-[#16233f]">Welcome{info.name ? `, ${info.name}` : ""}</div>
          Your {info.platform} booking · {fmtDay(info.checkin)} → {fmtDay(info.checkout)}
          {info.ref && <div className="text-xs text-slate-500">Ref {info.ref}</div>}
        </div>
      ) : (
        <>
          <div className="mb-3">
            <Label>Your full name *</Label>
            <input
              className={inputCls(!!errors.name)}
              data-err={errors.name ? "1" : undefined}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErr("name", null);
                setGuests((g) => [{ ...g[0], name: e.target.value }, ...g.slice(1)]);
              }}
            />
            <FieldError msg={errors.name} />
          </div>
          <div className="mb-3">
            <Label>Check-out date *</Label>
            <input
              type="date"
              className={inputCls(!!errors.checkout)}
              data-err={errors.checkout ? "1" : undefined}
              min={addDays(todayIso(), 1)}
              value={checkout}
              onChange={(e) => {
                setCheckout(e.target.value);
                setErr("checkout", null);
              }}
            />
            <FieldError msg={errors.checkout} />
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
        <Label>ID photos for every guest</Label>
        <GuestIdBlocks guests={guests} errors={errors} onError={setErr} onChange={(i, patch) => setGuests((g) => g.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))} />
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div>
          <Label optional>Coming from</Label>
          <input className={inputCls()} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label optional>Heading to</Label>
          <input className={inputCls()} value={to} onChange={(e) => setTo(e.target.value)} />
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
      <label className="mb-3 flex items-start gap-2 text-[12.5px] text-slate-600">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#16233f]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I agree to receive messages from Skylight Suites about my stay.
      </label>
      {errCount > 0 && <div className="mb-2 text-xs font-medium text-red-600">⚠ {errCount} field{errCount > 1 ? "s need" : " needs"} attention — marked in red above.</div>}
      {submitErr && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{submitErr}</div>}
      <Btn tone="gold" block onClick={submit} disabled={busy}>
        {busy ? "Sending…" : "Send to front desk"}
      </Btn>
      <p className="mt-2 text-center text-[11px] text-slate-400">Your ID photos are stored securely and used only for guest registration.</p>
    </div>,
  );
};

export default GuestCheckIn;
