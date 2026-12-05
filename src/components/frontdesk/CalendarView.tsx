import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { api, type Block, type Booking, type Room } from "@/lib/frontdeskApi";
import {
  addDays,
  blockOn,
  blockRuns,
  daysBetween,
  bookingOn,
  dayNum,
  displayName,
  fmtDay,
  fmtShort,
  freeCount,
  isLive,
  occupiesNight,
  platformOf,
  roomTypes,
  statusOf,
  todayIso,
  weekday,
} from "@/lib/frontdeskUtils";
import { Btn } from "./ui";

const BAR: Record<string, string> = {
  Airbnb: "bg-rose-600",
  MakeMyTrip: "bg-blue-600",
  Agoda: "bg-violet-600",
  "Booking.com": "bg-sky-700",
  Google: "bg-amber-500",
  Direct: "bg-emerald-600",
  Other: "bg-slate-500",
};
const HATCH = { background: "repeating-linear-gradient(135deg,#94a3b8 0 5px,#cbd5e1 5px 10px)" };
const HATCH_AIRBNB = { background: "repeating-linear-gradient(135deg,#fda4af 0 5px,#ffe4e6 5px 10px)" };
const hatch = (k: Block) => (k.source === "airbnb" ? HATCH_AIRBNB : HATCH);

type Props = {
  rooms: Room[];
  isPhone: boolean;
  refreshKey: number;
  onOpenBooking: (b: Booking) => void;
  onOpenBlock: (k: Block) => void;
  onNewBlock: (room: string, from: string, last: string) => void;
};

const Legend = () => (
  <div className="mb-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-700">
    {(["Airbnb", "MakeMyTrip", "Agoda", "Google", "Direct"] as const).map((p) => (
      <span key={p} className="inline-flex items-center gap-1.5">
        <i className={`inline-block h-3 w-3 rounded-sm ${BAR[p]}`} />
        {p}
      </span>
    ))}
    <span className="inline-flex items-center gap-1.5">
      <i className="inline-block h-3 w-3 rounded-sm" style={HATCH} />
      Blocked here
    </span>
    <span className="inline-flex items-center gap-1.5">
      <i className="inline-block h-3 w-3 rounded-sm" style={HATCH_AIRBNB} />
      Blocked on Airbnb
    </span>
    <span className="font-bold text-red-600">0 free = full</span>
  </div>
);

const CalendarView: React.FC<Props> = ({ rooms, isPhone, refreshKey, onOpenBooking, onOpenBlock, onNewBlock }) => {
  const today = todayIso();
  const days = isPhone ? 7 : 14;
  const [start, setStart] = useState(isPhone ? today : addDays(today, -3));
  const end = addDays(start, days - 1);
  const [data, setData] = useState<{ bookings: Booking[]; blocks: Block[] }>({ bookings: [], blocks: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<{ room: string; day: string } | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setStart(isPhone ? today : addDays(today, -3));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPhone]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    api<{ rows: Booking[]; blocks: Block[] }>("bookings", { from: start, to: addDays(start, days) }).then((r) => {
      if (!live) return;
      setLoading(false);
      if (r.result === "success") {
        setData({ bookings: (r.rows || []).filter(isLive), blocks: r.blocks || [] });
        setError(null);
      } else if (r.result === "error") setError(r.message || "Could not load the calendar.");
    });
    return () => {
      live = false;
    };
  }, [start, days, refreshKey, reload]);

  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const types = roomTypes(rooms);
  const { bookings, blocks } = data;

  const tapCell = (room: string, day: string) => {
    if (bookingOn(bookings, room, day) || blockOn(blocks, room, day)) return;
    if (!sel || sel.room !== room || day < sel.day) {
      setSel({ room, day });
      return;
    }
    // second tap: block first..last night (stop at the first busy night)
    let last = sel.day;
    for (let d = addDays(sel.day, 1); d <= day; d = addDays(d, 1)) {
      if (bookingOn(bookings, room, d) || blockOn(blocks, room, d)) break;
      last = d;
    }
    setSel(null);
    onNewBlock(room, sel.day, last);
  };

  const nav = (
    <div className="mb-2.5 flex flex-wrap items-center gap-2">
      <Btn size="sm" onClick={() => (setStart(addDays(start, -7)), setSel(null))} aria-label="Previous week">
        <ChevronLeft className="h-4 w-4" /> Prev
      </Btn>
      <Btn size="sm" onClick={() => (setStart(isPhone ? today : addDays(today, -3)), setSel(null))}>
        Today
      </Btn>
      <Btn size="sm" onClick={() => (setStart(addDays(start, 7)), setSel(null))} aria-label="Next week">
        Next <ChevronRight className="h-4 w-4" />
      </Btn>
      <input
        type="date"
        className="min-h-[36px] rounded-lg border border-slate-300 px-2 text-[13px]"
        value={start}
        onChange={(e) => e.target.value && (setStart(e.target.value), setSel(null))}
        aria-label="Jump to date"
      />
      <span className="text-[13px] font-bold text-[#16233f]">
        {fmtShort(start)} – {fmtShort(end)}
      </span>
      <button type="button" onClick={() => setReload((x) => x + 1)} className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Refresh">
        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
      </button>
    </div>
  );

  const selBar = sel ? (
    <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#e8cf96] bg-[#fbf1dc] px-3 py-2 text-[13px]">
      <span>
        <b>{sel.room}</b> from <b>{fmtDay(sel.day)}</b>. Now tap the last night.
      </span>
      <Btn tone="gold" size="sm" onClick={() => (onNewBlock(sel.room, sel.day, sel.day), setSel(null))}>
        Just this night
      </Btn>
      <Btn size="sm" onClick={() => setSel(null)}>
        Cancel
      </Btn>
    </div>
  ) : (
    <div className="mb-2.5 text-xs text-slate-500">To book or block a room, tap its first night, then its last night.</div>
  );

  // unassigned bookings per type (OTA bookings that only name a room type)
  const unassigned = (type: string) => bookings.filter((b) => !b.assignedRoom && (b.roomType || "Other") === type);
  const orphanTypes = Array.from(new Set(bookings.filter((b) => !b.assignedRoom && !types.some((t) => t.type === (b.roomType || "Other"))).map(() => "Other")));

  if (isPhone) {
    return (
      <>
        <h1 className="mb-3 text-xl font-bold text-[#16233f]">Calendar</h1>
        {nav}
        <Legend />
        {selBar}
        {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {[...types, ...orphanTypes.map((t) => ({ type: t, rooms: [] as Room[] }))].map((t) => {
          const isOpen = open[t.type] ?? t.type === types[0]?.type;
          const rowsList: { room: string | null; label: string }[] = t.rooms.map((r) => ({ room: r.room, label: r.room }));
          return (
            <div key={t.type} className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button type="button" className="flex w-full items-center justify-between px-3.5 py-3" onClick={() => setOpen((o) => ({ ...o, [t.type]: !isOpen }))}>
                <span>
                  <b className="text-[15px] text-[#16233f]">{t.type}</b> <span className="text-xs text-slate-500">· {t.rooms.length} rooms</span>
                </span>
                <span className="text-xs text-slate-500">{isOpen ? "Hide rooms ▴" : "Show rooms ▾"}</span>
              </button>
              {t.rooms.length > 0 && (
                <div className="grid grid-cols-7 border-t border-slate-100">
                  {dates.map((d) => {
                    const f = freeCount(t.type, rooms, bookings, blocks, d);
                    return (
                      <div key={d} className={`border-l border-slate-100 py-1.5 text-center text-[11px] text-slate-500 first:border-l-0 ${f ? "" : "bg-red-50"} ${d === today ? "bg-blue-50" : ""}`}>
                        {d === today ? "Today" : weekday(d)}
                        <b className={`mt-0.5 block text-[15px] ${f ? "text-emerald-700" : "text-red-600"}`}>{f}</b>
                        free
                      </div>
                    );
                  })}
                </div>
              )}
              {isOpen && (
                <>
                  <div className="grid grid-cols-[84px_repeat(7,1fr)] border-t border-slate-100 bg-slate-50 text-[10.5px] text-slate-500">
                    <div className="px-2 py-1">Room</div>
                    {dates.map((d) => (
                      <div key={d} className="border-l border-slate-100 py-1 text-center">
                        {dayNum(d)}
                      </div>
                    ))}
                  </div>
                  {[...rowsList.filter((r) => r.room), ...unassigned(t.type).filter((x) => dates.some((d) => occupiesNight(x, d))).map((x) => ({ room: null as string | null, label: "Room not set", only: x }))].map((r, ri) => {
                    const un = "only" in r ? [r.only as Booking] : [];
                    return (
                      <div key={(r.room || "u") + ri} className="grid grid-cols-[84px_repeat(7,1fr)] items-center border-t border-slate-100">
                        <div className={`truncate px-2 text-xs ${r.room ? "text-slate-700" : "italic text-slate-400"}`}>{r.label}</div>
                        {dates.map((d) => {
                          const b = r.room ? bookingOn(bookings, r.room, d) : un.find((x) => occupiesNight(x, d));
                          const k = r.room ? blockOn(blocks, r.room, d) : undefined;
                          const selected = sel && sel.room === r.room && sel.day === d;
                          return (
                            <button
                              type="button"
                              key={d}
                              disabled={!r.room && !b}
                              onClick={() => (b ? onOpenBooking(b) : k ? onOpenBlock(k) : r.room && tapCell(r.room, d))}
                              className={`flex h-[34px] items-center justify-center border-l border-slate-100 ${selected ? "bg-[#fbf1dc] ring-2 ring-inset ring-[#c9a24b]" : ""}`}
                              aria-label={b ? displayName(b) : k ? `Blocked: ${k.note}` : `${r.label} ${fmtDay(d)}`}
                            >
                              {b ? (
                                <span className={`mx-px flex h-[22px] w-full items-center justify-center rounded text-[11px] font-bold text-white ${BAR[platformOf(b)]} ${statusOf(b) === "checkedout" ? "opacity-45" : ""}`}>
                                  {displayName(b)[0]}
                                </span>
                              ) : k ? (
                                <span className="mx-px h-[22px] w-full rounded" style={hatch(k)} />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          );
        })}
        <div className="text-xs text-slate-500">Big number = rooms still free that night. Tap a room type to see each room.</div>
      </>
    );
  }

  // ---------- laptop / tablet ----------
  const gridCols = { gridTemplateColumns: `150px repeat(${days}, minmax(52px, 1fr))` };
  return (
    <>
      <h1 className="mb-3 text-xl font-bold text-[#16233f]">Calendar</h1>
      {nav}
      <Legend />
      {selBar}
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="min-w-[900px]">
          <div className="sticky top-0 z-[2] grid bg-slate-50" style={gridCols}>
            <div className="flex h-[42px] items-center px-3 text-[11.5px] text-slate-500">Room</div>
            {dates.map((d) => (
              <div key={d} className={`flex h-[42px] flex-col items-center justify-center border-l border-slate-100 text-[11.5px] ${d === today ? "bg-blue-50 font-extrabold text-[#16233f]" : "text-slate-500"}`}>
                {d === today ? "Today" : weekday(d)}
                <span>{fmtShort(d)}</span>
              </div>
            ))}
          </div>
          {[...types, ...orphanTypes.map((t) => ({ type: t, rooms: [] as Room[] }))].map((t) => (
            <React.Fragment key={t.type}>
              <div className="grid bg-[#f3f5f9]" style={gridCols}>
                <div className="flex h-[34px] items-center px-3 text-[13px] font-bold text-[#16233f]" style={{ gridColumn: 1, gridRow: 1 }}>
                  {t.type} · {t.rooms.length} rooms
                </div>
                {t.rooms.length > 0 &&
                  dates.map((d, i) => {
                    const f = freeCount(t.type, rooms, bookings, blocks, d);
                    return (
                      <div key={d} className={`flex h-[34px] items-center justify-center text-xs font-bold ${f ? "text-emerald-700" : "bg-red-50 text-red-600"}`} style={{ gridColumn: i + 2, gridRow: 1 }}>
                        {f} free
                      </div>
                    );
                  })}
              </div>
              {[
                ...t.rooms.map((r) => ({ room: r.room as string | null, key: r.room, list: bookings.filter((b) => b.assignedRoom === r.room) })),
                ...unassigned(t.type).map((b) => ({ room: null as string | null, key: "u-" + b.id, list: [b] })),
              ].map(({ room, key, list: rowBookings }) => {
                const rowBlocks = room ? blocks.filter((k) => k.room === room) : [];
                return (
                  <div key={key} className="grid" style={gridCols}>
                    <div className={`flex h-[34px] items-center whitespace-nowrap px-3 text-[13px] ${room ? "text-slate-700" : "text-xs italic text-slate-400"}`} style={{ gridColumn: 1, gridRow: 1 }}>
                      {room || "Room not set"}
                    </div>
                    {dates.map((d, i) => {
                      const selected = sel && sel.room === room && sel.day === d;
                      return (
                        <div
                          key={d}
                          onClick={() => room && tapCell(room, d)}
                          className={`h-[34px] border-l border-slate-100 ${room ? "cursor-pointer hover:bg-slate-50" : ""} ${d < today ? "bg-slate-50/60" : ""} ${selected ? "bg-[#fbf1dc] ring-2 ring-inset ring-[#c9a24b]" : ""}`}
                          style={{ gridColumn: i + 2, gridRow: 1 }}
                        />
                      );
                    })}
                    {rowBookings.map((b) => {
                      const s = b.checkin < start ? start : b.checkin;
                      const eRaw = b.checkout && b.checkout > b.checkin ? b.checkout : addDays(b.checkin, 1);
                      const e = eRaw > addDays(end, 1) ? addDays(end, 1) : eRaw;
                      const from = dates.indexOf(s);
                      const span = daysBetween(s, e);
                      if (from < 0 || span <= 0) return null;
                      return (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => onOpenBooking(b)}
                          title={displayName(b)}
                          className={`z-[1] mx-[3px] my-1.5 flex h-[22px] items-center overflow-hidden whitespace-nowrap rounded-md px-2 text-[11.5px] font-semibold text-white ${BAR[platformOf(b)]} ${statusOf(b) === "checkedout" ? "opacity-45" : ""}`}
                          style={{ gridColumn: `${from + 2} / span ${span}`, gridRow: 1 }}
                        >
                          {displayName(b)}
                        </button>
                      );
                    })}
                    {rowBlocks.flatMap((k) =>
                      blockRuns(k, bookings, start, end).map((run) => {
                        const from = dates.indexOf(run.from);
                        const span = dates.indexOf(run.to) - from + 1;
                        if (from < 0 || span <= 0) return null;
                        return (
                          <button
                            type="button"
                            key={k.id + run.from}
                            onClick={() => onOpenBlock(k)}
                            title={`Blocked: ${k.note}`}
                            className="z-[1] mx-[3px] my-1.5 flex h-[22px] items-center overflow-hidden whitespace-nowrap rounded-md px-2 text-[11.5px] font-semibold text-slate-800"
                            style={{ ...hatch(k), gridColumn: `${from + 2} / span ${span}`, gridRow: 1 }}
                          >
                            ⊘ {k.note}
                          </button>
                        );
                      }),
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="mt-2 text-xs text-slate-500">
        Tap a stay to open it. MakeMyTrip and Agoda only give a room type, so those bookings sit in “Room not set” until a room is picked at check-in.
      </div>
    </>
  );
};

export default CalendarView;
