"use client";
import { useState } from "react";
import { useSim } from "@/lib/store";
import { fmt, tc } from "@/lib/fmt";
import { Panel, Note, Controls, Select, Wrap, Tile } from "./ui";
import { COLS_DETALLE, COLS_RESUMEN, TURNO_NOMINAL, hora, rutasDelDia } from "@/lib/rutas";

const Cols = ({ w }: { w: readonly (number | null)[] }) => <colgroup>{w.map((x, i) => <col key={i} style={x ? { width: x } : undefined} />)}</colgroup>;
const tdc = "truncate";

export function RutasTurnos() {
  const s = useSim(), R = s.R, D = s.D, P = s.E.P, res = R.lastRes, [sel, setSel] = useState("");
  const SUBC: string[] = D.subz.map(tc), crT = R.lastCr || s.crews();
  const rutas = res ? rutasDelDia(R.lastLog, (o: any) => ({ mun: tc(D.mun[P.mun[o.i]]), sub: SUBC[P.sub[o.i]], vel: P.vel[o.i] })) : [];
  const cap = res?.cap ?? s.params.jor, ausentes = R.lastDisp.filter((d: boolean) => !d).length;
  const act = rutas.find(r => String(r.k) === sel) ?? [...rutas].sort((a, b) => b.paradas.length - a.paradas.length)[0];
  const extraTot = rutas.reduce((a, r) => a + r.extra, 0), conExtra = rutas.filter(r => r.extra > 0).length;
  const pct = (m: number) => Math.min(100, 100 * m / Math.max(cap, TURNO_NOMINAL)) + "%";

  return (
    <Panel id="rutT" title="D. Rutas y turnos" tag={res ? `día ${res.dia} · turno ${hora(0)}–${hora(cap)}` : "sin datos"}>
      <Note>Cada cuadrilla recorre sus OT en el orden en que la regla las despachó: la <b>ruta</b> es esa secuencia de paradas, con el traslado entre una y otra. El <b>turno</b> arranca a las {hora(0)}; los primeros {TURNO_NOMINAL} min son la jornada nominal y todo lo que pase de ahí cuenta como hora extra.</Note>
      {!rutas.length ? <p className="text-sm text-muted">Avance un día en la sección A para ver las rutas y los turnos de las cuadrillas.</p> : <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile l="Cuadrillas con ruta" v={fmt(rutas.length)} /><Tile l="Cuadrillas ausentes" v={fmt(ausentes)} />
          <Tile l="Cuadrillas con hora extra" v={fmt(conExtra)} alert={conExtra > 0} /><Tile l="Horas extra del día (min)" v={fmt(extraTot)} />
        </div>

        <h3 className="font-head text-sm font-bold text-ink">Resumen por cuadrilla</h3>
        <Wrap><table className="tbl w-full table-fixed">
          <Cols w={COLS_RESUMEN} />
          <thead><tr><th className="t">Cuadrilla</th><th className="t">Subzona</th><th className="t">Ruta (municipios)</th><th>Paradas</th><th>Traslado min</th><th>Km</th><th>Servicio min</th><th>Fin de turno</th><th>Extra min</th></tr></thead>
          <tbody>{rutas.map(r => { const ruta = r.paradas.map(p => p.mun).join(" → "); return (
            <tr key={r.k} className={r === act ? "best" : ""} onClick={() => setSel(String(r.k))} style={{ cursor: "pointer" }}>
              <td className={"t " + tdc} title={crT.id[r.k]}>{crT.id[r.k]}</td><td className={"t " + tdc} title={SUBC[crT.sub[r.k]]}>{SUBC[crT.sub[r.k]]}</td>
              <td className={"t " + tdc} title={ruta}>{ruta}</td><td>{r.paradas.length}</td><td>{fmt(r.traslado)}</td><td>{fmt(r.km, 1)}</td><td>{fmt(r.servicio)}</td>
              <td>{hora(r.fin)}</td><td className={r.extra ? "text-bad" : ""}>{r.extra ? fmt(r.extra) : "—"}</td>
            </tr>) })}</tbody>
        </table></Wrap>

        {act && <>
          <Controls>
            <Select label="Ruta de la cuadrilla" value={String(act.k)} onChange={setSel}>{rutas.map(r => <option key={r.k} value={r.k}>{crT.id[r.k]} · {r.paradas.length} paradas</option>)}</Select>
            <span className="text-xs text-muted">{SUBC[crT.sub[act.k]]} · sale {hora(0)} · termina {hora(act.fin)}</span>
          </Controls>
          <div aria-label={`Turno de ${crT.id[act.k]}: ${hora(0)} a ${hora(act.fin)}`} role="img" className="relative h-6 rounded bg-band">
            {act.paradas.map(p => <i key={p.n} className="absolute top-0 h-full" style={{ left: pct(p.llega - p.td), width: pct(p.td), background: "var(--travel)" }} />)}
            {act.paradas.map(p => <i key={"s" + p.n} className="absolute top-0 h-full" style={{ left: pct(p.llega), width: pct(p.ts), background: p.fallo ? "var(--bad)" : p.apoyo ? "var(--help)" : "var(--accent-2)" }} />)}
            <i className="absolute top-[-3px] h-[calc(100%+6px)] w-0.5 bg-ink" style={{ left: pct(TURNO_NOMINAL) }} title={`Fin de la jornada nominal (${hora(TURNO_NOMINAL)})`} />
          </div>
          <div className="flex justify-between font-mono text-[11px] text-muted"><span>{hora(0)}</span><span>▏{hora(TURNO_NOMINAL)} fin nominal</span><span>{hora(Math.max(cap, TURNO_NOMINAL))}</span></div>
          <Wrap><table className="tbl w-full table-fixed">
            <Cols w={COLS_DETALLE} />
            <thead><tr><th>#</th><th>Llega</th><th>OT</th><th className="t">Municipio</th><th className="t">Subzona</th><th>Traslado min</th><th>Km</th><th>Servicio min</th><th>Sale</th><th className="t">Estado</th></tr></thead>
            <tbody>{act.paradas.map(p => (
              <tr key={p.n}><td>{p.n}</td><td>{hora(p.llega)}</td><td>#{p.ot}</td><td className={"t " + tdc} title={p.mun}>{p.mun}</td><td className={"t " + tdc} title={p.sub}>{p.sub}</td>
                <td>{fmt(p.td)}</td><td>{fmt(p.km, 1)}</td><td>{fmt(p.ts)}</td><td className={p.sale > TURNO_NOMINAL ? "text-bad" : ""}>{hora(p.sale)}</td>
                <td className="t"><span className={`pill ${p.fallo ? "bad" : p.apoyo ? "info" : "good"}`}>{p.fallo ? "fallida" : p.apoyo ? "apoyo" : "atendida"}</span></td></tr>))}</tbody>
          </table></Wrap>
          <Note>Gris: traslado · naranja: servicio · azul: apoyo a otra subzona · rojo: visita fallida (la OT reaparece al día siguiente). La barra negra marca el fin de la jornada nominal.</Note>
        </>}
      </>}
    </Panel>
  );
}
