"use client";
import { useState } from "react";

export function ContactoForm() {
  const [est, setEst] = useState<"" | "enviando" | "ok" | "error">(""), [msg, setMsg] = useState("");
  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget, d = Object.fromEntries(new FormData(f));
    setEst("enviando");
    const r = await fetch("/api/contacto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).catch(() => null);
    if (r?.ok) { setEst("ok"); f.reset() } else { setEst("error"); setMsg((await r?.json().catch(() => null))?.error ?? "No se pudo enviar. Intente de nuevo.") }
  }
  const cls = "mt-1 w-full rounded-lg border border-rule bg-panel px-3 py-2 text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/30";
  return (
    <form onSubmit={enviar} className="grid gap-4 rounded-2xl border border-rule bg-panel p-6 shadow-lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-ink">Nombre<input name="nombre" required maxLength={120} autoComplete="name" className={cls} /></label>
        <label className="text-sm font-semibold text-ink">Correo<input name="correo" type="email" required maxLength={160} autoComplete="email" className={cls} /></label>
      </div>
      <label className="text-sm font-semibold text-ink">Organización <span className="font-normal text-muted">(opcional)</span><input name="organizacion" maxLength={160} autoComplete="organization" className={cls} /></label>
      <label className="text-sm font-semibold text-ink">¿Qué desea resolver?<textarea name="mensaje" required maxLength={2000} rows={4} className={cls} placeholder="Cuéntenos cuántas cuadrillas y órdenes de trabajo maneja y qué quiere mejorar." /></label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary !px-6 !py-2.5" disabled={est === "enviando"}>{est === "enviando" ? "Enviando…" : "Enviar mensaje"}</button>
        <span role="status" aria-live="polite" className={`text-sm ${est === "ok" ? "text-good" : "text-bad"}`}>{est === "ok" ? "Mensaje recibido. Gracias, le responderemos pronto." : est === "error" ? msg : ""}</span>
      </div>
    </form>
  );
}
