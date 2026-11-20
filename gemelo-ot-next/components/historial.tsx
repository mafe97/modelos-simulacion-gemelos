"use client";
import { useCallback, useEffect, useState } from "react";
import { fmt, pct } from "@/lib/fmt";
import { Panel, Wrap, Note, Controls } from "./ui";

const f = (d: string) => new Date(d).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
export function Historial() {
  const [h, setH] = useState<any>(null), [txt, setTxt] = useState(""), [err, setErr] = useState("");
  const cargar = useCallback(() => fetch("/api/historial").then(r => r.json()).then(setH).catch(() => setErr("No se pudo leer la base de datos.")), []);
  useEffect(() => { cargar() }, [cargar]);
  const nota = async () => { if (!txt.trim()) return; await fetch("/api/bitacora", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: txt }) }); setTxt(""); cargar() };
  const borrar = async (id: number) => { await fetch("/api/bitacora?id=" + id, { method: "DELETE" }); cargar() };
  if (err) return <p className="text-bad">{err}</p>;
  if (!h) return <p className="text-muted">Cargando…</p>;
  return (
    <>
      <div className="grid gap-1"><h2 className="font-head text-xl font-bold text-ink">Historial en la base de datos</h2><p className="max-w-[80ch] text-ink2">Todo lo que guarda la plataforma queda en PostgreSQL: corridas del simulador, validaciones del gemelo, decisiones del tablero y notas de la bitácora.</p></div>
      <Panel id="h1" title="Corridas del simulador" tag={`${h.simulaciones.length} guardadas`}>
        <Wrap><table className="tbl"><thead><tr><th>#</th><th className="t">Fecha</th><th>Semilla</th><th>Días</th><th className="t">Regla</th><th>Cuadrillas</th><th>Jornada</th><th>Deuda ANS</th><th>Incumpl.</th><th>Terminadas</th></tr></thead>
          <tbody>{h.simulaciones.length ? h.simulaciones.map((r: any) => <tr key={r.id}><td>{r.id}</td><td className="t">{f(r.creada)}</td><td>{r.semilla}</td><td>{r.dias}</td><td className="t">{r.regla}</td><td>{r.cuadrillas}</td><td>{r.jornada}</td><td>{r.deuda_ans}</td><td>{pct(r.incumplimiento)}</td><td>{r.terminadas}</td></tr>) : <tr><td className="t text-muted">Aún no hay corridas. Use «Guardar corrida» en el Simulador.</td></tr>}</tbody></table></Wrap>
      </Panel>
      <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
        <Panel id="h2" title="Decisiones del tablero" tag={`${h.decisiones.length}`}>
          {h.decisiones.length ? h.decisiones.map((d: any) => <details key={d.id} className="rounded-lg border border-rule p-2"><summary className="cursor-pointer text-sm font-semibold text-ink">#{d.id} · {d.titulo} <span className="font-normal text-muted">({f(d.creada)})</span></summary><pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-ink2">{d.informe}</pre></details>) : <Note>Sin decisiones guardadas.</Note>}
        </Panel>
        <Panel id="h3" title="Validaciones gemelo contra realidad" tag={`${h.validaciones.length}`}>
          <Wrap><table className="tbl"><thead><tr><th>Corrida</th><th className="t">Decisión</th><th>Predicho</th><th>Observado</th><th className="t">Banda</th></tr></thead>
            <tbody>{h.validaciones.length ? h.validaciones.map((v: any) => <tr key={v.id}><td>#{v.simulacion_id ?? "—"}</td><td className="t">{v.decision}</td><td>{fmt(v.predicho, 1)}</td><td>{fmt(v.observado, 0)}</td><td className="t"><span className={`pill ${v.dentro ? "good" : "bad"}`}>{v.dentro ? "dentro" : "fuera"}</span></td></tr>) : <tr><td className="t text-muted">Sin validaciones.</td></tr>}</tbody></table></Wrap>
        </Panel>
      </div>
      <Panel id="h4" title="Bitácora del proyecto">
        <Controls><input value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === "Enter" && nota()} maxLength={2000} placeholder="Escriba una nota (decisión, hallazgo, pendiente)…" aria-label="Nueva nota" className="min-w-0 flex-1 rounded-lg border border-rule bg-panel px-3 py-1.5 text-sm text-ink" /><button className="btn btn-primary" onClick={nota}>Agregar nota</button></Controls>
        <ul className="grid gap-1 text-sm">{h.bitacora.map((b: any) => <li key={b.id} className="flex items-start justify-between gap-3 border-b border-grid py-1"><span><span className="mr-2 font-mono text-xs text-muted">{f(b.creada)}</span><span className={`pill mr-2 ${b.tipo === "sistema" ? "mute" : "info"}`}>{b.tipo}</span>{b.texto}</span>{b.tipo !== "sistema" && <button className="text-xs text-muted underline" onClick={() => borrar(b.id)}>borrar</button>}</li>)}</ul>
      </Panel>
    </>
  );
}
