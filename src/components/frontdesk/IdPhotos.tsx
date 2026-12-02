import React, { useEffect, useState } from "react";
import { api } from "@/lib/frontdeskApi";
import { parseKyc, type KycEntry } from "@/lib/frontdeskUtils";
import { Modal } from "./ui";

// Photos are fetched through the backend, so staff don't need access to the owner's Google Drive.
const cache = new Map<string, Promise<string>>();
const loadPhoto = (fileId: string) => {
  if (!cache.has(fileId)) {
    cache.set(
      fileId,
      api<{ dataUrl: string }>("photo", { fileId }).then((r) => {
        if (r.result === "success") return r.dataUrl;
        cache.delete(fileId);
        throw new Error("not found");
      }),
    );
  }
  return cache.get(fileId)!;
};

const Thumb: React.FC<{ e: KycEntry; auto: boolean; big?: boolean; onOpen: (src: string, label: string) => void }> = ({ e, auto, big, onOpen }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const load = () => {
    if (!e.fileId) {
      window.open(e.url, "_blank", "noopener");
      return;
    }
    setState("loading");
    loadPhoto(e.fileId)
      .then((s) => {
        setSrc(s);
        setState("idle");
      })
      .catch(() => setState("error"));
  };
  useEffect(() => {
    if (auto && e.fileId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, e.fileId]);
  return (
    <button
      type="button"
      onClick={() => (src ? onOpen(src, e.label) : load())}
      className={`flex items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100 text-center text-[11px] leading-tight text-slate-600 ${
        big ? "h-28 w-full" : "h-[58px] w-[92px]"
      }`}
      title={e.label}
    >
      {src ? (
        <img src={src} alt={e.label} className="h-full w-full object-cover" />
      ) : state === "loading" ? (
        "Loading…"
      ) : state === "error" ? (
        "Can't load · tap to retry"
      ) : (
        <span className="px-1">{e.label}</span>
      )}
    </button>
  );
};

const IdPhotos: React.FC<{ kyc?: string; auto?: boolean; big?: boolean }> = ({ kyc, auto = false, big = false }) => {
  const { photos } = parseKyc(kyc);
  const [open, setOpen] = useState<{ src: string; label: string } | null>(null);
  if (!photos.length) return <span className="text-xs text-slate-500">Added at check-in</span>;
  return (
    <>
      <div className={big ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "flex flex-wrap gap-2"}>
        {photos.map((p) => (
          <Thumb key={p.url} e={p} auto={auto} big={big} onOpen={(src, label) => setOpen({ src, label })} />
        ))}
      </div>
      {!auto && <div className="mt-1 text-[11px] text-slate-400">Tap a tile to load the photo.</div>}
      {open && (
        <Modal title={open.label} onClose={() => setOpen(null)}>
          <img src={open.src} alt={open.label} className="mx-auto max-h-[75vh] w-auto rounded-lg" />
        </Modal>
      )}
    </>
  );
};

export default IdPhotos;
