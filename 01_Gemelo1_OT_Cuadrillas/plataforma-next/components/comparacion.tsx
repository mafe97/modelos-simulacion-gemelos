"use client";
import { useMemo, useState } from "react";
import { useSim } from "@/lib/store";
import { RULES, RN, RS, fmt, pct, pp, money, mean, sd, qtl, sum } from "@/lib/fmt";
import { Panel, Note, H3, Controls, Wrap, Select, Prog, Callout, Legend } from "./ui";
import { BoxChart, DifChart, DispChart, EscChart, HistOverlay, OpChart, RecChart, ValChart } from "./charts";

const pOver = (S: any, r: string, thr: number) => sum(S.reglas[r].hist.slice(Math.round(thr / 0.005))) / S.n_semanas;

export function Comparacion({ S }: { S: any }) {
  const s = useSim(), ORD = useMemo(() => RULES.slice().sort((a, b) => S.reglas[a].incumpl.media - S.reglas[b].incumpl.media), [S]);
  const [hA, setHA] = useState("FIFO"), [hB, setHB] = useState("OPTIMIZADA"), [lA, setLA] = useState("FIFO"), [lB, setLB] = useState("OPTIMIZADA"), [lN, setLN] = useState(40);
  const [lab, setLab] = useState<any>(null), [prog, setProg] = useState(0), [run, setRun] = useState(false);
  const sa = S.reglas[hA].incumpl, sb = S.reglas[hB].incumpl, VAL = s.VAL;

  function ejecutar() {
    const op = s.opts(), a: any[] = [], b: any[] = []; let rep = 0; setRun(true); setLab(null);
    const step = () => {
      const t0 = performance.now(); while (rep < lN && performance.now() - t0 < 40) { a.push(s.E.semana(lA, 500000 + rep, op)); b.push(s.E.semana(lB, 500000 + rep, op)); rep++ }
      setProg(rep / lN);
      if (rep < lN) setTimeout(step, 0); else { setTimeout(() => setProg(0), 600); setRun(false); setLab({ A: lA, B: lB, a, b }) }
    };
    step();
  }
  const L = useMemo(() => {
    if (!lab) return null;
    const ia = lab.a.map((x: any) => x.inc), ib = lab.b.map((x: any) => x.inc), n = ia.length, d = ib.map((v: number, i: number) => v - ia[i]), md = mean(d), sdv = sd(d), se = sdv / Math.sqrt(n);
    const st = (arr: number[]) => { const q = arr.slice().sort((x, y) => x - y); return { m: mean(arr), s: sd(arr), p5: qtl(q, .05), p50: qtl(q, .5), p95: qtl(q, .95) } };
    const bw = 0.01, nb = 40, ca = new Array(nb).fill(0), cb = new Array(nb).fill(0); ia.forEach((v: number) => ca[Math.min(nb - 1, Math.floor(v / bw))]++); ib.forEach((v: number) => cb[Math.min(nb - 1, Math.floor(v / bw))]++);
    return { n, md, lo: md - 1.96 * se, hi: md + 1.96 * se, dz: sdv > 0 ? md / sdv : 0, mejor: d.filter((v: number) => v < 0).length / n, sa: st(ia), sb: st(ib), ca, cb, cpoA: mean(lab.a.map((x: any) => x.cpo)), cpoB: mean(lab.b.map((x: any) => x.cpo)), tA: mean(lab.a.map((x: any) => x.term)), tB: mean(lab.b.map((x: any) => x.term)), bw };
  }, [lab]);
  const sig = L ? L.lo > 0 || L.hi < 0 : false, efecto = L ? (Math.abs(L.dz) >= 0.8 ? "grande" : Math.abs(L.dz) >= 0.5 ? "mediano" : Math.abs(L.dz) >= 0.2 ? "pequeño" : "despreciable") : "";
  const rOpts = RULES.map(r => <option key={r} value={r}>{RS[r]}</option>);
  const mae = VAL.length ? mean(VAL.map(v => Math.abs(v.err))) : 0, cob = VAL.length ? VAL.filter(v => v.dentro).length / VAL.length : 0;

  return (
    <>
      <div className="grid gap-1"><h2 className="font-head text-xl font-bold text-ink">Comparación analítica: reglas, gemelo y realidad</h2>
        <p className="max-w-[80ch] text-ink2">Tres niveles de evidencia: <b>1.000 semanas simuladas</b> con las mismas semillas para cada regla (estadística calculada en PostgreSQL), un <b>laboratorio en vivo</b> que repite el experimento aquí mismo, y el <b>gemelo frente a la realidad</b> sintética que usted opera en el simulador.</p></div>

      <Panel id="c1" title="1. Incumplimiento ANS por regla" tag={`${fmt(S.n_semanas)} semanas · semillas 200000–200999`}>
        <Legend items={[["línea base", "var(--base)"], ["otras reglas", "var(--blue)"], ["regla propuesta", "var(--accent-2)"]]} />
        <Note>Caja = P25–P75, raya = mediana, rombo = media, bigotes = P5–P95.</Note>
        <div className="grid min-w-0 gap-4 md:grid-cols-2"><BoxChart S={S} ord={ORD} /><div className="grid min-w-0 gap-2"><H3>Diferencia frente a FIFO (pareada, IC 95 %)</H3><DifChart S={S} /></div></div>
        <Wrap><table className="tbl"><thead><tr><th className="t">Regla</th><th>Incumpl. medio</th><th>Mediana</th><th>P95</th><th>P(&gt; 15 %)</th><th>Δ vs FIFO</th><th>IC 95 %</th><th>Mejor que FIFO</th><th>d<sub>z</sub></th><th>Costo/OT</th><th>Δ costo/OT</th></tr></thead>
          <tbody>{ORD.map(r => { const q = S.reglas[r], d = S.pares[r].incumpl, c = S.pares[r].costo, f = r === "FIFO"; return (
            <tr key={r} className={r === "OPTIMIZADA" ? "best" : ""}><td className="t">{RN[r]}</td><td>{pct(q.incumpl.media)}</td><td>{pct(q.incumpl.p50)}</td><td>{pct(q.incumpl.p95)}</td><td>{fmt(pOver(S, r, .15) * 100, 0)} %</td>
              <td>{f ? "—" : pp(d.dif, 2)}</td><td>{f ? "—" : pp(d.ic_lo, 2) + " a " + pp(d.ic_hi, 2)}</td><td>{f ? "—" : fmt(d.mejor * 100, 1) + " %"}</td><td>{f ? "—" : fmt(d.dz, 2)}</td><td>{money(q.costo_por_ot)}</td><td>{f ? "—" : (c.dif > 0 ? "+" : "−") + "$" + fmt(Math.abs(c.dif) / 1000, 1) + " mil"}</td></tr>) })}</tbody></table></Wrap>
        <Note>Cada semana usa la misma llegada y los mismos tiempos para todas las reglas, así que la diferencia se calcula semana a semana (muestras pareadas). IC 95 % = media ± 1,96·EE. «Mejor que FIFO» es el porcentaje de semanas con menos incumplimiento que FIFO. d<sub>z</sub> es el tamaño del efecto (media / desviación de las diferencias).</Note>
      </Panel>

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <Panel id="c2" title="2. Costo contra cumplimiento"><EscChart S={S} /><Note>Abajo y a la izquierda es mejor. Cumplir más no siempre cuesta más por OT: la regla propuesta completa más órdenes con un costo por OT casi igual al de FIFO.</Note></Panel>
        <Panel id="c3" title="3. Semana a semana: FIFO contra optimizada"><DispChart S={S} /><Note>Cada punto es una semana (220 de 1.000). Los puntos bajo la diagonal son semanas en que la regla optimizada incumplió menos.</Note></Panel>
      </div>

      <Panel id="c4" title="4. Distribución semanal: dos reglas frente a frente" tag={<span className="flex flex-wrap gap-3"><Select inline label="A" value={hA} onChange={setHA}>{rOpts}</Select><Select inline label="B" value={hB} onChange={setHB}>{rOpts}</Select></span>}>
        <HistOverlay cA={S.reglas[hA].hist} cB={S.reglas[hB].hist} bw={0.005} xmax={0.4} nA={S.n_semanas} nB={S.n_semanas} nameA={RS[hA]} nameB={RS[hB]} />
        <p className="text-sm text-ink2"><span className="pill info">A · {RS[hA]}</span> media {pct(sa.media)}, P5–P95 {pct(sa.p5)}–{pct(sa.p95)} &nbsp; <span className="pill acc">B · {RS[hB]}</span> media {pct(sb.media)}, P5–P95 {pct(sb.p5)}–{pct(sb.p95)}. La zona donde las dos curvas casi no se tocan indica que la diferencia es mayor que la variación entre semanas.</p>
      </Panel>

      <Panel id="c5" title="5. Gemelo en operación: 20 días, 6 realidades" tag="jornada efectiva 850 min">
        <div className="grid min-w-0 gap-4 md:grid-cols-2"><OpChart S={S} />
          <div className="grid min-w-0 content-start gap-2"><Wrap><table className="tbl"><thead><tr><th className="t">Modo</th><th>Terminadas</th><th>Tarde</th><th>Abiertas vencidas</th><th>Deuda ANS</th><th>Δ vs FIFO</th><th>Costo/OT</th></tr></thead>
            <tbody>{S.operacion.slice().sort((a: any, b: any) => a.deuda_ANS - b.deuda_ANS).map((r: any) => <tr key={r.modo} className={r.modo === "Gemelo diario" ? "best" : ""}><td className="t">{r.modo}</td><td>{fmt(r.completadas)}</td><td>{fmt(r.terminadas_tarde)}</td><td>{fmt(r.abiertas_vencidas_final)}</td><td>{fmt(r.deuda_ANS)}</td><td>{r.modo === "FIFO fija" ? "—" : (r["deuda_vs_FIFO_%"] > 0 ? "+" : "−") + fmt(Math.abs(r["deuda_vs_FIFO_%"]), 1) + " %"}</td><td>{money(r.costo_por_ot)}</td></tr>)}</tbody></table></Wrap>
            <Note>Gemelo diario: cada día sincroniza, compara las siete reglas y aplica la mejor. Las columnas «fija» mantienen una sola regla todo el periodo. Promedio de 6 realidades con semillas 42–47. Las curvas diarias salen de la tabla <code>operacion_gemelo</code> (480 filas).</Note></div></div>
      </Panel>

      <Panel id="c6" title="6. Laboratorio estadístico en vivo" tag="se calcula en su navegador">
        <Note>Repite el experimento de semanas aquí mismo: desde el inventario inicial, cinco días de llegadas y las mismas semillas para las dos reglas. Usa los controles actuales de jornada, disponibilidad, llegadas y cuadrillas del simulador, no la copia del gemelo.</Note>
        <Controls><Select label="Regla A" value={lA} onChange={setLA}>{rOpts}</Select><Select label="Regla B" value={lB} onChange={setLB}>{rOpts}</Select>
          <Select label="Semanas" value={lN} onChange={v => setLN(+v)}>{[20, 40, 80].map(n => <option key={n}>{n}</option>)}</Select><button className="btn btn-primary" disabled={run} onClick={ejecutar}>Ejecutar comparación</button></Controls>
        <Prog p={prog} />
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <div className="grid min-w-0 content-start gap-3">
            <Wrap><table className="tbl">{!L ? <tbody><tr><td className="t text-muted">Elija dos reglas y ejecute.</td></tr></tbody> : <><thead><tr><th className="t">Regla</th><th>Media</th><th>Desv.</th><th>P5</th><th>Mediana</th><th>P95</th><th>Costo/OT</th><th>Terminadas</th></tr></thead>
              <tbody>{[["A", lab.A, L.sa, "info", L.cpoA, L.tA], ["B", lab.B, L.sb, "acc", L.cpoB, L.tB]].map(([k, r, q, pc, cpo, t]: any) => <tr key={k}><td className="t"><span className={`pill ${pc}`}>{k}</span> {RS[r]}</td><td>{pct(q.m)}</td><td>{pct(q.s)}</td><td>{pct(q.p5)}</td><td>{pct(q.p50)}</td><td>{pct(q.p95)}</td><td>{money(cpo)}</td><td>{fmt(t, 0)}</td></tr>)}</tbody></>}</table></Wrap>
            {L && <Callout kind={sig ? (L.md < 0 ? "good" : "warn") : "info"} title="Diferencia pareada B − A">
              <p>{L.md < 0 ? <><b>{RS[lab.B]}</b> incumple menos que <b>{RS[lab.A]}</b></> : L.md > 0 ? <><b>{RS[lab.B]}</b> incumple más que <b>{RS[lab.A]}</b></> : "Las dos reglas dan lo mismo"} en {pp(Math.abs(L.md), 2).replace("+", "")} de media (IC 95 %: {pp(L.lo, 2)} a {pp(L.hi, 2)}). En {fmt(L.mejor * 100, 0)} % de las {L.n} semanas B fue mejor. Tamaño del efecto d<sub>z</sub> = {fmt(L.dz, 2).replace("-", "−")} ({efecto}). {sig ? "El intervalo no incluye el cero: la diferencia es estadísticamente distinguible." : "El intervalo incluye el cero: con estas semanas no se distingue una de otra."}</p></Callout>}
          </div>
          {L ? <HistOverlay cA={L.ca} cB={L.cb} bw={L.bw} xmax={0.4} nA={L.n} nB={L.n} nameA={RS[lab.A]} nameB={RS[lab.B]} W={560} H={240} /> : <p className="grid place-items-center rounded-lg bg-band p-6 text-sm text-muted">El histograma aparece al ejecutar.</p>}
        </div>
      </Panel>

      <Panel id="c7" title="7. Gemelo contra realidad" tag="validación de lo que usted opera">
        <Note>Al aplicar una decisión, el gemelo registra cuánta deuda ANS esperaba en el horizonte. Cuando la realidad llega a ese día se compara lo observado con lo predicho. Cada fila nueva sale de su propio uso del simulador.</Note>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <Wrap><table className="tbl">{!VAL.length ? <tbody><tr><td className="t whitespace-normal text-muted">Aún no hay decisiones evaluadas. En el Simulador: avance unos días, sincronice, compare, aplique una alternativa y avance el horizonte elegido.</td></tr></tbody> : <>
            <thead><tr><th>#</th><th>Día</th><th className="t">Decisión</th><th>Predicho</th><th>P10–P90</th><th>Observado</th><th>Error</th><th className="t">Banda</th></tr></thead>
            <tbody>{VAL.map(v => <tr key={v.n}><td>{v.n}</td><td>d{v.dia0}+{v.H}</td><td className="t">{v.label}</td><td>{fmt(v.pred, 1)}</td><td>{fmt(v.lo, 0)}–{fmt(v.hi, 0)}</td><td>{fmt(v.obs, 0)}</td><td>{v.err > 0 ? "+" : ""}{fmt(v.err, 1)}</td><td className="t"><span className={`pill ${v.dentro ? "good" : "bad"}`}>{v.dentro ? "dentro" : "fuera"}</span></td></tr>)}
              <tr><td colSpan={8} className="t whitespace-normal">Error absoluto medio {fmt(mae, 1)} · cobertura de la banda P10–P90: {fmt(cob * 100, 0)} % (se espera ≈ 80 % con muchas decisiones)</td></tr></tbody></>}</table></Wrap>
          {VAL.length ? <ValChart VAL={VAL} /> : <p className="grid place-items-center rounded-lg bg-band p-6 text-sm text-muted">Sin evaluaciones todavía</p>}
        </div>
        <H3>Validación con datos reales 2026 (calibración 2025)</H3>
        <Wrap><table className="tbl"><thead><tr><th className="t">Variable</th><th className="t">Calibrado 2025</th><th className="t">Observado 2026</th><th>KS</th></tr></thead>
          <tbody>{S.validacion_2026.map((r: any) => <tr key={r.Variable}><td className="t">{r.Variable}</td><td className="t">{String(r["Calibrado 2025"]).replace(/\./g, ",")}</td><td className="t">{String(r["Observado 2026"]).replace(/\./g, ",")}</td><td>{typeof r["KS (estandarizado)"] === "number" ? fmt(r["KS (estandarizado)"], 3) : "—"}</td></tr>)}</tbody></table></Wrap>
        <Note>KS estandarizado: distancia máxima entre distribuciones, menor es mejor; por debajo de 0,02 las distribuciones de servicio son prácticamente indistinguibles. El traslado queda en 0,09 porque el municipio fija solo la media.</Note>
      </Panel>

      <Panel id="c8" title="8. Cuadrillas y frecuencia de sincronización">
        <div className="grid min-w-0 gap-4 md:grid-cols-2"><RecChart S={S} />
          <div className="grid min-w-0 content-start gap-2"><Wrap><table className="tbl"><thead><tr><th className="t">Sincroniza cada</th><th>Deuda ANS</th><th>Terminadas</th><th>Abiertas al final</th></tr></thead>
            <tbody>{S.sincronizacion.map((r: any) => { const d = r["sincroniza cada (días)"]; return <tr key={d}><td className="t">{d} día{d > 1 ? "s" : ""}</td><td>{fmt(r.deuda_ANS, 0)}</td><td>{fmt(r.completadas, 0)}</td><td>{fmt(r.abiertas_final, 0)}</td></tr> })}</tbody></table></Wrap>
            <Note>Sincronizar cada día frente a cada 5 o 20 días cambia la deuda ANS apenas 1–2 %, porque la programación de cuadrillas no es un sistema caótico: pequeñas diferencias no se amplifican. Sincronizar diariamente igual cuesta poco y evita que la copia envejezca.</Note></div></div>
      </Panel>
    </>
  );
}
