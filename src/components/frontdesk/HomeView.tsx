import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Block, Booking, Room } from "@/lib/frontdeskApi";
import { addDays, blockOn, fmtDay, isLive, isOpen, occupiesNight, statusOf, todayIso } from "@/lib/frontdeskUtils";
import { BookingCard, type Actions } from "./BookingViews";
import { Card } from "./ui";

type Props = {
  name: string;
  rooms: Room[];
  bookings: Booking[];
  blocks: Block[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  a: Actions;
};

const Stat: React.FC<{ n: React.ReactNode; l: string }> = ({ n, l }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3.5">
    <div className="text-[22px] font-bold leading-tight text-[#16233f] sm:text-[26px]">{n}</div>
    <div className="mt-0.5 text-xs leading-snug text-slate-500">{l}</div>
  </div>
);

const HomeView: React.FC<Props> = ({ name, rooms, bookings, blocks, loading, error, onRefresh, a }) => {
  const [tab, setTab] = useState<"today" | "week">("today");
  const today = todayIso();
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const sortByName = (x: Booking[]) => [...x].sort((p, q) => (p.primaryName || "").localeCompare(q.primaryName || ""));

  const attention = bookings.filter((b) => {
    const s = statusOf(b);
    if (s === "verify") return true;
    if (s === "pending" && b.checkin >= today) return true;
    if (s === "cancelled" && !b.acknowledged && b.checkin >= today && b.checkin <= addDays(today, 7)) return true;
    if (s === "checkedin" && b.checkout && b.checkout < today) return true; // check-out overdue
    return false;
  });
  const arriving = sortByName(bookings.filter((b) => b.checkin === today && isLive(b) && statusOf(b) !== "verify"));
  const leaving = sortByName(bookings.filter((b) => b.checkout === today && isLive(b) && ["checkedin", "checkedout"].includes(statusOf(b))));
  const staying = sortByName(bookings.filter((b) => b.checkin < today && b.checkout > today && statusOf(b) === "checkedin"));
  const occupied = bookings.filter((b) => occupiesNight(b, today)).length;
  const blockedTonight = rooms.filter((r) => blockOn(blocks, r.room, today)).length;
  const leftDone = leaving.filter((b) => statusOf(b) === "checkedout").length;
  const arrivedCount = bookings.filter((b) => b.checkin === today && isLive(b)).length;
  const notArrived = arriving.filter(isOpen).length;

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#16233f]">
          {greet}, {name}
        </h1>
        <button type="button" onClick={onRefresh} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Refresh">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
      <div className="mb-3.5 flex gap-2">
        {(["today", "week"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full border px-4 py-1.5 text-[13px] font-medium ${tab === t ? "border-[#16233f] bg-[#16233f] text-white" : "border-slate-300 bg-white text-slate-700"}`}
          >
            {t === "today" ? "Today" : "Next 7 days"}
          </button>
        ))}
      </div>
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {loading && !bookings.length && <div className="py-8 text-center text-sm text-slate-500">Loading bookings…</div>}

      {tab === "today" ? (
        <>
          <div className="mb-3.5 grid grid-cols-3 gap-2 sm:gap-3">
            <Stat n={arrivedCount} l={notArrived ? `Arriving today · ${notArrived} to check in` : "Arriving today"} />
            <Stat n={leaving.length} l={`Leaving today${leftDone ? ` · ${leftDone} done` : ""}`} />
            <Stat
              n={
                <>
                  {occupied}
                  <span className="text-sm text-slate-500"> of {rooms.length}</span>
                </>
              }
              l={`Rooms occupied tonight${blockedTonight ? ` · ${blockedTonight} blocked` : ""}`}
            />
          </div>
          {attention.length > 0 && (
            <Card title="Needs attention" count={attention.length}>
              {attention.map((b) => (
                <BookingCard key={b.id} b={b} a={a} attention />
              ))}
            </Card>
          )}
          <Card title="Arriving today" count={arriving.length}>
            {arriving.length ? arriving.map((b) => <BookingCard key={b.id} b={b} a={a} />) : <div className="text-[13px] text-slate-500">No arrivals today</div>}
          </Card>
          <Card title="Leaving today" count={leaving.length}>
            {leaving.length ? leaving.map((b) => <BookingCard key={b.id} b={b} a={a} />) : <div className="text-[13px] text-slate-500">Nobody leaves today</div>}
          </Card>
          <Card title="Staying tonight" count={staying.length}>
            {staying.length ? staying.map((b) => <BookingCard key={b.id} b={b} a={a} />) : <div className="text-[13px] text-slate-500">No continuing stays</div>}
          </Card>
        </>
      ) : (
        <Card>
          {Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).map((d) => {
            const list = sortByName(bookings.filter((b) => b.checkin === d && isLive(b)));
            const blk = blocks.filter((k) => k.from === d);
            return (
              <div key={d}>
                <div className="mb-2 mt-3 flex flex-wrap items-center gap-2 text-[13px] font-bold text-[#16233f] first:mt-0">
                  {fmtDay(d)}
                  <span className="font-medium text-slate-500">
                    · {list.length ? `${list.length} arriving` : "no arrivals"}
                    {blk.map((k) => ` · ${k.room} blocked (${k.note})`).join("")}
                  </span>
                </div>
                {list.map((b) => (
                  <BookingCard key={b.id} b={b} a={a} />
                ))}
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
};

export default HomeView;
