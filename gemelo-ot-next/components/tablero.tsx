"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSim } from "@/lib/store";
import { RULES, RN, RS, fmt, pct, pp, money, mean, sum, tc } from "@/lib/fmt";
import { Panel, Note, Controls, Wrap, Slider, Kpi, Callout } from "./ui";
import { RecChart } from "./charts";

const pUnder = (S: any, r: string, thr: number) => sum(S.reglas[r].hist.slice(0, Math.round(thr / 0.005))) / S.n_semanas;

export function Tablero({ S }: { S: any }) {
  const s = useSim(), router = useRouter(), R = s.R, G = s.G, P = s.E.P, m = s.metas, [src, setSrc] = useState<"est" | "viv">("est"), [msg, setMsg] = useState("");
  const mt = { meta: m.meta / 100, tope: m.tope * 1000, wc: m.wc, wk: m.wk, wt: m.wt };
  const SUBC: string[] = s.D.subz.map(tc);
  const st = s.E.estado(R.ots, R.dia), debt = R.tarde + st.ven, inc = debt / Math.max(R.term + st.ven, 1), have = R.dia > 0, cr = R.lastCr || s.crews();
  const util = R.lastM ? (R.lastM.serv + R.lastM.desp) / (cr.n * (R.lastRes ? R.lastRes.cap : 540)) : null, cpo = R.term ? R.costo / R.term : null, disp = R.lastDisp.length ? R.lastDisp.filter(Boolean).length : null;
  const h3 = R.hist.slice(-4), crece = h3.length >= 4 && h3.every((x, i) => i === 0 || x.ab > h3[i - 1].ab), ant = s.antig;
  const lv = (ok: boolean, w: boolean) => (ok ? "good" : w ? "warn" : "bad");
  const K = [
    { l: "Incumplimiento acumulado", v: have ? pct(inc) : "—", s: have ? `meta ${pct(mt.meta, 0)}` : "avance un día", c: have ? lv(inc <= mt.meta, inc <= mt.meta * 1.5) : "none" },
    { l: "Deuda ANS", v: have ? fmt(debt) : "—", s: have ? `${fmt(R.tarde)} tarde + ${fmt(st.ven)} vencidas` : "", c: "none" },
    { l: "OT abiertas", v: have ? fmt(st.ab) : "—", s: have ? (crece ? "creciendo 3 días seguidos" : "estable o bajando") : "", c: have ? (crece ? "bad" : "good") : "none" },
    { l: "Utilización de la jornada", v: util != null ? pct(util, 0) : "—", s: util != null ? `${fmt(cr.n)} cuadrillas, ${R.lastRes ? R.lastRes.cap : 540} min` : "", c: util != null ? lv(util < .85, util < .95) : "none" },
    { l: "Costo por OT", v: cpo != null ? money(cpo) : "—", s: cpo != null ? `tope ${money(mt.tope)}` : "", c: cpo != null ? lv(cpo <= mt.tope, cpo <= mt.tope * 1.08) : "none" },
    { l: "Cuadrillas disponibles hoy", v: disp != null ? `${disp} / ${cr.n}` : "—", s: disp != null ? pct(disp / cr.n, 0) + " de la dotación" : "", c: disp != null ? lv(disp / cr.n >= .94, disp / cr.n >= .88) : "none" },
    { l: "Copia del gemelo", v: ant == null ? "sin copia" : ant === 0 ? "vigente" : ant + (ant === 1 ? " día" : " días"), s: ant == null ? "sincronice para experimentar" : "antigüedad", c: ant == null ? "warn" : ant === 0 ? "good" : ant <= 1 ? "warn" : "bad" },
  ];
  const AL: [string, string, string][] = [];
  if (!have) AL.push(["info", "Sin datos de operación", "Vaya al Simulador y avance al menos un día. Mientras tanto, la recomendación de abajo usa la evidencia de 1.000 semanas simuladas."]);
  else {
    if (inc > mt.meta) AL.push([inc > mt.meta * 1.5 ? "bad" : "warn", "Incumplimiento sobre la meta", `La operación va en ${pct(inc)} contra una meta de ${pct(mt.meta, 0)}. ${R.rule !== "OPTIMIZADA" ? "La regla propuesta suele bajarlo; pruebe sincronizar y comparar." : "Con la regla propuesta ya activa, el siguiente paso son más cuadrillas o jornada."}`]);
    if (crece) AL.push(["bad", "La cola crece", "Las OT abiertas suben cuatro días seguidos: la capacidad no alcanza para las llegadas. Revise jornada (850 min es la efectiva observada) o cuadrillas adicionales."]);
    if (ant == null) AL.push(["warn", "No hay copia del gemelo", "Pulse «Sincronizar gemelo» en el Simulador antes de comparar alternativas."]);
    else if (ant > 0) AL.push(["warn", "Copia desactualizada", `La copia tiene ${ant} día${ant > 1 ? "s" : ""}. Sincronice antes de decidir; el experimento solo vale sobre un estado vigente.`]);
    if (cpo != null && cpo > mt.tope) AL.push(["warn", "Costo por OT sobre el tope", `${money(cpo)} contra ${money(mt.tope)}. Las horas extra de la jornada efectiva encarecen cada OT.`]);
    const rw = SUBC.map((nm, i) => { let c = 0; for (let k = 0; k < cr.n; k++) if (cr.sub[k] === i) c++; const o = R.ots.filter(x => !x.done && x.rel < R.dia && P.sub[x.i] === i).length; return { nm, r: c ? o / c : 0 } }), md = mean(rw.map(x => x.r)), w = rw.reduce((a, b) => (a.r >= b.r ? a : b));
    if (md > 0 && w.r > md * 1.6) AL.push(["info", `Carga desbalanceada en ${w.nm}`, `${fmt(w.r, 1)} OT por cuadrilla frente a ${fmt(md, 1)} de promedio. El apoyo entre subzonas de la regla propuesta o un rebalanceo de cuadrillas la alivia.`]);
    if (!AL.length) AL.push(["good", "Operación dentro de las metas", "Incumplimiento, costo y cola están dentro de los límites definidos."]);
  }

  /* ranking */
  let rows: any[] | null;
  if (src === "est") rows = RULES.map(r => { const q = S.reglas[r]; return { key: r, label: RN[r], rule: r, pm: pUnder(S, r, mt.meta), inc: q.incumpl.media, cpo: q.costo_por_ot, desp: q.min_desplaz, extra: "" } });
  else rows = G.reglas ? G.reglas.alts.map((a: any) => ({ key: a.key, label: a.label, rule: a.rule, pm: a.inc.filter((v: number) => v <= mt.meta).length / a.inc.length, inc: a.im, cpo: a.costo / Math.max(a.term, 1), desp: a.desp, extra: `${fmt(a.gana * 100, 0)} %` })) : null;
  let best: any = null, feas = 0, fifo: any = null;
  if (rows) {
    const nz = (v: number, arr: number[]) => { const lo = Math.min(...arr), hi = Math.max(...arr); return hi > lo ? (v - lo) / (hi - lo) : 0 }, ws = mt.wc + mt.wk + mt.wt || 1, I = rows.map(r => r.inc), C = rows.map(r => r.cpo), T = rows.map(r => r.desp);
    rows.forEach(r => { r.score = (mt.wc * nz(r.inc, I) + mt.wk * nz(r.cpo, C) + mt.wt * nz(r.desp, T)) / ws; r.okI = src === "viv" ? true : r.inc <= mt.meta; r.okC = r.cpo <= mt.tope; r.ok = r.okI && r.okC; r.viol = Math.max(0, (r.inc - mt.meta) / mt.meta) + Math.max(0, (r.cpo - mt.tope) / mt.tope) });
    const f = rows.filter(r => r.ok); feas = f.length; best = f.length ? f.reduce((a, b) => (a.score <= b.score ? a : b)) : rows.reduce((a, b) => (a.viol <= b.viol ? a : b)); fifo = rows.find(r => r.rule === "FIFO");
  }
  const live = src === "viv", dI = best && fifo ? best.inc - fifo.inc : 0, nom = best ? RS[best.rule] || best.label : "";

  /* recursos */
  const REC = S.recursos as any[], out = ["FIFO", "OPTIMIZADA"].map(r => [r, REC.filter(q => q.regla === r && q.incumpl <= mt.meta).sort((a, b) => a.costo_semana_M - b.costo_semana_M)[0]] as [string, any]);
  const dif = out[0][1] && out[1][1] ? out[0][1].costo_semana_M - out[1][1].costo_semana_M : null;

  /* informe */
  const L = [`INFORME DE DECISIÓN · Gemelo de OT · día ${R.dia}`, ``, `Metas: incumplimiento ≤ ${pct(mt.meta, 0)}; costo por OT ≤ ${money(mt.tope)}; pesos cumplimiento/costo/traslado ${mt.wc}/${mt.wk}/${mt.wt} %.`,
    `Evidencia: ${src === "est" ? "1.000 semanas simuladas (semillas 200000–200999)" : G.reglas ? `experimento en vivo del día ${G.reglas.dia0} (${G.reglas.REPS} futuros × ${G.reglas.H} días)` : "sin experimento en vivo"}.`, ``];
  if (best) L.push(`Recomendación: ${RN[best.rule] || best.label}${feas ? "" : " (no cumple todas las metas; es la más cercana)"}.`, `  Incumplimiento medio ${pct(best.inc)}; P(cumplir meta) ${fmt(best.pm * 100, 0)} %; costo/OT ${money(best.cpo)}.`, `  Frente a FIFO: ${pp(dI, 1)} de incumplimiento.`, ``);
  L.push(`Operación actual: regla ${RN[R.rule]}, ${s.crews().n} cuadrillas, ${R.dia} días simulados.`, `  OT abiertas ${fmt(st.ab)}, vencidas ${fmt(st.ven)}, terminadas tarde ${fmt(R.tarde)}, deuda ANS ${fmt(debt)}.`, `  Copia del gemelo: ${G.dia === null ? "sin sincronizar" : R.dia === G.dia ? "vigente" : "desactualizada " + (R.dia - G.dia) + " día(s)"}.`);
  if (s.VAL.length) L.push(`Validación del gemelo: ${s.VAL.length} decisión(es), error absoluto medio ${fmt(mean(s.VAL.map(v => Math.abs(v.err))), 1)} OT, cobertura P10–P90 ${fmt(100 * s.VAL.filter(v => v.dentro).length / s.VAL.length, 0)} %.`);
  L.push(``, `Supuestos: realidad sintética calibrada con el caso 2025; sin rutas viales, turnos ni materiales. Resultados son promedios de réplicas, no garantías.`);
  const informe = L.join("\n");

  const copiar = async () => { try { await navigator.clipboard.writeText(informe); setMsg("Informe copiado.") } catch { setMsg("Seleccione el texto y use Ctrl+C.") } };
  const guardar = async () => {
    const r = await fetch("/api/decisiones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: best ? `Recomendación: ${nom}` : "Informe de decisión", regla: best?.rule, fuente: src === "est" ? "1.000 semanas" : "experimento en vivo", meta: mt.meta, tope: mt.tope, pesos: { wc: mt.wc, wk: mt.wk, wt: mt.wt }, informe }) });
    setMsg(r.ok ? "Decisión guardada en PostgreSQL (ver Historial)." : "No se pudo guardar.");
  };
  const aplicar = () => { s.aplicarRegla(best.rule, src === "est" ? "evidencia de 1.000 semanas" : "experimento en vivo"); router.push("/") };

  return (
    <>
      <div className="grid gap-1"><h2 className="font-head text-xl font-bold text-ink">Tablero de decisión</h2><p className="max-w-[80ch] text-ink2">Resume el estado de la operación, ordena las reglas según sus metas y sugiere qué hacer. Las metas se ajustan abajo; la recomendación se recalcula al instante.</p></div>

      <Panel id="t1" title="1. Estado de la operación" tag={`día ${R.dia} · ${RN[R.rule]}`}>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">{K.map(k => <Kpi key={k.l} {...k} />)}</div>
        <div className="grid gap-2">{AL.map(([c, t, d]) => <Callout key={t} kind={c} title={t}><p>{d}</p></Callout>)}</div>
      </Panel>

      <Panel id="t2" title="2. Metas y restricciones">
        <Controls>
          <Slider label="Meta de incumplimiento ANS" value={m.meta} min={2} max={25} step={1} onChange={v => s.setMeta("meta", v)} out={m.meta + " %"} />
          <Slider label="Tope de costo por OT" value={m.tope} min={210} max={270} step={5} onChange={v => s.setMeta("tope", v)} out={m.tope + " mil"} />
          <Slider label="Peso del cumplimiento" value={m.wc} min={0} max={100} step={10} onChange={v => s.setMeta("wc", v)} out={m.wc + " %"} />
          <Slider label="Peso del costo" value={m.wk} min={0} max={100} step={10} onChange={v => s.setMeta("wk", v)} out={m.wk + " %"} />
          <Slider label="Peso del traslado" value={m.wt} min={0} max={100} step={10} onChange={v => s.setMeta("wt", v)} out={m.wt + " %"} />
        </Controls>
        <Controls><span className="text-xs text-muted">Fuente de la evidencia:</span>
          <div role="group" aria-label="Fuente" className="inline-flex overflow-hidden rounded-lg border border-rule">
            {([["est", "1.000 semanas simuladas"], ["viv", "Experimento en vivo del gemelo"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={src === k} onClick={() => setSrc(k)} className={`px-3 py-1.5 text-sm font-semibold ${src === k ? "bg-accent text-on-accent" : "bg-panel text-ink2 hover:bg-band"}`}>{t}</button>)}</div></Controls>
      </Panel>

      <Panel id="t3" title="3. Recomendación">
        {!rows ? <Callout kind="warn" title="Sin experimento en vivo"><p>Sincronice el gemelo y pulse «Comparar 7 reglas» en el Simulador. Mientras tanto puede usar la evidencia de 1.000 semanas.</p></Callout> : <>
          <Callout kind={feas ? "good" : "warn"} title={feas ? `Recomendación: aplicar «${nom}»` : `Ninguna regla cumple las dos metas; la más cercana es «${nom}»`}>
            <p>Incumplimiento medio {pct(best.inc)}{live ? " en la ventana" : ` (meta ${pct(mt.meta, 0)}), probabilidad de cumplir la meta ${fmt(best.pm * 100, 0)} %`}, costo por OT {money(best.cpo)}{best.rule !== "FIFO" ? `. Frente a FIFO: ${pp(dI, 1)} de incumplimiento y ${best.cpo - fifo.cpo >= 0 ? "+" : "−"}$${fmt(Math.abs(best.cpo - fifo.cpo) / 1000, 1)} mil por OT.` : ". Es la línea base."}{feas ? "" : " Para alcanzar la meta hacen falta más cuadrillas o jornada: vea la sección 4."}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3"><button className="btn btn-primary" onClick={aplicar}>Aplicar «{nom}» en el Simulador</button><span className="text-xs text-muted">Cambia la regla de la operación actual.</span></div></Callout>
          <Wrap><table className="tbl"><thead><tr><th className="t">Regla</th><th>P(cumplir meta)</th><th>Incumpl. medio</th><th>Costo/OT</th><th>Traslado {live ? "min/vent." : "min/sem"}</th>{live && <th>Gana en</th>}<th>Puntaje</th><th className="t">Estado</th></tr></thead>
            <tbody>{rows.slice().sort((a, b) => (Number(b.ok) - Number(a.ok)) || a.score - b.score).map(r => <tr key={r.key} className={r === best ? "best" : ""}><td className="t">{r.label}{r === best && <span className="pill info ml-1">recomendada</span>}</td><td>{live ? "—" : fmt(r.pm * 100, 0) + " %"}</td><td>{pct(r.inc)}</td><td>{money(r.cpo)}</td><td>{fmt(r.desp, 0)}</td>{live && <td>{r.extra}</td>}<td>{fmt(r.score, 2)}</td>
              <td className="t"><span className={`pill ${r.ok ? "good" : r.okI || r.okC ? "warn" : "bad"}`}>{r.ok ? "cumple" : !r.okI && !r.okC ? "no cumple ambas" : !r.okI ? "no cumple meta" : "excede costo"}</span></td></tr>)}</tbody></table></Wrap>
          <Note>{src === "est" ? "Basado en 1.000 semanas simuladas con 40 cuadrillas y jornada nominal. P(cumplir meta) es la fracción de semanas con incumplimiento igual o menor a la meta. Puntaje: 0 es lo mejor entre las reglas comparadas." : `Basado en el experimento sincronizado del día ${G.reglas.dia0}: ${G.reglas.REPS} futuros × ${G.reglas.H} días. El incumplimiento es el de la ventana y cuenta también las OT que ya venían vencidas, por eso supera al semanal: no se compara con la meta. Decida con el puntaje, «Gana en» y el costo.`}</Note></>}
      </Panel>

      <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
        <Panel id="t4" title="4. ¿Cuántas cuadrillas hacen falta?">
          <RecChart S={S} meta={mt.meta} />
          <ul className="grid list-disc gap-1 pl-5 text-sm text-ink2">{out.map(([r, ok]) => <li key={r}><b>{RS[r]}</b>: {ok ? `la opción más económica que cumple es «${ok.escenario}» (${pct(ok.incumpl)}, $${fmt(ok.costo_semana_M, 1)} M por semana, ${money(ok.costo_por_ot)} por OT).` : `ninguno de los escenarios probados alcanza la meta de ${pct(mt.meta, 0)}.`}</li>)}</ul>
          {dif != null && <Note>Con la regla optimizada la meta cuesta ${fmt(Math.abs(dif), 1)} M {dif >= 0 ? "menos" : "más"} por semana que con FIFO.</Note>}
          <Note>Rebalanceo = mover cuadrillas entre subzonas según la carga, sin contratar. «+10» y «+20» son cuadrillas nuevas asignadas por carga. Datos de 1.000 semanas por escenario y regla.</Note>
        </Panel>
        <Panel id="t5" title="5. Informe de decisión">
          <textarea readOnly value={informe} aria-label="Informe de decisión" className="h-72 w-full resize-y rounded-lg border border-rule bg-band p-3 font-mono text-xs text-ink" />
          <Controls><button className="btn btn-primary" onClick={copiar}>Copiar informe</button><button className="btn" onClick={guardar}>Guardar decisión en la base de datos</button><span className="text-xs text-muted" role="status">{msg}</span></Controls>
          <Note>El informe resume metas, regla recomendada, estado de la operación y supuestos. Se actualiza con las metas y con lo que pase en el simulador.</Note>
        </Panel>
      </div>
    </>
  );
}
