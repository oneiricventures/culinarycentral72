import React, { useEffect, useState } from "react";
import { Camera, Upload, X } from "lucide-react";
import { FieldError, inputCls } from "./ui";

export type GuestEntry = { name: string; front: File | null; back: File | null };
export const MAX_RAW_BYTES = 15 * 1024 * 1024; // photos are shrunk to ~1600px before upload

const Preview: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null;
};

const IdSlot: React.FC<{
  side: "front" | "back";
  file: File | null;
  error?: string;
  onFile: (f: File | null) => void;
}> = ({ side, file, error, onFile }) => {
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (f) onFile(f);
  };
  const btn = "flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-1 text-xs font-semibold text-[#16233f] hover:bg-slate-50";
  return (
    <div
      data-err={error ? "1" : undefined}
      className={`flex flex-col gap-1.5 rounded-lg border p-2 ${error ? "border-red-500 bg-red-50/40" : file ? "border-emerald-300 bg-white" : "border-dashed border-slate-300 bg-white"}`}
    >
      <div className="text-xs font-bold text-slate-700">
        {side === "front" ? (
          <>
            Front <span className="text-red-600">*</span>
          </>
        ) : (
          <>
            Back <span className="font-normal text-slate-400">(optional)</span>
          </>
        )}
      </div>
      <div className="relative flex h-16 items-center justify-center overflow-hidden rounded-md bg-slate-100 text-[11px] text-slate-400">
        {file ? <Preview file={file} /> : side === "front" ? "Required" : "If ID has a back"}
        {file && (
          <button type="button" onClick={() => onFile(null)} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/70 text-white" aria-label="Remove photo">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <label className={btn}>
          <Camera className="h-3.5 w-3.5" /> Camera
          <input type="file" accept="image/*" capture="environment" hidden onChange={pick} />
        </label>
        <label className={btn}>
          <Upload className="h-3.5 w-3.5" /> Upload
          <input type="file" accept="image/*" hidden onChange={pick} />
        </label>
      </div>
      <FieldError msg={error} />
    </div>
  );
};

/** One block per guest: name + ID front (required) + ID back (optional). Errors keyed gn{i}, gf{i}. */
const GuestIdBlocks: React.FC<{
  guests: GuestEntry[];
  errors: Record<string, string>;
  onChange: (i: number, patch: Partial<GuestEntry>) => void;
  onError: (key: string, msg: string | null) => void;
}> = ({ guests, errors, onChange, onError }) => (
  <div className="space-y-2.5">
    {guests.map((g, i) => (
      <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
        <div className="mb-1.5 flex justify-between text-[12.5px] font-bold text-[#16233f]">
          <span>
            Guest {i + 1}
            {i === 0 ? " · primary" : ""}
          </span>
          {g.front && <span className="font-semibold text-emerald-700">✓ ID added</span>}
        </div>
        <input
          className={inputCls(!!errors[`gn${i}`])}
          data-err={errors[`gn${i}`] ? "1" : undefined}
          placeholder="Full name as on ID"
          value={g.name}
          onChange={(e) => {
            onChange(i, { name: e.target.value });
            if (errors[`gn${i}`]) onError(`gn${i}`, null);
          }}
        />
        <FieldError msg={errors[`gn${i}`]} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["front", "back"] as const).map((side) => (
            <IdSlot
              key={side}
              side={side}
              file={g[side]}
              error={side === "front" ? errors[`gf${i}`] : errors[`gb${i}`]}
              onFile={(f) => {
                const key = side === "front" ? `gf${i}` : `gb${i}`;
                if (f && f.size > MAX_RAW_BYTES) {
                  onError(key, "Photo is too large (max 15 MB)");
                  return;
                }
                onChange(i, { [side]: f } as Partial<GuestEntry>);
                onError(key, null);
              }}
            />
          ))}
        </div>
      </div>
    ))}
  </div>
);

export default GuestIdBlocks;

export const resizeGuests = async (guests: GuestEntry[], resize: (f: File) => Promise<string>) => {
  const out: { name: string; front: string; back: string }[] = [];
  for (const g of guests) {
    out.push({ name: g.name.trim(), front: g.front ? await resize(g.front) : "", back: g.back ? await resize(g.back) : "" });
  }
  return out;
};

export const scrollToFirstError = () =>
  setTimeout(() => document.querySelector('[data-err="1"]')?.scrollIntoView({ block: "center", behavior: "smooth" }), 30);
