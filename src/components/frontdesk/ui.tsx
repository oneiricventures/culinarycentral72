import React, { useEffect } from "react";
import { X } from "lucide-react";
import type { Booking } from "@/lib/frontdeskApi";
import { platformOf, platformShort, statusOf } from "@/lib/frontdeskUtils";

export const NAVY = "#16233f";

// ---------- buttons ----------
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "default" | "primary" | "gold" | "danger" | "ghost";
  size?: "sm" | "md";
  block?: boolean;
};
export const Btn: React.FC<BtnProps> = ({ tone = "default", size = "md", block, className = "", ...rest }) => {
  const tones = {
    default: "border border-slate-300 bg-white text-[#16233f] hover:bg-slate-50",
    primary: "border border-[#16233f] bg-[#16233f] text-white hover:bg-[#0f1a30]",
    gold: "border border-[#c9a24b] bg-[#c9a24b] text-white hover:bg-[#b3893a]",
    danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50",
    ghost: "border border-transparent bg-transparent text-[#16233f] hover:bg-slate-100",
  }[tone];
  const sizes = size === "sm" ? "min-h-[36px] px-3 text-[13px]" : "min-h-[42px] px-4 text-sm";
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tones} ${sizes} ${block ? "w-full" : ""} ${className}`}
    />
  );
};

// ---------- badges ----------
const SRC_CLS: Record<string, string> = {
  Airbnb: "bg-rose-100 text-rose-800",
  MakeMyTrip: "bg-blue-100 text-blue-800",
  Agoda: "bg-violet-100 text-violet-800",
  "Booking.com": "bg-sky-100 text-sky-800",
  Google: "bg-amber-100 text-amber-800",
  Direct: "bg-emerald-100 text-emerald-800",
  Other: "bg-slate-200 text-slate-700",
};
export const Pill: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold leading-tight ${className}`}>{children}</span>
);
export const SourceBadge: React.FC<{ b: Booking }> = ({ b }) => {
  const p = platformOf(b);
  return <Pill className={SRC_CLS[p]}>{platformShort(p)}</Pill>;
};
export const StatusBadge: React.FC<{ b: Booking }> = ({ b }) => {
  switch (statusOf(b)) {
    case "checkedin":
      return <Pill className="bg-emerald-100 text-emerald-800">Checked in</Pill>;
    case "checkedout":
      return <Pill className="bg-slate-200 text-slate-700">Checked out</Pill>;
    case "cancelled":
      return <Pill className="bg-red-100 text-red-700">Cancelled</Pill>;
    case "verify":
      return <Pill className="border border-[#e8cf96] bg-[#fbf1dc] text-[#8a6516]">Verify ID</Pill>;
    case "rejected":
      return <Pill className="bg-red-50 text-red-600">Form rejected</Pill>;
    case "pending":
      return <Pill className="bg-amber-100 text-amber-800">{b.status}</Pill>;
    default:
      return <Pill className="bg-slate-200 text-slate-700">Pending check-in</Pill>;
  }
};

// ---------- form bits ----------
export const FieldError: React.FC<{ msg?: string }> = ({ msg }) =>
  msg ? <div className="mt-1 text-xs font-medium text-red-600">⚠ {msg}</div> : null;
export const inputCls = (bad?: boolean) =>
  `w-full min-h-[42px] rounded-lg border px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200 ${
    bad ? "border-red-500 bg-red-50/40" : "border-slate-300 bg-white"
  }`;
export const Label: React.FC<{ children: React.ReactNode; optional?: boolean }> = ({ children, optional }) => (
  <label className="mb-1 block text-[13px] font-semibold text-slate-700">
    {children}
    {optional && <span className="ml-1 font-normal text-slate-400">(optional)</span>}
  </label>
);
export const Stepper: React.FC<{ value: number; onChange: (n: number) => void; min?: number; max?: number }> = ({ value, onChange, min = 1, max = 12 }) => (
  <div className="inline-flex h-[42px] items-center overflow-hidden rounded-lg border border-slate-300">
    <button type="button" className="h-full w-11 bg-slate-50 text-lg text-[#16233f]" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Fewer guests">
      −
    </button>
    <span className="min-w-[42px] text-center font-bold">{value}</span>
    <button type="button" className="h-full w-11 bg-slate-50 text-lg text-[#16233f]" onClick={() => onChange(Math.min(max, value + 1))} aria-label="More guests">
      +
    </button>
  </div>
);
export const Card: React.FC<{ title?: React.ReactNode; count?: number; children: React.ReactNode; className?: string }> = ({ title, count, children, className = "" }) => (
  <section className={`mb-3.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4 ${className}`}>
    {title && (
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-[#16233f]">
        {title}
        {count !== undefined && <span className="rounded-full bg-[#eef2f9] px-2 text-xs">{count}</span>}
      </h2>
    )}
    {children}
  </section>
);

// ---------- modal: full screen on phones, centred card on desktop; "sheet" = bottom sheet on phones ----------
export const Modal: React.FC<{
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sheet" | "wide";
}> = ({ title, onClose, children, footer, size = "wide" }) => {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const sheet = size === "sheet";
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-slate-900/50 sm:items-start sm:justify-center sm:overflow-y-auto sm:p-6 ${sheet ? "items-end" : ""}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex w-full flex-col bg-white shadow-2xl sm:my-auto sm:max-h-none sm:rounded-2xl ${
          sheet ? "max-h-[92vh] rounded-t-2xl sm:max-w-md" : "h-full sm:h-auto sm:max-w-3xl"
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:rounded-t-2xl">
          <h3 className="min-w-0 truncate text-[17px] font-bold text-[#16233f]">{title}</h3>
          <button type="button" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="sticky bottom-0 flex gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:justify-end sm:rounded-b-2xl [&>*]:flex-1 sm:[&>*]:flex-none">{footer}</div>}
      </div>
    </div>
  );
};

// ---------- toast ----------
export const Toast: React.FC<{ msg: string | null }> = ({ msg }) =>
  msg ? (
    <div className="fixed bottom-24 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl bg-[#16233f] px-4 py-2.5 text-[13px] text-white shadow-xl sm:bottom-8">{msg}</div>
  ) : null;
