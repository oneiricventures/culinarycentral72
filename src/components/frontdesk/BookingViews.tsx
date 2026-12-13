import React from "react";
import { Phone, QrCode, MessageCircle } from "lucide-react";
import type { Booking } from "@/lib/frontdeskApi";
import {
  displayName,
  fmtShort,
  fmtStamp,
  inr,
  isOpen,
  maskEmail,
  maskPhone,
  nights,
  parseKyc,
  platformOf,
  roomLabel,
  statusOf,
  t12,
  telLink,
  todayIso,
  waLink,
  addDays,
  balanceDue,
  isAdvance,
} from "@/lib/frontdeskUtils";
import IdPhotos from "./IdPhotos";
import { Btn, SourceBadge, StatusBadge } from "./ui";

export type Actions = {
  details: (b: Booking) => void;
  complete: (b: Booking) => void;
  qr: (b: Booking) => void;
  checkout: (b: Booking) => void;
  verify: (b: Booking) => void;
  cancel?: (b: Booking) => void;
  ack?: (b: Booking) => void;
};

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---------- compact card (Home lists) ----------
export const BookingCard: React.FC<{ b: Booking; a: Actions; attention?: boolean }> = ({ b, a, attention }) => {
  const s = statusOf(b);
  const today = todayIso();
  const guests = Number(b.guestCount) || 0;
  let meta = `${roomLabel(b)}${guests ? " · " + plural(guests, "guest") : ""} · ${fmtShort(b.checkin)} → ${fmtShort(b.checkout)}`;
  if (s === "verify") meta = `Guest form received · ${meta}`;
  if (s === "checkedin" && b.checkout < today) meta = `Check-out was due ${fmtShort(b.checkout)} · ${meta}`;
  if (s === "checkedout" && b.checkedOutAt) meta += ` · out at ${t12(b.checkedOutAt.split(" ")[1])}`;
  if (isAdvance(b) && isOpen(b) && Number(b.totalAmount) > 0) meta += balanceDue(b) > 0 ? ` · Balance ₹${balanceDue(b).toLocaleString("en-IN")}` : " · Paid in full";
  if (s === "cancelled" && /cancellation/i.test(b.payment || "")) meta += ` · ${(b.payment || "").split("|").pop()?.trim()}`;
  return (
    <div className={`mb-2.5 rounded-xl border border-slate-200 bg-white p-3 ${attention ? "border-l-4 border-l-[#c9a24b]" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className="mr-1 text-left text-[15px] font-bold text-[#16233f] hover:underline" onClick={() => a.details(b)}>
          {displayName(b)}
        </button>
        <SourceBadge b={b} />
        <StatusBadge b={b} />
      </div>
      <div className="mt-1 text-[12.5px] leading-relaxed text-slate-500">{meta}</div>
      {attention && s === "cancelled" && a.ack && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Btn tone="primary" size="sm" onClick={() => a.ack && a.ack(b)}>
            ✓ Got it
          </Btn>
          <Btn size="sm" onClick={() => a.details(b)}>
            Details
          </Btn>
        </div>
      )}
      {s !== "cancelled" && s !== "rejected" && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {s === "verify" && (
            <Btn tone="gold" size="sm" onClick={() => a.verify(b)}>
              Verify ID &amp; check in
            </Btn>
          )}
          {isOpen(b) && b.checkin <= today && (
            <Btn tone="primary" size="sm" onClick={() => a.complete(b)}>
              Complete check-in
            </Btn>
          )}
          {isOpen(b) && b.guestKey && b.checkin <= addDays(today, 7) && (
            <Btn size="sm" onClick={() => a.qr(b)}>
              <QrCode className="h-4 w-4" /> Guest QR
            </Btn>
          )}
          {s === "checkedin" && b.checkout <= today && (
            <Btn tone="primary" size="sm" onClick={() => a.checkout(b)}>
              Mark checked out
            </Btn>
          )}
          {s === "checkedin" && b.checkout > today && (
            <Btn size="sm" onClick={() => a.checkout(b)}>
              Check out early
            </Btn>
          )}
          {b.mobile && s !== "checkedout" && (
            <a href={telLink(b.mobile)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-[13px] font-semibold text-[#16233f]">
              <Phone className="h-4 w-4" /> Call
            </a>
          )}
          <Btn size="sm" onClick={() => a.details(b)}>
            Details
          </Btn>
        </div>
      )}
    </div>
  );
};

// ---------- full details card ----------
const KV: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <>
    <span className="text-slate-500">{k}</span>
    <span className="min-w-0 break-words">{children || "—"}</span>
  </>
);
const Sec: React.FC<{ t: string; children: React.ReactNode }> = ({ t, children }) => (
  <div className="mb-2.5">
    <div className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500">{t}</div>
    {children}
  </div>
);

export const BookingDetails: React.FC<{ b: Booking; a: Actions }> = ({ b, a }) => {
  const s = statusOf(b);
  const n = nights(b);
  const { reservation } = parseKyc(b.kyc);
  const p = platformOf(b);
  const notes = (b.notes || "").split("\n").filter(Boolean);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <span className={`text-lg font-bold text-[#16233f] ${s === "cancelled" ? "line-through" : ""}`}>{displayName(b)}</span>
        <SourceBadge b={b} />
        <StatusBadge b={b} />
        <span className="w-full text-[13.5px] font-bold text-[#16233f] sm:ml-auto sm:w-auto">
          {fmtShort(b.checkin)} → {fmtShort(b.checkout)}
          {n ? ` · ${plural(n, "night")}` : ""}
        </span>
      </div>
      <div className="grid gap-x-7 gap-y-1 sm:grid-cols-2">
        <div>
          <Sec t="STAY">
            <div className="grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-1 text-[13.5px] leading-normal sm:grid-cols-[118px_1fr]">
              <KV k="Room">{roomLabel(b)}</KV>
              <KV k="Guests">{b.guestCount}</KV>
              {b.guestNames && <KV k="Guest names">{b.guestNames}</KV>}
            </div>
          </Sec>
          <Sec t="GUEST">
            <div className="grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-1 text-[13.5px] leading-normal sm:grid-cols-[118px_1fr]">
              <KV k="Phone">{b.mobile ? maskPhone(b.mobile) : ""}</KV>
              <KV k="Email">{b.email ? maskEmail(b.email) : ""}</KV>
              <KV k="From → To">{b.from || b.to ? `${b.from || "—"} → ${b.to || "—"}` : ""}</KV>
            </div>
          </Sec>
        </div>
        <div>
          <Sec t="BOOKING">
            <div className="grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-1 text-[13.5px] leading-normal sm:grid-cols-[118px_1fr]">
              <KV k="Source">{p === "Other" ? b.platform : p}</KV>
              <KV k="Reference">
                {b.bookingRef}
                {reservation && (
                  <>
                    {b.bookingRef ? " · " : ""}
                    <a href={reservation} target="_blank" rel="noreferrer" className="font-semibold text-blue-600">
                      View booking ↗
                    </a>
                  </>
                )}
              </KV>
            </div>
          </Sec>
          <Sec t="PAYMENT">
            <div className="grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-1 text-[13.5px] leading-normal sm:grid-cols-[118px_1fr]">
              {Number(b.totalAmount) > 0 && <KV k="Total agreed">{inr(b.totalAmount)}</KV>}
              {Number(b.advanceAmount) > 0 && <KV k="Advance">{inr(b.advanceAmount)}{b.advanceMode ? ` · ${b.advanceMode}` : ""}</KV>}
              <KV k="Amount paid">{inr(b.amountPaid)}</KV>
              {Number(b.totalAmount) > 0 && <KV k="Balance due">{balanceDue(b) > 0 ? <b className="text-amber-700">{inr(String(balanceDue(b)))}</b> : "Nil"}</KV>}
              <KV k="Amount earned">{inr(b.amountEarned)}</KV>
              {b.deskAmount && <KV k="Collected at desk">{inr(b.deskAmount)}{b.deskMode ? ` · ${b.deskMode}` : ""}</KV>}
              {b.payment && <KV k="Payment">{b.payment}</KV>}
            </div>
          </Sec>
        </div>
      </div>
      <div className="mt-1 grid gap-x-7 gap-y-1 border-t border-slate-200 pt-3 sm:grid-cols-2">
        <Sec t="TIMELINE">
          <div className="text-[13.5px] leading-7">
            {s === "verify" && (
              <div>
                Guest form received{b.submittedAt ? ` ${fmtStamp(b.submittedAt)}` : ""} · <b className="text-[#8a6516]">waiting for ID check</b>
              </div>
            )}
            <div>
              {b.checkedInAt ? (
                <>
                  Checked in {fmtStamp(b.checkedInAt)}
                  {b.checkedInBy ? ` · by ${b.checkedInBy}` : ""}
                </>
              ) : (
                <span className="text-slate-500">Checked in: not yet</span>
              )}
            </div>
            <div>
              {b.checkedOutAt ? (
                <>
                  Checked out{b.checkout && b.checkedOutAt.slice(0, 10) < b.checkout ? " early" : ""} {fmtStamp(b.checkedOutAt)}
                  {b.checkedOutBy ? ` · by ${b.checkedOutBy}` : ""}
                </>
              ) : (
                <span className="text-slate-500">Checked out: not yet</span>
              )}
            </div>
            {notes.map((x, i) => (
              <div key={i} className="text-[12.5px] leading-snug text-slate-600">
                “{x}”
              </div>
            ))}
          </div>
        </Sec>
        <Sec t="ID PHOTOS">
          <IdPhotos kyc={b.kyc} />
        </Sec>
      </div>
      {s !== "cancelled" && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          {s === "verify" && (
            <Btn tone="gold" onClick={() => a.verify(b)}>
              Verify ID &amp; check in
            </Btn>
          )}
          {isOpen(b) && (
            <Btn tone="primary" onClick={() => a.complete(b)}>
              Complete check-in
            </Btn>
          )}
          {isOpen(b) && isAdvance(b) && a.cancel && (
            <Btn tone="danger" onClick={() => a.cancel && a.cancel(b)}>
              Cancel booking
            </Btn>
          )}
          {isOpen(b) && b.guestKey && (
            <Btn onClick={() => a.qr(b)}>
              <QrCode className="h-4 w-4" /> Guest QR
            </Btn>
          )}
          {s === "checkedin" && (
            <Btn tone="primary" onClick={() => a.checkout(b)}>
              Mark checked out
            </Btn>
          )}
          {b.mobile && s !== "checkedout" && (
            <>
              <a href={telLink(b.mobile)} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-[#16233f]">
                <Phone className="h-4 w-4" /> Call
              </a>
              <a
                href={waLink(b.mobile)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-[#16233f]"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
};
