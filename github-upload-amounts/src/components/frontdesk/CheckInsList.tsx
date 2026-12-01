import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { CheckInRow } from "@/lib/frontdeskApi";

export type CheckIn = CheckInRow;

type KycEntry = { name: string; url: string };
type CompleteHandler = (item: CheckIn) => void;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const valueOrDash = (value?: string | null) => value?.trim() || "—";

const getSource = (item: CheckIn) => valueOrDash(item.platform?.trim() || item.source);

const getOtaLabel = (item: CheckIn) => {
  const source = `${item.platform || ""} ${item.source || ""}`;
  if (/airbnb/i.test(source)) return "Airbnb";
  if (/booking\.?com/i.test(source)) return "Booking.com";
  if (/goibibo/i.test(source)) return "Goibibo";
  if (/make\s?my\s?trip|\bmmt\b/i.test(source)) return "MMT";
  if (/agoda/i.test(source)) return "Agoda";
  if (/expedia/i.test(source)) return "Expedia";
  if (/cleartrip/i.test(source)) return "Cleartrip";
  if (/\bota\b|\biCal\b/i.test(source)) return "OTA";
  return null;
};

// ---- booking status helpers ----
const hasRef = (item: CheckIn) => Boolean(item.bookingRef?.trim());
const isCancelled = (item: CheckIn) => /cancel/i.test(item.status || "");
const isPendingConfirm = (item: CheckIn) => /^pending/i.test(item.status?.trim() || "");
const isCheckedIn = (item: CheckIn) =>
  /checked in/i.test(item.status || "") || Boolean(item.mobile?.trim());
const awaitingCheckIn = (item: CheckIn) => hasRef(item) && !isCancelled(item) && !isCheckedIn(item);

const getPrimaryName = (item: CheckIn) =>
  valueOrDash(item.primaryName) === "—" && getOtaLabel(item)
    ? `${getOtaLabel(item)} reservation`
    : valueOrDash(item.primaryName);

const Badge: React.FC<{ tone: "red" | "amber" | "grey" | "green" | "blue"; children: React.ReactNode }> = ({
  tone,
  children,
}) => {
  const cls = {
    red: "bg-red-100 text-red-800",
    amber: "bg-amber-100 text-amber-900",
    grey: "bg-slate-200 text-slate-700",
    green: "bg-emerald-100 text-emerald-800",
    blue: "bg-sky-100 text-sky-900",
  }[tone];
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${cls}`}>
      {children}
    </span>
  );
};

const NameWithSource: React.FC<{ item: CheckIn }> = ({ item }) => {
  const ota = getOtaLabel(item);
  const cancelled = isCancelled(item);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={cancelled ? "line-through text-slate-400" : ""}>{getPrimaryName(item)}</span>
      {ota && <Badge tone="blue">{ota}</Badge>}
      {cancelled ? (
        <Badge tone="red">Cancelled</Badge>
      ) : isPendingConfirm(item) ? (
        <Badge tone="amber">{item.status}</Badge>
      ) : awaitingCheckIn(item) ? (
        <Badge tone="grey">Pending check-in</Badge>
      ) : hasRef(item) && isCheckedIn(item) ? (
        <Badge tone="green">Checked in</Badge>
      ) : null}
    </span>
  );
};

// "2026-07-27" -> "27 Jul'26"
const fmtDate = (s: string): string => {
  if (!s?.trim()) return "—";
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s;
  const [, y, mo, d] = m;
  const monthIdx = Math.max(0, Math.min(11, Number(mo) - 1));
  return `${Number(d)} ${MONTHS[monthIdx]}'${y.slice(2)}`;
};

const parseKyc = (kyc: string): KycEntry[] => {
  if (!kyc) return [];
  return kyc
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf("http");
      if (idx === -1) return { name: line.replace(/:\s*$/, ""), url: "" };
      const url = line.slice(idx).trim();
      const name = line.slice(0, idx).replace(/:\s*$/, "").trim();
      return { name: name || "Guest", url };
    });
};

// "2137" -> "₹2,137"; non-numeric notes (e.g. "≈2084 (est.)") are shown as-is
const fmtAmount = (v?: string) => {
  const t = (v ?? "").toString().trim();
  if (!t) return "";
  const n = Number(t.replace(/,/g, ""));
  return Number.isFinite(n) && /^[\d,.]+$/.test(t) ? `₹${n.toLocaleString("en-IN")}` : t.replace(/^≈(\d+)/, (_, d) => `≈ ₹${Number(d).toLocaleString("en-IN")}`);
};

const Line: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <span className="text-slate-500">{label}:</span> {children}
  </div>
);

const KycList: React.FC<{ entries: KycEntry[] }> = ({ entries }) =>
  entries.length > 0 ? (
    <div>
      <div className="text-slate-500 mb-1">KYC:</div>
      <ul className="space-y-1">
        {entries.map((k, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="text-[#16233f]">
              {i + 1}. {k.name}
            </span>
            {k.url ? (
              <a href={k.url} target="_blank" rel="noopener noreferrer" className="break-all text-amber-700 hover:underline">
                view ID
              </a>
            ) : (
              <span className="text-slate-400">No image</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  ) : (
    <Line label="KYC">—</Line>
  );

const Details: React.FC<{ item: CheckIn; onComplete?: CompleteHandler }> = ({ item, onComplete }) => {
  const all = parseKyc(item.kyc || "");
  const reservation = all.find((k) => /^reservation$/i.test(k.name) && k.url);
  const kyc = all.filter((k) => !/^reservation$/i.test(k.name));
  const guestNames = (item.guestNames || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Walk-in check-ins: unchanged layout
  if (!hasRef(item)) {
    return (
      <div className="bg-slate-50/60 px-4 py-3 text-sm space-y-2">
        <Line label="Email">{valueOrDash(item.email)}</Line>
        <Line label="From → To">
          {valueOrDash(item.from)} → {valueOrDash(item.to)}
        </Line>
        <Line label="Consent">{valueOrDash(item.consent)}</Line>
        <Line label="Guests">{guestNames.length > 0 ? guestNames.join(", ") : "—"}</Line>
        <KycList entries={kyc} />
      </div>
    );
  }

  // OTA bookings
  const bookingInfo = (
    <>
      <Line label="Booking source">
        {valueOrDash(item.platform || getOtaLabel(item))} reservation {item.bookingRef}
      </Line>
      {item.room?.trim() && <Line label="Room">{item.room}</Line>}
      <Line label="Guests">{valueOrDash(item.guestCount)}</Line>
      {fmtAmount(item.amountPaid) && <Line label="Amount paid">{fmtAmount(item.amountPaid)}</Line>}
      {fmtAmount(item.amountEarned) && <Line label="Amount earned">{fmtAmount(item.amountEarned)}</Line>}
      {item.payment?.trim() && <Line label="Payment">{item.payment}</Line>}
      {reservation && (
        <div>
          <a href={reservation.url} target="_blank" rel="noopener noreferrer" className="text-amber-700 hover:underline">
            View booking
          </a>
        </div>
      )}
    </>
  );

  return (
    <div className="bg-slate-50/60 px-4 py-3 text-sm space-y-2">
      {bookingInfo}
      {isCancelled(item) ? (
        <div className="text-red-700">This booking was cancelled on {valueOrDash(item.platform || getOtaLabel(item))}.</div>
      ) : !isCheckedIn(item) ? (
        <>
          <div className="text-slate-500">Mobile, ID (KYC) and other details will be captured at check-in.</div>
          {onComplete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onComplete(item);
              }}
              className="mt-1 inline-flex min-h-11 items-center rounded-md bg-[#16233f] px-4 text-sm font-medium text-white hover:bg-[#0f1a30]"
            >
              Complete check-in
            </button>
          )}
        </>
      ) : (
        <>
          <Line label="Email">{valueOrDash(item.email)}</Line>
          <Line label="From → To">
            {valueOrDash(item.from)} → {valueOrDash(item.to)}
          </Line>
          <Line label="Consent">{valueOrDash(item.consent)}</Line>
          <Line label="Guest names">{guestNames.length > 0 ? guestNames.join(", ") : "—"}</Line>
          <KycList entries={kyc} />
        </>
      )}
    </div>
  );
};

const DesktopRow: React.FC<{ item: CheckIn; onComplete?: CompleteHandler }> = ({ item, onComplete }) => {
  const [open, setOpen] = useState(false);
  const muted = isCancelled(item) ? "opacity-60" : "";
  return (
    <>
      <tr onClick={() => setOpen((v) => !v)} className={`cursor-pointer hover:bg-slate-50 border-t border-slate-200 ${muted}`}>
        <td className="px-3 py-2.5 align-middle w-6">
          {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
        </td>
        <td className="px-3 py-2.5 font-medium text-[#16233f]">
          <NameWithSource item={item} />
        </td>
        <td className="px-3 py-2.5 text-slate-600 text-center whitespace-nowrap">{valueOrDash(item.guestCount)}</td>
        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{getSource(item)}</td>
        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{valueOrDash(item.mobile)}</td>
        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{fmtDate(item.checkin)}</td>
        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{fmtDate(item.checkout)}</td>
      </tr>
      {open && (
        <tr className="border-t border-slate-100">
          <td colSpan={7} className="p-0">
            <Details item={item} onComplete={onComplete} />
          </td>
        </tr>
      )}
    </>
  );
};

const MobileCard: React.FC<{ item: CheckIn; onComplete?: CompleteHandler }> = ({ item, onComplete }) => {
  const [open, setOpen] = useState(false);
  const muted = isCancelled(item) ? "opacity-60" : "";
  return (
    <div className={`border border-slate-200 rounded-md bg-white ${muted}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full text-left px-3 py-3 flex items-start gap-2">
        {open ? (
          <ChevronDown className="w-4 h-4 mt-1 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 mt-1 text-slate-400 shrink-0" />
        )}
        <div className="flex-1 space-y-1 text-sm">
          <div className="font-medium text-[#16233f]">
            <NameWithSource item={item} />
          </div>
          <div className="text-slate-600">
            <span className="text-slate-400">Guests:</span> {valueOrDash(item.guestCount)}{" "}
            <span className="text-slate-400 ml-2">Source:</span> {getSource(item)}
          </div>
          <div className="text-slate-600">
            <span className="text-slate-400">Phone:</span> {valueOrDash(item.mobile)}
          </div>
          <div className="text-slate-600 whitespace-nowrap">
            <span className="text-slate-400">Stay:</span> {fmtDate(item.checkin)} → {fmtDate(item.checkout)}
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-200">
          <Details item={item} onComplete={onComplete} />
        </div>
      )}
    </div>
  );
};

const CheckInsList: React.FC<{ items: CheckIn[]; loading: boolean; onCompleteCheckIn?: CompleteHandler }> = ({
  items,
  loading,
  onCompleteCheckIn,
}) => {
  if (loading) return <div className="text-sm text-slate-500">Loading…</div>;
  if (!items.length) return <div className="text-sm text-slate-500">No check-ins yet.</div>;
  return (
    <>
      {/* Desktop / tablet: compact table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-auto min-w-full text-sm border border-slate-200 rounded-md">
          <thead className="bg-slate-50 text-[#16233f]">
            <tr className="text-left">
              <th className="px-3 py-2 w-6"></th>
              <th className="px-3 py-2 font-semibold">Name</th>
              <th className="px-3 py-2 font-semibold text-center whitespace-nowrap">No. of Guests</th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Source</th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Phone Number</th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Check-in</th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Check-out</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c, i) => (
              <DesktopRow key={`${c.bookingRef || ""}-${i}`} item={c} onComplete={onCompleteCheckIn} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: stacked cards */}
      <div className="sm:hidden space-y-2">
        {items.map((c, i) => (
          <MobileCard key={`${c.bookingRef || ""}-${i}`} item={c} onComplete={onCompleteCheckIn} />
        ))}
      </div>
    </>
  );
};

export default CheckInsList;
