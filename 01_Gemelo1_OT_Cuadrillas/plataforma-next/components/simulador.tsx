"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSim, type Cyc } from "@/lib/store";
import { RULES, RN, RS, fmt, tc } from "@/lib/fmt";
import { Panel, Note, H3, Controls, Wrap, Slider, Select, Check, Tile, Prog, Legend } from "./ui";
import { CargaChart, Gantt, HistLine, useAnimClock } from "./charts";
import { RutasTurnos } from "./rutas";

const CYC: [Cyc, string, string][] = [
  ["obs", "1 · Observar", "La realidad avanza; el gemelo no ve los tiempos reales que vendrán."], ["sync", "2 · Sincronizar", "Copia OT abiertas, vencimientos e intentos."],
  ["exp", "3 · Experimentar", "Varios futuros por alternativa, los mismos para todas."], ["dec", "4 · Decidir y aplicar", "Alternativa con menor deuda ANS esperada."], ["eval", "5 · Evaluar", "¿Coincidió lo observado con lo predicho?"],
];

export function Simulador() {
  const s = useSim(), R = s.R, p = s.params, D = s.D, P = s.E.P;
  const ESPS: string[] = D.esps.map(tc).map((x: string) => x.replace("Medida Especial", "Medida especial")), SUBC: string[] = D.subz.map(tc);
  const [fE, setFE] = useState(""), [fS, setFS] = useState(""), [fT, setFT] = useState(""), [apl, setApl] = useState(""), [saved, setSaved] = useState("");
  const { clock, label } = useAnimClock(s.animRes, () => s.finAnim());
  const st = s.E.estado(R.ots, R.dia), ant = s.antig, cr = s.crews(), G = s.G;
  const ok = !!(G.copia && ant === 0) && !s.busy, best = G.res ? G.res.alts.reduce((a: any, b: any) => a.dm <= b.dm ? a : b) : null;
  /* OT cargadas por CSV: se consulta cada 8 s y, si «inyectar automáticamente» está activo, entran solas al backlog */
  useEffect(() => {
    const t = setInterval(() => { s.revisarCargadas().then(() => { if (s.autoCarg && s.pendCarg > 0 && !s.busy) s.inyectarCargadas() }).catch(() => {}) }, 8000);
    s.revisarCargadas().catch(() => {}); return () => clearInterval(t);
  }, [s]);
  const animating = !!s.animRes && s.busy && clock < 1e8;

  /* carga por subzona */
  const rowsC = SUBC.map((nm, i) => { const open = (G.copia ? G.copia : R.ots.filter(o => !o.done && o.rel < R.dia)).filter(o => P.sub[o.i] === i).length; let c = 0; for (let k = 0; k < cr.n; k++) if (cr.sub[k] === i) c++; return { nm, open, c, r: c ? open / c : 0 } });
  /* detalle de OT */
  let rows = R.ots.filter(o => !o.done && o.rel < R.dia).map(o => ({ o, dias: o.dl - R.dia })).filter(x => (fE === "" || P.esp[x.o.i] === +fE) && (fS === "" || P.sub[x.o.i] === +fS) && (fT === "" || (fT === "ven" ? x.dias < 0 : fT === "cri" ? x.dias >= 0 && x.dias <= 2 : x.dias > 2)));
  rows.sort((a, b) => a.o.dl - b.o.dl || a.o.rec - b.o.rec); const tot = rows.length; rows = rows.slice(0, 12);
  const agg: Record<number, any> = {}; R.lastLog.forEach((v: any) => { const a = agg[v.k] || (agg[v.k] = { v: 0, s: 0, d: 0, ay: 0, f: 0 }); a.v++; a.s += v.ts; a.d += v.td; a.ay += v.ayu ? 1 : 0; a.f += v.fallo ? 1 : 0 });
  const crT = R.lastCr || cr;
  const showClock = animating ? label : "06:30";

  const guardar = async () => { try { const id = await s.guardarCorrida(); setSaved(`Corrida #${id} guardada en PostgreSQL.`) } catch { setSaved("No se pudo guardar.") } };

  return (
    <>
      <p className="max-w-[80ch] text-ink2">Una operación sintética de 40 cuadrillas atiende órdenes de trabajo (OT) con plazos ANS. El gemelo guarda una copia sincronizada del estado y, antes de intervenir, compara reglas de programación sobre los mismos futuros posibles. FIFO y aleatoria son la línea base.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {CYC.map(([k, t, d]) => <div key={k} className={`rounded-lg border p-2.5 text-xs text-ink2 ${s.cyc === k ? "border-accent bg-accent-soft" : "border-rule bg-panel"}`}><b className="block text-ink">{t}</b>{d}</div>)}
      </div>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <Panel id="opT" title="A. Operación (realidad sintética)" tag={`semilla ${R.seed}`}>
            <Controls>
              <Select label="Regla de programación" value={R.rule} onChange={v => s.setRule(v)}>{RULES.map(r => <option key={r} value={r}>{RN[r]}</option>)}</Select>
              <Slider label="Jornada (min)" value={p.jor} min={540} max={900} step={10} onChange={v => s.set("jor", v)} out={p.jor + (p.jor > 540 ? " (con extra)" : "")} />
              <Slider label="Disponibilidad diaria" value={p.disp} min={80} max={100} step={1} onChange={v => s.set("disp", v)} out={p.disp + " %"} />
              <Slider label="Llegadas" value={p.lleg} min={70} max={130} step={5} onChange={v => s.set("lleg", v)} out={"×" + fmt(p.lleg / 100, 2)} />
              <Slider label="Cuadrillas adicionales" value={p.xcr} min={0} max={40} step={5} onChange={v => s.set("xcr", v)} out={String(p.xcr)} />
            </Controls>
            <Controls>
              <span className="text-xs text-muted">Jornada:</span>
              <button className="btn" type="button" onClick={() => s.set("jor", 540)}>540 · nominal</button>
              <button className="btn" type="button" onClick={() => s.set("jor", 850)}>850 · efectiva observada</button>
              <span className="ml-2 text-xs text-muted">Regla optimizada:</span>
              <Slider label="Días críticos θ" value={p.th} min={0} max={5} step={1} onChange={v => s.set("th", v)} out={String(p.th)} w="w-24" />
              <Slider label="Peso traslado" value={p.wd} min={0} max={2} step={0.5} onChange={v => s.set("wd", v)} out={fmt(p.wd, 1)} w="w-24" />
              <Check label="apoyo entre subzonas" checked={p.ayuda} onChange={v => s.set("ayuda", v)} />
            </Controls>
            <Controls>
              <button className="btn btn-primary" id="bDia" disabled={s.busy} onClick={() => s.correrDias(1)}>▶ Avanzar un día</button>
              <button className="btn" id="bSemana" disabled={s.busy} onClick={() => s.correrDias(5)}>Avanzar 5 días</button>
              <button className="btn" disabled={s.busy} onClick={() => s.reiniciar()}>Reiniciar</button>
              <button className="btn" disabled={s.busy} onClick={() => s.otraRealidad()}>Nueva realidad</button>
              <Check label="sincronizar al cerrar cada día" checked={p.auto} onChange={v => s.set("auto", v)} />
            </Controls>
            <Controls>
              <span className="text-xs text-muted">OT cargadas por CSV:</span>
              <button className="btn" type="button" disabled={s.busy || !s.pendCarg} onClick={() => s.inyectarCargadas()}>Inyectar {s.pendCarg ? fmt(s.pendCarg) + " " : ""}pendiente{s.pendCarg === 1 ? "" : "s"} al backlog</button>
              <Check label="inyectar automáticamente las nuevas" checked={s.autoCarg} onChange={v => { s.autoCarg = v; s.emit() }} />
              <span className="text-xs text-muted">{fmt(s.totalCarg)} cargadas · <Link href="/cargar" className="underline hover:text-ink">cargar un CSV</Link></span>
            </Controls>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Tile l="OT abiertas" v={fmt(st.ab)} /><Tile l="Abiertas vencidas" v={fmt(st.ven)} alert /><Tile l="Terminadas hoy" v={R.lastM ? fmt(R.lastM.term) : "0"} /><Tile l="Terminadas tarde (acum.)" v={fmt(R.tarde)} />
              <Tile l="Terminadas (acum.)" v={fmt(R.term)} /><Tile l="Min. de traslado hoy" v={R.lastM ? fmt(R.lastM.desp) : "0"} /><Tile l="Apoyos entre subzonas hoy" v={R.lastM ? fmt(R.lastM.ayuda) : "0"} /><Tile l="Costo acumulado" v={"$" + fmt(R.costo / 1e6, 1) + " M"} />
            </div>
            <div className="flex items-center justify-between"><H3>Jornada del día {animating || R.lastRes ? "· día " + (R.lastRes?.dia ?? "") : ""}</H3><span className="font-mono text-xs text-muted">{showClock}</span></div>
            <Legend items={[["traslado", "var(--travel)"], ["servicio en su subzona", "var(--accent-2)"], ["apoyo a otra subzona", "var(--help)"], ["visita fallida", "var(--bad)"], ["cuadrilla ausente", "var(--grid)"]]} />
            <div className="overflow-x-auto"><div className="min-w-[640px]">
              <Gantt res={R.lastRes} cr={cr} cap={p.jor} clock={R.lastRes ? clock : 1e9} tc={tc} ESPS={ESPS} SUBC={SUBC} munNombre={i => D.mun[P.mun[i]]} />
            </div></div>
            <H3>Evolución de la deuda ANS</H3>
            <HistLine hist={R.hist} />
            <Note>Deuda ANS = OT terminadas fuera de plazo (acumuladas) + OT abiertas ya vencidas. Cada OT cuenta una vez.</Note>
            <Controls>
              <button className="btn" onClick={guardar}>Guardar corrida en la base de datos</button><span className="text-xs text-muted" role="status">{saved}</span>
            </Controls>
          </Panel>

          <Panel id="detT" title="Detalle de la operación" tag={`día ${R.dia}`}>
            <details open className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"><summary className="cursor-pointer text-sm font-semibold text-ink">OT abiertas, ordenadas por vencimiento</summary>
              <Controls>
                <Select label="Especialidad" value={fE} onChange={setFE}><option value="">Todas</option>{ESPS.map((e, i) => <option key={e} value={i}>{e}</option>)}</Select>
                <Select label="Subzona" value={fS} onChange={setFS}><option value="">Todas</option>{SUBC.map((e, i) => <option key={e} value={i}>{e}</option>)}</Select>
                <Select label="Estado" value={fT} onChange={setFT}><option value="">Todas</option><option value="ven">Vencidas</option><option value="cri">Por vencer (≤ 2 días)</option><option value="pla">En plazo</option></Select>
                <span className="text-xs text-muted">{tot ? `Mostrando ${rows.length} de ${fmt(tot)}` : "Sin OT para este filtro"}</span>
              </Controls>
              {rows.length > 0 && <Wrap><table className="tbl"><thead><tr><th>OT</th><th className="t">Municipio</th><th className="t">Especialidad</th><th className="t">Subzona</th><th>Prioridad</th><th>Llegó</th><th>Vence</th><th>Días</th><th>Intentos</th><th className="t">Estado</th></tr></thead>
                <tbody>{rows.map(({ o, dias }) => { const pl = dias < 0 ? ["bad", "Vencida"] : dias <= 2 ? ["warn", "Por vencer"] : ["good", "En plazo"]; return (
                  <tr key={o.id}><td>#{o.id}</td><td className="t">{tc(D.mun[P.mun[o.i]])}</td><td className="t">{ESPS[P.esp[o.i]]}</td><td className="t">{SUBC[P.sub[o.i]]}</td><td>{fmt(P.pr[o.i])}</td><td>d{o.rel}</td><td>d{o.dl}</td><td>{dias}</td><td>{o.att}</td><td className="t"><span className={`pill ${pl[0]}`}>{pl[1]}</span></td></tr>) })}</tbody></table></Wrap>}
            </details>
            <details className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"><summary className="cursor-pointer text-sm font-semibold text-ink">Trabajo del día por cuadrilla</summary>
              <Wrap><table className="tbl">
                {!R.lastLog.length && !R.lastDisp.length ? <tbody><tr><td className="t text-muted">Avance un día para ver el trabajo por cuadrilla.</td></tr></tbody> : <>
                  <thead><tr><th>Cuadrilla</th><th className="t">Especialidad</th><th className="t">Subzona</th><th className="t">Hoy</th><th>Visitas</th><th>Servicio min</th><th>Traslado min</th><th>Apoyos</th><th>Fallidas</th></tr></thead>
                  <tbody>{Array.from({ length: crT.n }, (_, k) => { const a = agg[k] || { v: 0, s: 0, d: 0, ay: 0, f: 0 }, dsp = R.lastDisp[k]; return (
                    <tr key={k}><td>{crT.id[k]}</td><td className="t">{ESPS[crT.esp[k]]}</td><td className="t">{SUBC[crT.sub[k]]}</td><td className="t"><span className={`pill ${dsp ? "good" : "mute"}`}>{dsp ? "disponible" : "ausente"}</span></td><td>{a.v}</td><td>{fmt(a.s)}</td><td>{fmt(a.d)}</td><td>{a.ay}</td><td>{a.f}</td></tr>) })}</tbody></>}
              </table></Wrap>
            </details>
          </Panel>

          <RutasTurnos />
        </div>

        <div className="grid min-w-0 gap-4">
          <Panel id="gmT" title="B. Lo que sabe el gemelo">
            <Note>La copia guarda cada OT abierta con su municipio, especialidad, tiempo planeado, vencimiento e intentos, y las cuadrillas. No conoce los tiempos reales que vendrán: los vuelve a sortear en cada futuro.</Note>
            <div className="grid grid-cols-2 gap-2">
              <Tile l="Sincronizado en el día" v={G.dia ?? "—"} /><Tile l="Antigüedad de la copia" v={ant === null ? "—" : ant + (ant === 1 ? " día" : " días")} />
              <Tile l="OT abiertas en la copia" v={G.copia ? fmt(G.copia.length) : "—"} /><Tile l="Vencidas en la copia" v={G.copia ? fmt(G.copia.filter(o => o.dl < G.dia! && o.rel < G.dia!).length) : "—"} />
            </div>
            <div><button className="btn btn-primary" disabled={s.busy} onClick={() => s.sincronizar()}>⟳ Sincronizar gemelo</button></div>
            <H3>Carga por subzona</H3>
            <CargaChart rows={rowsC} />
            <Note>{`OT abiertas por cuadrilla, según ${G.copia ? "la copia del gemelo (día " + G.dia + ")" : "la operación actual"}. Una subzona muy por encima de las demás es candidata a apoyo o refuerzo.`}</Note>
          </Panel>

          <Panel id="exT" title="C. Experimentar antes de intervenir">
            <Controls>
              <Select label="Horizonte" value={p.hor} onChange={v => s.set("hor", +v)}>{[2, 3, 5].map(n => <option key={n} value={n}>{n} días</option>)}</Select>
              <Select label="Futuros por alternativa" value={p.reps} onChange={v => s.set("reps", +v)}>{[10, 20, 40].map(n => <option key={n}>{n}</option>)}</Select>
            </Controls>
            <Controls>
              <button className="btn btn-primary" id="bExp" disabled={!ok} onClick={() => { setApl(""); s.experimentar("reglas") }}>Comparar 7 reglas</button>
              <button className="btn" id="bExpR" disabled={!ok} onClick={() => { setApl(""); s.experimentar("cuadrillas") }}>Comparar cuadrillas adicionales</button>
            </Controls>
            <Prog p={s.prog} />
            <Wrap><table className="tbl">
              {!G.res ? <tbody><tr><td className="t text-muted">{G.copia ? "Elija qué comparar." : "Sincronice el gemelo y compare."}</td></tr></tbody> : <>
                <thead><tr><th className="t">Alternativa</th><th>Deuda ANS</th><th></th><th>Gana en</th><th>Terminadas</th><th>Costo/OT</th></tr></thead>
                <tbody>{[...G.res.alts].sort((x: any, y: any) => x.dm - y.dm).map((x: any) => { const mx = Math.max(...G.res.alts.map((q: any) => q.dm)); return (
                  <tr key={x.key} className={x === best ? "best" : ""}><td className="t">{x.label}</td><td>{fmt(x.dm, 1)}</td><td><div className="h-2 w-20 rounded bg-band"><i className="block h-full rounded bg-accent-2" style={{ width: 100 * x.dm / mx + "%" }} /></div></td><td>{fmt(x.gana * 100, 0)} %</td><td>{fmt(x.term, 0)}</td><td>{fmt(x.costo / Math.max(x.term, 1) / 1000, 0)}k</td></tr>) })}</tbody></>}
            </table></Wrap>
            <Controls>
              <Select label="Alternativa a aplicar" value={apl || best?.key || ""} onChange={setApl}>{G.res ? G.res.alts.map((a: any) => <option key={a.key} value={a.key}>{a.label}</option>) : <option value="">—</option>}</Select>
              <button className="btn" disabled={!(G.res && ant === 0) || s.busy} onClick={() => s.aplicar(apl || best.key)}>Aplicar a la operación</button>
            </Controls>
            <Note>{ant !== null && ant > 0 && G.res ? "La copia quedó desactualizada: sincronice y vuelva a comparar antes de aplicar." : "Solo se aplica una decisión tomada sobre una copia vigente (antigüedad 0)."}</Note>
          </Panel>

          <Panel title="Bitácora de la sesión">
            <div className="max-h-56 overflow-y-auto rounded-lg bg-band p-2 font-mono text-xs text-ink2" aria-live="polite">{s.log.map((t, i) => <div key={i} className="border-b border-grid py-1 last:border-0">{t}</div>)}</div>
          </Panel>
        </div>
      </div>
    </>
  );
}
