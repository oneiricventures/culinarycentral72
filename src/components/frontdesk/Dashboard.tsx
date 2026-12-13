import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, CalendarPlus, Home, List, LogOut, Menu as MenuIcon, Plus, QrCode } from "lucide-react";
import Brand from "./Brand";
import NotificationsControl from "./NotificationsControl";
import HomeView from "./HomeView";
import CalendarView from "./CalendarView";
import CheckInsView from "./CheckInsView";
import CheckInForm from "./CheckInForm";
import { BlockDialog, CancelBookingDialog, CheckoutDialog, ChoiceDialog, DetailsDialog, GuestQrDialog, VerifyDialog, ViewBlockDialog } from "./Dialogs";
import NewBookingForm from "./NewBookingForm";
import type { Actions } from "./BookingViews";
import { Toast } from "./ui";
import { api, errMsg, getName, setUnauthorizedHandler, type Block, type Booking, type Me, type Room } from "@/lib/frontdeskApi";
import { addDays, todayIso } from "@/lib/frontdeskUtils";

type View = "home" | "calendar" | "checkins" | "menu";
type ModalState =
  | { kind: "details"; b: Booking }
  | { kind: "checkin"; b: Booking | null }
  | { kind: "checkout"; b: Booking }
  | { kind: "qr"; b: Booking | null }
  | { kind: "verify"; b: Booking }
  | { kind: "block"; room: string; from: string; last: string }
  | { kind: "booking"; room?: string; from?: string; checkout?: string }
  | { kind: "cancel"; b: Booking }
  | { kind: "newChoice" }
  | { kind: "rangeChoice"; room: string; from: string; last: string }
  | { kind: "viewblock"; k: Block }
  | null;

type Props = { onLogout: (msg?: string) => void; onSessionExpired: () => void };

const RECHECK_MS = 5 * 60 * 1000; // re-check the Staff Access list every 5 minutes

const usePhone = () => {
  const q = "(max-width: 899px)";
  const [phone, setPhone] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
};

const Dashboard: React.FC<Props> = ({ onLogout }) => {
  const isPhone = usePhone();
  const [view, setView] = useState<View>("home");
  const [sideOpen, setSideOpen] = useState(true);
  const [me, setMe] = useState<Me | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [home, setHome] = useState<{ bookings: Booking[]; blocks: Block[]; loading: boolean; error: string | null }>({
    bookings: [],
    blocks: [],
    loading: true,
    error: null,
  });

  // lost session / removed from Staff Access -> back to sign-in with a message
  useEffect(() => {
    setUnauthorizedHandler((msg) => onLogout(msg));
    return () => setUnauthorizedHandler(null);
  }, [onLogout]);

  // who am I + rooms; re-checked every few minutes and whenever the app comes back to the front
  const loadMe = useCallback(() => {
    api<{ me: Me; rooms: Room[] }>("me").then((r) => {
      if (r.result === "success") {
        setMe(r.me);
        setRooms(r.rooms || []);
      }
    });
  }, []);
  useEffect(() => {
    loadMe();
    const t = setInterval(loadMe, RECHECK_MS);
    const onVis = () => document.visibilityState === "visible" && loadMe();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadMe]);

  const loadHome = useCallback(() => {
    const today = todayIso();
    setHome((h) => ({ ...h, loading: true }));
    api<{ rows: Booking[]; blocks: Block[] }>("bookings", { from: addDays(today, -1), to: addDays(today, 8) }).then((r) => {
      if (r.result === "success") setHome({ bookings: r.rows || [], blocks: r.blocks || [], loading: false, error: null });
      else setHome((h) => ({ ...h, loading: false, error: r.result === "error" ? r.message || "Could not load bookings." : h.error }));
    });
  }, []);
  useEffect(() => {
    loadHome();
  }, [loadHome, refreshKey]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3400);
  }, []);
  // Phone back button: close the open screen first, go back to Home, and only close the app on a second press.
  const navRef = useRef({ modal: null as ModalState, view: "home" as View, flash });
  navRef.current = { modal, view, flash };
  useEffect(() => {
    const guard = () => window.history.pushState({ frontdeskGuard: true }, "");
    guard();
    let armed = false;
    let timer: number | undefined;
    const onBack = () => {
      const { modal: m, view: v, flash: say } = navRef.current;
      if (m) {
        setModal(null);
        guard();
        return;
      }
      if (v !== "home") {
        setView("home");
        window.scrollTo({ top: 0 });
        guard();
        return;
      }
      if (armed) return;
      armed = true;
      say("Press back again to close the app");
      timer = window.setTimeout(() => {
        armed = false;
        guard();
      }, 2500);
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      window.clearTimeout(timer);
    };
  }, []);

  const done = useCallback(
    (msg: string) => {
      setModal(null);
      setRefreshKey((k) => k + 1);
      flash(msg);
    },
    [flash],
  );

  const a: Actions = {
    details: (b) => setModal({ kind: "details", b }),
    complete: (b) => setModal({ kind: "checkin", b }),
    qr: (b) => setModal({ kind: "qr", b }),
    checkout: (b) => setModal({ kind: "checkout", b }),
    verify: (b) => setModal({ kind: "verify", b }),
    cancel: (b) => setModal({ kind: "cancel", b }),
    ack: (b) => {
      api("ack", { id: b.id }).then((r) => (r.result === "success" ? done("Noted — removed from Needs attention") : flash(errMsg(r))));
    },
  };

  const signOut = async () => {
    await api("logout");
    onLogout();
  };

  const name = me?.name || getName() || "";
  const nav: { v: View; label: string; icon: React.ReactNode }[] = [
    { v: "home", label: "Home", icon: <Home className="h-5 w-5" /> },
    { v: "calendar", label: "Calendar", icon: <CalendarDays className="h-5 w-5" /> },
    { v: "checkins", label: "Check-ins", icon: <List className="h-5 w-5" /> },
  ];
  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
    loadMe(); // also re-checks Staff Access
    if (v === "home") loadHome();
  };

  const content =
    view === "home" ? (
      <HomeView name={name.split(" ")[0]} rooms={rooms} bookings={home.bookings} blocks={home.blocks} loading={home.loading} error={home.error} onRefresh={loadHome} a={a} />
    ) : view === "calendar" ? (
      <CalendarView
        rooms={rooms}
        isPhone={isPhone}
        refreshKey={refreshKey}
        onOpenBooking={(b) => setModal({ kind: "details", b })}
        onOpenBlock={(k) => setModal({ kind: "viewblock", k })}
        onNewBlock={(room, from, last) => setModal({ kind: "rangeChoice", room, from, last })}
      />
    ) : view === "checkins" ? (
      <CheckInsView isPhone={isPhone} refreshKey={refreshKey} a={a} onNew={() => setModal({ kind: "checkin", b: null })} onNewBooking={() => setModal({ kind: "booking" })} onWalkInQr={() => setModal({ kind: "qr", b: null })} />
    ) : (
      <>
        <h1 className="mb-3 text-xl font-bold text-[#16233f]">Menu</h1>
        <div className="rounded-xl border border-slate-200 bg-white px-3">
          <div className="border-b border-slate-100 px-2 py-3.5">
            <b>{name}</b>
            <div className="text-xs text-slate-500">
              {me?.role || ""}
              {me?.email ? ` · ${me.email}` : ""}
            </div>
          </div>
          <button type="button" onClick={() => setModal({ kind: "booking" })} className="flex w-full items-center gap-3 border-b border-slate-100 px-2 py-3.5 text-left text-sm font-medium text-slate-700">
            <CalendarPlus className="h-5 w-5" /> New booking (advance)
          </button>
          <button type="button" onClick={() => setModal({ kind: "qr", b: null })} className="flex w-full items-center gap-3 border-b border-slate-100 px-2 py-3.5 text-left text-sm font-medium text-slate-700">
            <QrCode className="h-5 w-5" /> Walk-in guest QR
          </button>
          <button type="button" onClick={signOut} className="flex w-full items-center gap-3 px-2 py-3.5 text-left text-sm font-medium text-slate-700">
            <LogOut className="h-5 w-5" /> Sign out
          </button>
        </div>
      </>
    );

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f6fa]">
      <header className="sticky top-0 z-30 bg-[#16233f] text-white">
        <div className="flex items-center gap-2.5 px-3 py-2.5 sm:px-4">
          {!isPhone && (
            <button type="button" onClick={() => setSideOpen((o) => !o)} className="rounded-md p-1.5 hover:bg-white/10" aria-label="Toggle menu">
              <MenuIcon className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <Brand onClick={() => go("home")} />
          </div>
          {!isPhone && name && (
            <span className="whitespace-nowrap text-xs text-slate-300">
              {name}
              {me?.role ? ` · ${me.role}` : ""}
            </span>
          )}
          <NotificationsControl />
        </div>
      </header>

      <div className="flex flex-1">
        {!isPhone && (
          <nav className={`sticky top-16 flex h-[calc(100vh-4rem)] shrink-0 flex-col gap-0.5 border-r border-slate-200 bg-white px-2.5 py-3.5 ${sideOpen ? "w-56" : "w-[68px]"}`}>
            {nav.map((n) => (
              <button
                key={n.v}
                type="button"
                onClick={() => go(n.v)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${view === n.v ? "bg-[#eef2f9] font-bold text-[#16233f]" : "font-medium text-slate-700 hover:bg-slate-100"}`}
                title={n.label}
              >
                {n.icon}
                {sideOpen && n.label}
              </button>
            ))}
            <hr className="mx-1 my-2.5 border-slate-200" />
            <button type="button" onClick={() => setModal({ kind: "checkin", b: null })} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100" title="New check-in">
              <Plus className="h-5 w-5" />
              {sideOpen && "New check-in"}
            </button>
            <button type="button" onClick={() => setModal({ kind: "booking" })} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100" title="New booking (advance)">
              <CalendarPlus className="h-5 w-5" />
              {sideOpen && "New booking"}
            </button>
            <button type="button" onClick={() => setModal({ kind: "qr", b: null })} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100" title="Walk-in guest QR">
              <QrCode className="h-5 w-5" />
              {sideOpen && "Walk-in guest QR"}
            </button>
            <button type="button" onClick={signOut} className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100" title="Sign out">
              <LogOut className="h-5 w-5" />
              {sideOpen && "Sign out"}
            </button>
          </nav>
        )}
        <main className={`min-w-0 flex-1 ${isPhone ? "px-3 pb-28 pt-3" : "px-6 pb-10 pt-5"}`}>
          <div className="mx-auto max-w-[1080px]">{content}</div>
        </main>
      </div>

      {isPhone && (
        <>
          <button
            type="button"
            onClick={() => setModal({ kind: "newChoice" })}
            className="fixed bottom-[84px] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#c9a24b] text-white shadow-xl"
            aria-label="New check-in"
          >
            <Plus className="h-7 w-7" />
          </button>
          <nav className="fixed inset-x-0 bottom-0 z-30 flex h-[66px] border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
            {[...nav, { v: "menu" as View, label: "Menu", icon: <MenuIcon className="h-5 w-5" /> }].map((n) => (
              <button
                key={n.v}
                type="button"
                onClick={() => go(n.v)}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${view === n.v ? "font-bold text-[#16233f]" : "text-slate-400"}`}
              >
                {n.icon}
                {n.label}
              </button>
            ))}
          </nav>
        </>
      )}

      {modal?.kind === "details" && <DetailsDialog b={modal.b} a={a} onClose={() => setModal(null)} />}
      {modal?.kind === "checkin" && (
        <CheckInForm booking={modal.b} rooms={rooms} onClose={() => setModal(null)} onSaved={done} onShowQr={(b) => setModal({ kind: "qr", b })} />
      )}
      {modal?.kind === "checkout" && <CheckoutDialog b={modal.b} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "qr" && <GuestQrDialog b={modal.b} onClose={() => setModal(null)} onToast={flash} />}
      {modal?.kind === "verify" && <VerifyDialog b={modal.b} rooms={rooms} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "booking" && (
        <NewBookingForm rooms={rooms} prefill={{ room: modal.room, from: modal.from, checkout: modal.checkout }} onClose={() => setModal(null)} onSaved={done} />
      )}
      {modal?.kind === "cancel" && <CancelBookingDialog b={modal.b} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "newChoice" && (
        <ChoiceDialog
          title="Add"
          onClose={() => setModal(null)}
          options={[
            { label: "Check in a guest now", hint: "Guest is at the desk (ID photos, payment)", tone: "primary", onPick: () => setModal({ kind: "checkin", b: null }) },
            { label: "New booking (advance)", hint: "Direct, phone or Google booking for today or a later date", onPick: () => setModal({ kind: "booking" }) },
          ]}
        />
      )}
      {modal?.kind === "rangeChoice" && (
        <ChoiceDialog
          title={`${modal.room} · ${modal.from}${modal.last !== modal.from ? " → " + modal.last : ""}`}
          onClose={() => setModal(null)}
          options={[
            {
              label: "New booking for these nights",
              hint: "Advance booking — the guest checks in on arrival",
              tone: "primary",
              onPick: () => setModal({ kind: "booking", room: modal.room, from: modal.from, checkout: addDays(modal.last, 1) }),
            },
            { label: "Block the room", hint: "Maintenance, owner use, etc.", onPick: () => setModal({ kind: "block", room: modal.room, from: modal.from, last: modal.last }) },
          ]}
        />
      )}
      {modal?.kind === "block" && <BlockDialog room={modal.room} from={modal.from} last={modal.last} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "viewblock" && <ViewBlockDialog k={modal.k} onClose={() => setModal(null)} onDone={done} />}
      <Toast msg={toast} />
    </div>
  );
};

export default Dashboard;
