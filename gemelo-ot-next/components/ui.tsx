"use client";
import type { ReactNode } from "react";

export const Panel = ({ title, tag, children, id }: { title: string; tag?: ReactNode; children: ReactNode; id?: string }) => (
  <section className="panel" aria-labelledby={id}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="font-head text-[1.05rem] font-bold leading-tight text-ink">{title}</h2>
      {tag && <span className="max-w-full rounded-full bg-band px-2.5 py-0.5 font-mono text-[11px] text-muted">{tag}</span>}
    </div>
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">{children}</div>
  </section>
);
export const Note = ({ children }: { children: ReactNode }) => <p className="max-w-[72ch] text-[13px] text-muted">{children}</p>;
export const H3 = ({ children }: { children: ReactNode }) => <h3 className="font-head text-[0.95rem] font-semibold text-ink">{children}</h3>;
export const Controls = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-end gap-x-4 gap-y-2">{children}</div>;
export const Wrap = ({ children }: { children: ReactNode }) => <div className="min-w-0 overflow-x-auto">{children}</div>;

export function Slider({ label, value, min, max, step, onChange, out, w = "w-40" }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; out: string; w?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink2">
      <span className="flex justify-between gap-3">{label}<output className="font-mono text-ink">{out}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} className={`${w} max-w-full accent-[var(--accent)]`} />
    </label>
  );
}
export function Select({ label, value, onChange, children, inline }: { label: string; value: string | number; onChange: (v: string) => void; children: ReactNode; inline?: boolean }) {
  return (
    <label className={`flex text-xs font-semibold text-ink2 ${inline ? "items-center gap-2" : "flex-col gap-1"}`}>
      {label}
      <select value={value} onChange={e => onChange(e.target.value)} className="rounded-lg border border-rule bg-panel px-2 py-1.5 text-sm font-normal text-ink">{children}</select>
    </label>
  );
}
export const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-center gap-2 text-sm text-ink2"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="size-4 accent-[var(--accent)]" />{label}</label>
);
export const Tile = ({ l, v, alert }: { l: string; v: ReactNode; alert?: boolean }) => (
  <div className={`min-w-0 rounded-lg border px-3 py-2 ${alert ? "border-bad bg-bad-soft" : "border-rule bg-band"}`}>
    <span className="block text-[11px] leading-tight text-muted">{l}</span><b className="font-mono text-lg tabular-nums text-ink">{v}</b>
  </div>
);
export const Kpi = ({ l, v, s, c }: { l: string; v: string; s: string; c: string }) => {
  const col: Record<string, string> = { good: "border-good", warn: "border-warn", bad: "border-bad", none: "border-rule" };
  const ic: Record<string, string> = { good: "✓", warn: "!", bad: "✕", none: "" };
  return (
    <div className={`min-w-0 rounded-lg border-t-4 bg-band px-3 py-2 ${col[c]}`}>
      <span className="flex items-center justify-between text-[11px] text-muted">{l}<span aria-hidden className={`font-bold ${c === "good" ? "text-good" : c === "warn" ? "text-warn" : "text-bad"}`}>{ic[c]}</span></span>
      <span className="block font-mono text-xl tabular-nums text-ink">{v}</span><span className="block text-[11px] text-muted">{s}</span>
    </div>
  );
};
export const Callout = ({ kind, title, children }: { kind: string; title: string; children: ReactNode }) => (
  <div className={`callout ${kind}`}><b className="font-semibold text-ink">{title}</b><div className="mt-1 text-ink2">{children}</div></div>
);
export const Prog = ({ p }: { p: number }) => <div className="h-1.5 w-full overflow-hidden rounded bg-band"><i className="block h-full bg-accent transition-[width]" style={{ width: p * 100 + "%" }} /></div>;
export const Legend = ({ items }: { items: [string, string][] }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink2">{items.map(([n, c]) => <span key={n} className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-sm" style={{ background: c }} />{n}</span>)}</div>
);
