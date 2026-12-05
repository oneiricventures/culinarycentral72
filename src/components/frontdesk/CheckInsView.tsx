import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Plus, QrCode, RefreshCw } from "lucide-react";
import { api, type Booking } from "@/lib/frontdeskApi";
import { addDays, displayName, fmtShort, fmtStamp, maskPhone, platformOf, roomLabel, statusOf, t12, todayIso } from "@/lib/frontdeskUtils";
import { BookingDetails, type Actions } from "./BookingViews";
import { Btn, Card, SourceBadge, StatusBadge, inputCls } from "./ui";

const FILTERS = ["All", "Airbnb", "MakeMyTrip", "Agoda", "Google", "Direct", "Cancelled"] as const;

type Props = { isPhone: boolean; refreshKey: number; a: Actions; onNew: () => void; onNewBooking?: () => void; onWalkInQr: () => void };

const CheckInsView: React.FC<Props> = ({ isPhone, refreshKey, a, onNew, onNewBooking, onWalkInQr }) => {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [rows, setRows] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const today = todayIso();
  const search = q.trim();
  const ranged = !!(from || to);
  const rangeBad = !!(from && to && to < from);

  useEffect(() => {
    if (rangeBad) return;
    let live = true;
    const t = setTimeout(
      () => {
        setLoading(true);
        const req =
          search.length >= 2
            ? api<{ rows: Booking[] }>("search", { q: search })
            : ranged
              ? api<{ rows: Booking[] }>("briefs", { from: from || "0000-00-00", to: to || "9999-12-31" })
              : api<{ rows: Booking[] }>("recent");
        req.then((r) => {
          if (!live) return;
          setLoading(false);
          if (r.result === "success") {
            setRows(r.rows || []);
            setError(null);
          } else if (r.result === "error") setError(r.message || "Could not load check-ins.");
        });
      },
      search ? 400 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [search, from, to, ranged, rangeBad, refreshKey, reload]);

  const shown = rows.filter((b) => {
    if (filter === "All") return true;
    if (filter === "Cancelled") return statusOf(b) === "cancelled";
    return platformOf(b) === filter && statusOf(b) !== "cancelled";
  });
  const caption =
    search.length >= 2
      ? "Search results across all dates · most recent first"
      : ranged
        ? `Check-in dates ${from ? fmtShort(from) : "any"} to ${to ? fmtShort(to) : "any"} · most recent first`
        : "Last 10 check-ins · most recent first. Pick dates to see more (including upcoming).";

  return (
    <>
      <h1 className="mb-3 text-xl font-bold text-[#16233f]">Check-ins</h1>
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className={`${inputCls()} min-w-[180px] flex-1`} placeholder="Search name, phone or booking ref" value={q} onChange={(e) => setQ(e.target.value)} />
          {!isPhone && (
            <>
              <Btn tone="primary" onClick={onNew}>
                <Plus className="h-4 w-4" /> New check-in
              </Btn>
              {onNewBooking && <Btn onClick={onNewBooking}>New booking</Btn>}
              <Btn onClick={onWalkInQr}>
                <QrCode className="h-4 w-4" /> Walk-in QR
              </Btn>
            </>
          )}
        </div>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 sm:flex-none">
            <div className="mb-0.5 text-[11.5px] font-semibold text-slate-500">From</div>
            <input type="date" className={inputCls(rangeBad)} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="min-w-0 flex-1 sm:flex-none">
            <div className="mb-0.5 text-[11.5px] font-semibold text-slate-500">To</div>
            <input type="date" className={inputCls(rangeBad)} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Btn size="sm" onClick={() => (setFrom(addDays(today, -6)), setTo(today))}>
            This week
          </Btn>
          <Btn size="sm" onClick={() => (setFrom(addDays(today, 1)), setTo(addDays(today, 30)))}>
            Upcoming
          </Btn>
          {ranged && (
            <Btn size="sm" onClick={() => (setFrom(""), setTo(""))}>
              Show last 10
            </Btn>
          )}
        </div>
        {rangeBad && <div className="-mt-2 mb-2 text-xs font-medium text-red-600">⚠ “To” must be on or after “From”</div>}
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${filter === f ? "border-[#16233f] bg-[#16233f] text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="mb-2 text-xs text-slate-500">{caption}</div>
        <div className="mb-2 flex items-center gap-2 text-[15px] font-bold text-[#16233f]">
          Bookings <span className="rounded-full bg-[#eef2f9] px-2 text-xs">{shown.length}</span>
          <button type="button" onClick={() => setReload((x) => x + 1)} className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
        {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {!shown.length && !loading && <div className="py-2 text-[13px] text-slate-500">No bookings match.</div>}
        {loading && !shown.length && <div className="py-2 text-[13px] text-slate-500">Loading…</div>}

        {isPhone ? (
          shown.map((b) => {
            const open = expanded === b.id;
            return (
              <div key={b.id} className={`mb-2.5 rounded-xl border border-slate-200 bg-white p-3 ${statusOf(b) === "cancelled" ? "opacity-60" : ""}`}>
                <button type="button" className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setExpanded(open ? null : b.id || null)}>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`mr-1 text-[15px] font-bold text-[#16233f] ${statusOf(b) === "cancelled" ? "line-through" : ""}`}>{displayName(b)}</span>
                    <SourceBadge b={b} />
                    <StatusBadge b={b} />
                  </span>
                  {open ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>
                <div className="mt-1 text-[12.5px] text-slate-500">
                  {b.guestCount ? `${b.guestCount} guests · ` : ""}
                  {roomLabel(b)} · {fmtShort(b.checkin)} → {fmtShort(b.checkout)}
                </div>
                {open && (
                  <div className="mt-2.5">
                    <BookingDetails b={b} a={a} />
                  </div>
                )}
              </div>
            );
          })
        ) : shown.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="bg-slate-50 text-left text-xs text-[#16233f]">
                  <th className="w-7 p-2.5" />
                  <th className="p-2.5">Name</th>
                  <th className="p-2.5 text-center">Guests</th>
                  <th className="p-2.5">Source</th>
                  <th className="p-2.5">Phone</th>
                  <th className="p-2.5">Room</th>
                  <th className="p-2.5">Check-in</th>
                  <th className="p-2.5">Check-out</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => {
                  const open = expanded === b.id;
                  const cx = statusOf(b) === "cancelled";
                  return (
                    <React.Fragment key={b.id}>
                      <tr className={`cursor-pointer border-b border-slate-200 hover:bg-slate-50/70 ${cx ? "opacity-55" : ""}`} onClick={() => setExpanded(open ? null : b.id || null)}>
                        <td className="p-2.5 text-slate-400">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                        <td className="whitespace-nowrap p-2.5">
                          <span className={`mr-1.5 font-bold text-[#16233f] ${cx ? "line-through" : ""}`}>{displayName(b)}</span>
                          <StatusBadge b={b} />
                        </td>
                        <td className="p-2.5 text-center">{b.guestCount || "—"}</td>
                        <td className="p-2.5">
                          <SourceBadge b={b} />
                        </td>
                        <td className="whitespace-nowrap p-2.5">{b.mobile ? maskPhone(b.mobile) : "—"}</td>
                        <td className="whitespace-nowrap p-2.5">{b.assignedRoom || "Not set"}</td>
                        <td className="whitespace-nowrap p-2.5">
                          {fmtShort(b.checkin)}
                          {b.checkedInAt && <span className="ml-1 text-xs text-slate-500">{t12(b.checkedInAt.split(" ")[1])}</span>}
                        </td>
                        <td className="whitespace-nowrap p-2.5" title={b.checkedOutAt ? `Checked out ${fmtStamp(b.checkedOutAt)}` : undefined}>
                          {fmtShort(b.checkout)}
                          {b.checkedOutAt && <span className="ml-1 text-xs text-slate-500">{t12(b.checkedOutAt.split(" ")[1])}</span>}
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={8} className="bg-slate-50 p-3">
                            <BookingDetails b={b} a={a} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </>
  );
};

export default CheckInsView;
