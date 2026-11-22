"use client";
import { useEffect, useState, type ReactNode } from "react";
import { fmt, pct, pp, money, RN, RS, RULES } from "@/lib/fmt";
import { useTip, useTipRaw } from "./tip";

export const roleCol = (r: string) => (r === "OPTIMIZADA" ? "var(--accent-2)" : r === "FIFO" || r === "ALEATORIA" ? "var(--base)" : "var(--blue)");

export function niceTicks(lo: number, hi: number, n = 5) {
  const span = hi - lo, s0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(s0))), f = s0 / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, t: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) t.push(+v.toFixed(10)); return t;
}
interface FrameOpts { xticks?: number[]; yticks?: number[]; nx?: number; ny?: number; fx?: (v: number) => string; fy?: (v: number) => string; noGridX?: boolean; noGridY?: boolean; xl?: string; yl?: string }
type M = { l: number; r: number; t: number; b: number };
export function frame(W: number, H: number, m: M, xd: [number, number], yd: [number, number], o: FrameOpts = {}) {
  const x = (v: number) => m.l + (v - xd[0]) / (xd[1] - xd[0]) * (W - m.l - m.r), y = (v: number) => H - m.b - (v - yd[0]) / (yd[1] - yd[0]) * (H - m.t - m.b);
  const xt = o.xticks || niceTicks(xd[0], xd[1], o.nx || 6), yt = o.yticks || niceTicks(yd[0], yd[1], o.ny || 5);
  const grid = (
    <g>
      {!o.noGridY && yt.map(v => <g key={"y" + v}><line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--grid)" /><text x={m.l - 6} y={y(v) + 3} textAnchor="end">{(o.fy || fmt)(v)}</text></g>)}
      {!o.noGridX && xt.map(v => <g key={"x" + v}><line x1={x(v)} x2={x(v)} y1={m.t} y2={H - m.b} stroke="var(--grid)" /><text x={x(v)} y={H - m.b + 14} textAnchor="middle">{(o.fx || fmt)(v)}</text></g>)}
      <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--rule)" />
      {o.xl && <text x={(m.l + W - m.r) / 2} y={H - 3} textAnchor="middle">{o.xl}</text>}
      {o.yl && <text x={4} y={m.t - 6}>{o.yl}</text>}
    </g>
  );
  return { x, y, grid };
}
const Svg = ({ W, H, children, label }: { W: number; H: number; children: ReactNode; label: string }) => (
  <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>{children}</svg>
);
const Legend = ({ items, x, y = 2 }: { items: [string, string][]; x: number; y?: number }) => (
  <g>{items.map(([n, c], i) => <g key={n}><rect x={x + i * 150} y={y} width={10} height={10} rx={2} fill={c} /><text x={x + 14 + i * 150} y={y + 9}>{n}</text></g>)}</g>
);

/* ---------- simulador ---------- */
export function HistLine({ hist }: { hist: { dia: number; deuda: number; ab: number; rule: string }[] }) {
  const tip = useTip(), W = 760, H = 200, L = 44, Rm = 10, T = 12, B = 26;
  const mx = Math.max(50, ...hist.map(x => x.deuda), ...hist.map(x => x.ab)), n = Math.max(5, hist.length), xs = (i: number) => L + i / (n - 1 || 1) * (W - L - Rm), ys = (v: number) => H - B - v / mx * (H - B - T);
  const series: ["ab" | "deuda", string, string][] = [["ab", "var(--base)", "abiertas"], ["deuda", "var(--accent-2)", "deuda"]];
  return (
    <Svg W={W} H={H} label="Evolución de OT abiertas y deuda ANS por día">
      {[0, .5, 1].map(f => { const v = Math.round(mx * f); return <g key={f}><line x1={L} x2={W - Rm} y1={ys(v)} y2={ys(v)} stroke="var(--grid)" /><text x={L - 6} y={ys(v) + 3} textAnchor="end">{fmt(v)}</text></g> })}
      {Array.from({ length: n }, (_, i) => i).filter(i => i % Math.max(1, Math.ceil(n / 10)) === 0).map(i => <text key={i} x={xs(i)} y={H - 8} textAnchor="middle">d{i}</text>)}
      {!hist.length && <text x={W / 2} y={H / 2} textAnchor="middle">Avance un día para ver la evolución</text>}
      {hist.length > 0 && series.map(([k, c, nm]) => {
        const last = hist[hist.length - 1];
        return (
          <g key={k}>
            <path d={hist.map((x, i) => (i ? "L" : "M") + xs(i) + "," + ys(x[k])).join("")} fill="none" stroke={c} strokeWidth={2.5} />
            {hist.map((x, i) => <circle key={i} cx={xs(i)} cy={ys(x[k])} r={3.4} fill={c} {...tip(`<b>Día ${x.dia}</b> · ${nm}: ${fmt(x[k])}<br>${RN[x.rule]}`)} />)}
            <text x={xs(hist.length - 1) - 4} y={ys(last[k]) - 8} textAnchor="end" className={k === "deuda" ? "ink" : ""}>{nm + " " + fmt(last[k])}</text>
          </g>
        );
      })}
    </Svg>
  );
}
export function CargaChart({ rows }: { rows: { nm: string; open: number; c: number; r: number }[] }) {
  const tip = useTip(), W = 420, H = 190, L = 112, Rm = 52, T = 6, mx = Math.max(10, ...rows.map(r => r.r)) * 1.1, rh = (H - T - 8) / rows.length, x = (v: number) => L + v / mx * (W - L - Rm);
  return (
    <Svg W={W} H={H} label="OT abiertas por cuadrilla en cada subzona">
      {niceTicks(0, mx, 4).map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1={T} y2={H - 8} stroke="var(--grid)" /><text x={x(v)} y={H} textAnchor="middle">{fmt(v)}</text></g>)}
      {rows.map((r, i) => { const y = T + i * rh + 4; return (
        <g key={r.nm}>
          <rect x={x(0)} y={y} width={Math.max(0, x(r.r) - x(0))} height={rh - 10} rx={2} fill="var(--blue)" {...tip(`<b>${r.nm}</b><br>${fmt(r.open)} OT abiertas · ${r.c} cuadrillas<br>${fmt(r.r, 1)} OT por cuadrilla`)} />
          <text x={L - 6} y={y + (rh - 10) / 2 + 3} textAnchor="end" className="ink2">{r.nm}</text><text x={x(r.r) + 5} y={y + (rh - 10) / 2 + 3} className="ink">{fmt(r.r, 1)}</text>
        </g>) })}
    </Svg>
  );
}
const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
export function Gantt({ res, cr, cap, clock, tc, ESPS, SUBC, munNombre }: { res: any; cr: any; cap: number; clock: number; tc: (s: string) => string; ESPS: string[]; SUBC: string[]; munNombre: (i: number) => string }) {
  const tip = useTip(), rowH = 13, L = 118, W = 900, T = 18, CRW = res ? res.cr : cr, NC = CRW.n, C = res ? res.cap : cap;
  const order = Array.from({ length: NC }, (_, i) => i).sort((a, b) => CRW.esp[a] - CRW.esp[b] || CRW.sub[a] - CRW.sub[b]);
  const H = T + order.length * rowH + ESPS.length * 8 + 8, xs = (v: number) => L + v / C * (W - L - 8), ypos: Record<number, number> = {}; let y = T, pe = -1;
  const rows = order.map(k => { if (CRW.esp[k] !== pe) { if (pe >= 0) y += 8; pe = CRW.esp[k] } ypos[k] = y; const r = { k, y }; y += rowH; return r });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Jornada de las cuadrillas (diagrama de Gantt)">
      {Array.from({ length: Math.floor(C / 60) + 1 }, (_, i) => i * 60).map(h => <g key={h}><line x1={xs(h)} x2={xs(h)} y1={T - 4} y2={H} stroke="var(--grid)" /><text x={xs(h)} y={12} textAnchor="middle">{hhmm(6.5 + h / 60)}</text></g>)}
      {C > 540 && <line x1={xs(540)} x2={xs(540)} y1={T - 4} y2={H} stroke="var(--bad)" strokeDasharray="3 3" />}
      {rows.map(({ k, y }) => <g key={k}><text x={4} y={y + rowH - 3}>{`${CRW.id[k].slice(4)} ${ESPS[CRW.esp[k]].slice(0, 5)}·${SUBC[CRW.sub[k]].slice(0, 6)}`}</text>{res && !res.disp[k] && <rect x={xs(0)} y={y + 2} width={xs(C) - xs(0)} height={rowH - 4} fill="var(--grid)" />}</g>)}
      {!res && <text x={(L + W) / 2} y={H / 2 + 4} textAnchor="middle">Pulse «Avanzar un día» para ver la jornada</text>}
      {res && res.log.filter((v: any) => v.t <= clock).map((v: any, i: number) => {
        const yy = ypos[v.k] + 2, h = rowH - 4, t1 = Math.min(clock, v.t + v.td), t2 = Math.min(clock, v.t + v.td + v.ts);
        return (
          <g key={i}>
            <rect x={xs(v.t)} y={yy} width={Math.max(.5, xs(t1) - xs(v.t))} height={h} fill="var(--travel)" />
            {t2 > t1 && <rect x={xs(t1)} y={yy} width={Math.max(.5, xs(t2) - xs(t1))} height={h} rx={1.5} fill={v.fallo ? "var(--bad)" : v.ayu ? "var(--help)" : "var(--accent-2)"}
              {...tip(`<b>${CRW.id[v.k]} → ${tc(munNombre(v.ot.i))}</b><br>OT #${v.ot.id}<br>${fmt(v.td)} min traslado + ${fmt(v.ts)} min servicio${v.fallo ? "<br>visita fallida" : ""}${v.ayu ? "<br>apoyo a otra subzona" : ""}`)} />}
          </g>);
      })}
      {res && <line x1={xs(Math.min(clock, C))} x2={xs(Math.min(clock, C))} y1={T - 4} y2={H} stroke="var(--ink)" strokeWidth={1.5} />}
    </svg>
  );
}
/** Reloj de la animación del Gantt: avanza la jornada y avisa cuando termina. */
export function useAnimClock(res: any, onDone: () => void) {
  const [clock, setClock] = useState(1e9), [label, setLabel] = useState("");
  useEffect(() => {
    if (!res) { setClock(1e9); return }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, dur = reduce ? 0 : 3500, t0 = performance.now(); let id = 0;
    const f = (now: number) => { const p = dur ? Math.min(1, (now - t0) / dur) : 1, c = p * res.cap * 1.08; setClock(c); setLabel(hhmm(6.5 + Math.min(c, res.cap) / 60)); if (p < 1) id = requestAnimationFrame(f); else onDone() };
    id = requestAnimationFrame(f); return () => { cancelAnimationFrame(id); onDone() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res]);
  return { clock, label };
}

/* ---------- comparación ---------- */
export function BoxChart({ S, ord }: { S: any; ord: string[] }) {
  const tip = useTip(), W = 560, H = 300, m = { l: 112, r: 16, t: 14, b: 34 }, { x, grid } = frame(W, H, m, [0, 0.32], [0, 1], { noGridY: true, yticks: [], fx: v => fmt(v * 100, 0) + " %", xticks: [0, .05, .1, .15, .2, .25, .3], xl: "Incumplimiento semanal" }), rh = (H - m.t - m.b) / ord.length;
  return (
    <Svg W={W} H={H} label="Distribución del incumplimiento semanal por regla (cajas)">
      {grid}
      {ord.map((r, i) => { const s = S.reglas[r].incumpl, yc = m.t + i * rh + rh / 2, c = roleCol(r); return (
        <g key={r}>
          <line x1={x(s.p5)} x2={x(s.p95)} y1={yc} y2={yc} stroke={c} strokeWidth={2} /><line x1={x(s.p5)} x2={x(s.p5)} y1={yc - 5} y2={yc + 5} stroke={c} strokeWidth={2} /><line x1={x(s.p95)} x2={x(s.p95)} y1={yc - 5} y2={yc + 5} stroke={c} strokeWidth={2} />
          <rect x={x(s.p25)} y={yc - 9} width={x(s.p75) - x(s.p25)} height={18} rx={2} style={{ fill: c, fillOpacity: .28, stroke: c, strokeWidth: 1.5 }} />
          <line x1={x(s.p50)} x2={x(s.p50)} y1={yc - 9} y2={yc + 9} stroke={c} strokeWidth={2.5} />
          <path d={`M${x(s.media)},${yc - 5}l5,5l-5,5l-5,-5z`} fill="var(--ink)" />
          <text x={m.l - 8} y={yc + 3.5} textAnchor="end" className="ink2">{RS[r]}</text>
          <rect x={0} y={yc - rh / 2} width={W} height={rh} fill="transparent" {...tip(`<b>${RN[r]}</b><br>media ${pct(s.media)} · mediana ${pct(s.p50)}<br>P5–P95: ${pct(s.p5)} – ${pct(s.p95)}<br>P25–P75: ${pct(s.p25)} – ${pct(s.p75)}`)} />
        </g>) })}
    </Svg>
  );
}
export function DifChart({ S }: { S: any }) {
  const tip = useTip(), rows = RULES.filter(r => r !== "FIFO").map(r => ({ r, ...S.pares[r].incumpl })).sort((a: any, b: any) => a.dif - b.dif), W = 560, H = 270, m = { l: 112, r: 70, t: 14, b: 34 };
  const { x, grid } = frame(W, H, m, [-0.1, 0.1], [0, 1], { noGridY: true, yticks: [], fx: v => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v) * 100, 0), xticks: [-.1, -.05, 0, .05, .1], xl: "Puntos porcentuales frente a FIFO (negativo = mejor)" }), rh = (H - m.t - m.b) / rows.length;
  return (
    <Svg W={W} H={H} label="Diferencia pareada frente a FIFO con intervalo de confianza del 95 %">
      {grid}<line x1={x(0)} x2={x(0)} y1={m.t} y2={H - m.b} stroke="var(--ink2)" strokeDasharray="3 3" />
      {rows.map((d: any, i: number) => { const yc = m.t + i * rh + rh / 2, c = roleCol(d.r); return (
        <g key={d.r}>
          <line x1={x(d.ic_lo)} x2={x(d.ic_hi)} y1={yc} y2={yc} stroke={c} strokeWidth={3} />
          <circle cx={x(d.dif)} cy={yc} r={6} fill={c} stroke="var(--panel)" strokeWidth={2} {...tip(`<b>${RN[d.r]}</b><br>Δ medio ${pp(d.dif, 2)}<br>IC 95 %: ${pp(d.ic_lo, 2)} a ${pp(d.ic_hi, 2)}<br>mejor que FIFO en ${fmt(d.mejor * 100, 1)} % de las semanas<br>d<sub>z</sub> = ${fmt(d.dz, 2)}`)} />
          <text x={m.l - 8} y={yc + 3.5} textAnchor="end" className="ink2">{RS[d.r]}</text>
          <text x={x(d.dif) + (d.dif < 0 ? -10 : 10)} y={yc - 9} textAnchor={d.dif < 0 ? "end" : "start"} className="ink">{pp(d.dif)}</text>
        </g>) })}
    </Svg>
  );
}
export function EscChart({ S }: { S: any }) {
  const tip = useTip(), W = 560, H = 320, m = { l: 52, r: 24, t: 14, b: 40 }, pts = RULES.map(r => ({ r, cx: S.reglas[r].costo_por_ot / 1000, cy: S.reglas[r].incumpl.media }));
  const { x, y, grid } = frame(W, H, m, [208, 246], [0.08, 0.28], { fx: v => fmt(v, 0) + "k", fy: v => fmt(v * 100, 0) + " %", xl: "Costo por OT (miles de pesos)", yl: "Incumplimiento medio", xticks: [210, 220, 230, 240] }), left: Record<string, number> = { VENCIMIENTO: 1, DIFUSA: 1 };
  return (
    <Svg W={W} H={H} label="Costo por OT contra incumplimiento medio de cada regla">
      {grid}
      {pts.map(p => { const lf = left[p.r]; return <g key={p.r}><circle cx={x(p.cx)} cy={y(p.cy)} r={7} fill={roleCol(p.r)} stroke="var(--panel)" strokeWidth={2} {...tip(`<b>${RN[p.r]}</b><br>incumplimiento ${pct(p.cy)}<br>costo/OT ${money(p.cx * 1000)}`)} /><text x={x(p.cx) + (lf ? -11 : 11)} y={y(p.cy) + 3.5} textAnchor={lf ? "end" : "start"} className="ink">{RS[p.r]}</text></g> })}
    </Svg>
  );
}
export function DispChart({ S }: { S: any }) {
  const tip = useTip(), W = 560, H = 320, m = { l: 52, r: 16, t: 14, b: 40 }, tk = [0, .05, .1, .15, .2, .25, .3];
  const { x, y, grid } = frame(W, H, m, [0, 0.3], [0, 0.3], { fx: v => fmt(v * 100, 0) + " %", fy: v => fmt(v * 100, 0) + " %", xl: "FIFO", yl: "Optimizada", xticks: tk, yticks: tk }), bajo = S.dispersion.filter(([a, b]: number[]) => b < a).length;
  return (
    <Svg W={W} H={H} label="Incumplimiento de cada semana: FIFO contra Optimizada">
      {grid}<line x1={x(0)} y1={y(0)} x2={x(0.3)} y2={y(0.3)} stroke="var(--ink2)" strokeDasharray="4 4" /><text x={x(0.255)} y={y(0.272)} className="ink2" textAnchor="end">iguales</text>
      {S.dispersion.map(([a, b]: number[], i: number) => <circle key={i} cx={x(a)} cy={y(b)} r={3.3} style={{ fill: "var(--accent-2)", fillOpacity: .55 }} {...tip(`FIFO ${pct(a)} · optimizada ${pct(b)}`)} />)}
      <text x={x(0.01)} y={y(0.285)} className="ink">{`${bajo} de ${S.dispersion.length} semanas bajo la diagonal`}</text>
    </Svg>
  );
}
export function HistOverlay({ cA, cB, bw, xmax, nA, nB, nameA = "A", nameB = "B", W = 760, H = 240 }: { cA: number[]; cB: number[]; bw: number; xmax: number; nA: number; nB: number; nameA?: string; nameB?: string; W?: number; H?: number }) {
  const { show, hide } = useTipRaw(), m = { l: 46, r: 14, t: 14, b: 38 }, nb = Math.round(xmax / bw), A = cA.slice(0, nb).map(v => v / nA), B = cB.slice(0, nb).map(v => v / nB), ym = Math.max(...A, ...B, 0.01) * 1.12;
  const { x, y, grid } = frame(W, H, m, [0, xmax], [0, ym], { fx: v => fmt(v * 100, 0) + " %", fy: v => fmt(v * 100, 0) + " %", xl: "Incumplimiento semanal", yl: "Fracción de semanas", ny: 4 });
  const path = (arr: number[]) => { let d = `M${x(0)},${y(0)}`; arr.forEach((v, i) => { d += `L${x(i * bw)},${y(v)}L${x((i + 1) * bw)},${y(v)}` }); return d + `L${x(nb * bw)},${y(0)}Z` };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Histogramas superpuestos de ${nameA} y ${nameB}`}>
      {grid}
      {([[A, "var(--blue)"], [B, "var(--accent-2)"]] as [number[], string][]).map(([arr, c], k) => <path key={k} d={path(arr)} style={{ fill: c, fillOpacity: .32, stroke: c, strokeWidth: 1.5 }} />)}
      <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="transparent" onPointerLeave={hide}
        onPointerMove={e => { const bb = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect(), px = (e.clientX - bb.left) / bb.width * W, i = Math.max(0, Math.min(nb - 1, Math.floor(((px - m.l) / (W - m.l - m.r)) * nb)));
          show(e, `<b>${fmt(i * bw * 100, 1)}–${fmt((i + 1) * bw * 100, 1)} %</b><br>${nameA}: ${fmt(A[i] * 100, 1)} % de las semanas<br>${nameB}: ${fmt(B[i] * 100, 1)} %`) }} />
    </svg>
  );
}
export function OpChart({ S }: { S: any }) {
  const tip = useTip(), W = 560, H = 300, m = { l: 52, r: 96, t: 14, b: 38 }, ser: Record<string, number[]> = S.operacion_dias, nd = ser["FIFO fija"].length, mx = Math.max(...Object.values(ser).flat()) * 1.05;
  const { x, y, grid } = frame(W, H, m, [0, nd - 1], [0, mx], { fx: v => "d" + v, xticks: [0, 5, 10, 15, 19], xl: "Día hábil", yl: "Deuda ANS media" });
  const sty: Record<string, [string, string]> = { "FIFO fija": ["var(--base)", ""], "Aleatoria fija": ["var(--base)", "5 4"], "Optimizada fija": ["var(--blue)", ""], "Gemelo diario": ["var(--accent-2)", ""] };
  const ends = Object.keys(sty).map(k => ({ k, v: ser[k][nd - 1] })).sort((a, b) => a.v - b.v); let ly = -99; const place: Record<string, number> = {}; ends.forEach(e => { let yy = y(e.v); if (yy - ly < 13) yy = ly + 13; place[e.k] = yy; ly = yy });
  return (
    <Svg W={W} H={H} label="Deuda ANS media por día: reglas fijas contra gemelo diario">
      {grid}
      {Object.keys(sty).map(k => { const [c, dash] = sty[k]; return (
        <g key={k}>
          <path d={ser[k].map((v, i) => (i ? "L" : "M") + x(i) + "," + y(v)).join("")} fill="none" stroke={c} strokeWidth={k === "Gemelo diario" ? 3 : 2} strokeDasharray={dash} />
          <text x={x(nd - 1) + 6} y={place[k] + 3} className="ink2">{k.replace(" fija", "").replace("Optimizada", "Optim.").replace("Aleatoria", "Aleat.")}</text>
          {ser[k].map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={6} fill="transparent" {...tip(`<b>${k}</b> · día ${i}<br>deuda ANS ${fmt(v, 0)}`)} />)}
        </g>) })}
    </Svg>
  );
}
export function RecChart({ S, meta }: { S: any; meta?: number | null }) {
  const tip = useTip(), rec = S.recursos, esc: string[] = Array.from(new Set<string>(rec.map((r: any) => r.escenario))), W = 560, H = 300, m = { l: 48, r: 14, t: 18, b: 52 };
  const { y, grid } = frame(W, H, m, [0, esc.length], [0, 0.22], { noGridX: true, xticks: [], fy: v => fmt(v * 100, 0) + " %", ny: 4 }), gw = (W - m.l - m.r) / esc.length;
  return (
    <Svg W={W} H={H} label="Incumplimiento por escenario de recursos, FIFO contra Optimizada">
      {grid}
      {esc.map((e, i) => { const cx = m.l + gw * (i + .5), c1 = rec.find((q: any) => q.escenario === e && q.regla === "OPTIMIZADA"); return (
        <g key={e}>
          {["FIFO", "OPTIMIZADA"].map((r, j) => { const d = rec.find((q: any) => q.escenario === e && q.regla === r), bx = cx + (j ? 3 : -37), c = r === "OPTIMIZADA" ? "var(--accent-2)" : "var(--base)"; return (
            <g key={r}>
              <path d={`M${bx},${y(0)}V${y(d.incumpl) + 4}a4,4 0 0 1 4,-4h26a4,4 0 0 1 4,4V${y(0)}z`} fill={c} {...tip(`<b>${e} · ${RS[r]}</b><br>incumplimiento ${pct(d.incumpl)}<br>costo ${fmt(d.costo_semana_M, 1)} M/semana<br>costo/OT ${money(d.costo_por_ot)}<br>terminadas ${fmt(d.completadas, 0)}`)} />
              <text x={bx + 17} y={y(d.incumpl) - 5} textAnchor="middle" className="ink">{fmt(d.incumpl * 100, 1) + " %"}</text>
            </g>) })}
          <text x={cx} y={H - m.b + 16} textAnchor="middle" className="ink2">{e.replace(" por carga", "")}</text><text x={cx} y={H - m.b + 30} textAnchor="middle">{fmt(c1.costo_semana_M, 0) + " M/sem"}</text>
        </g>) })}
      {meta != null && <g><line x1={m.l} x2={W - m.r} y1={y(meta)} y2={y(meta)} stroke="var(--bad)" strokeDasharray="5 4" strokeWidth={1.5} /><text x={W - m.r} y={y(meta) - 4} textAnchor="end" style={{ fill: "var(--bad)" }}>{"meta " + fmt(meta * 100, 0) + " %"}</text></g>}
      <Legend items={[["FIFO", "var(--base)"], ["Optimizada", "var(--accent-2)"]]} x={m.l + 8} />
    </Svg>
  );
}
export function ValChart({ VAL }: { VAL: any[] }) {
  const tip = useTip(), W = 560, H = 240, m = { l: 44, r: 12, t: 18, b: 34 }, mx = Math.max(...VAL.map(v => Math.max(v.hi, v.obs))) * 1.15;
  const { y, grid } = frame(W, H, m, [0, VAL.length], [0, mx], { noGridX: true, xticks: [], ny: 4 }), gw = (W - m.l - m.r) / VAL.length;
  return (
    <Svg W={W} H={H} label="Deuda predicha por el gemelo contra deuda observada">
      {grid}
      {VAL.map((v, i) => { const cx = m.l + gw * (i + .5), bw = Math.min(30, gw / 3); return (
        <g key={i}>
          <rect x={cx - bw - 2} y={y(v.pred)} width={bw} height={y(0) - y(v.pred)} rx={2} fill="var(--blue)" {...tip(`<b>Predicho</b> ${fmt(v.pred, 1)}<br>P10–P90: ${fmt(v.lo, 0)}–${fmt(v.hi, 0)}`)} />
          <rect x={cx + 2} y={y(v.obs)} width={bw} height={y(0) - y(v.obs)} rx={2} fill="var(--accent-2)" {...tip(`<b>Observado</b> ${fmt(v.obs, 0)}`)} />
          <line x1={cx - bw / 2 - 2} x2={cx - bw / 2 - 2} y1={y(v.lo)} y2={y(v.hi)} stroke="var(--ink)" strokeWidth={1.5} />
          <text x={cx} y={H - m.b + 14} textAnchor="middle">{"#" + v.n}</text>
        </g>) })}
      <Legend items={[["Predicho (gemelo)", "var(--blue)"], ["Observado (realidad)", "var(--accent-2)"]]} x={m.l} />
    </Svg>
  );
}
