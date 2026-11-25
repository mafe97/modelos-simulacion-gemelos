// Motor del gemelo digital de OT: llegadas, despacho diario por cuadrillas y experimentos.
// Port a TypeScript del motor validado contra la versión en Python (twin_core.py).
import { RULES, mean, qtl } from "./fmt";

export type Twin = any; // datos ensamblados desde PostgreSQL (ver lib/stats.ts → twinData)
export interface OT { i: number; rel: number; rec: number; dl: number; done: boolean; dd: number; att: number; av: number; id?: number; z: number[]; e: number[]; ui: number[]; uf: number[]; ur: number }
export interface Crews { esp: number[]; sub: number[]; h: number[]; km: number[]; id: string[]; n: number }
export interface Cfg { theta: number; w_desp: number; ayuda: boolean }
export interface Opt { cap: number; pdisp: number; fl: number; cfg: Cfg; cr: Crews }
export interface LogRow { k: number; t: number; td: number; ts: number; fallo: boolean; ayu: boolean; ot: OT }
export interface DayM { serv: number; desp: number; km: number; costo: number; vis: number; fallos: number; ayuda: number; term: number; tarde: number }
export const MAXA = 4;

function hash(...a: number[]) { let h = 2166136261 >>> 0; for (const x of a) { let v = (x | 0) >>> 0; for (let i = 0; i < 4; i++) { h ^= (v & 255); h = Math.imul(h, 16777619) >>> 0; v >>>= 8 } } return h >>> 0 }
function mulberry(a: number) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
export function mkRng(...seed: number[]) {
  const u = mulberry(hash(...seed)); let sp: number | null = null;
  const n = (): number => { if (sp !== null) { const s = sp; sp = null; return s } let a, b, s; do { a = u() * 2 - 1; b = u() * 2 - 1; s = a * a + b * b } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); sp = b * m; return a * m };
  const g = (k: number): number => { if (k < 1) return g(k + 1) * Math.pow(u(), 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { x = n(); v = 1 + c * x } while (v <= 0); v = v * v * v; const w = u(); if (w < 1 - 0.0331 * x ** 4 || Math.log(w) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v } };
  const pois = (l: number) => { if (l < 30) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= u() } while (p > L); return k - 1 } return Math.max(0, Math.round(l + Math.sqrt(l) * n())) };
  return { u, n, g, pois, int: (m: number) => Math.floor(u() * m) };
}

export function createEngine(D: Twin) {
  const P = D.pool, NESP = D.esps.length;
  /** Tamaño del catálogo: crece cuando la sección «Cargar OT» suma OT en vivo, por eso no se fija al crear el motor. */
  const npool = () => P.tg.length;

  function buildCrews(extra: number): Crews {
    const esp = D.crew_esp.slice(), sub = D.crew_sub.slice(), h = D.crew_h.slice(), km = D.crew_km.slice(), id = D.crew_id.slice();
    if (extra > 0) {
      const dem: Record<string, number> = {}, cnt: Record<string, number> = {};
      for (let i = 0, n = npool(); i < n; i++) { const k = P.esp[i] + "," + P.sub[i]; dem[k] = (dem[k] || 0) + P.tg[i] + P.de[i] }
      for (let k = 0; k < esp.length; k++) { const c = esp[k] + "," + sub[k]; cnt[c] = (cnt[c] || 0) + 1 }
      for (let n = 0; n < extra; n++) {
        let best = "", br = -1; for (const c in dem) { const r = dem[c] / (cnt[c] || 0.5); if (r > br) { br = r; best = c } }
        cnt[best] = (cnt[best] || 0) + 1; const [e, s] = best.split(",").map(Number), tm = esp.indexOf(e);
        esp.push(e); sub.push(s); h.push(h[tm]); km.push(km[tm]); id.push("CUA-X" + String(n + 1).padStart(2, "0"));
      }
    }
    return { esp, sub, h, km, id, n: esp.length };
  }
  function ruido(o: any, r: ReturnType<typeof mkRng>) { o.z = []; o.e = []; o.ui = []; o.uf = []; for (let a = 0; a < MAXA; a++) { o.z.push(r.n()); o.ui.push(r.u()); o.uf.push(r.u()); o.e.push(r.g(D.desp_k) / D.desp_k) } o.ur = r.u() }
  function llegadas(seed: number, dia: number, fl: number): OT[] {
    const r = mkRng(seed, 7, dia + 1000), lun = (dia % 5 === 0) && dia >= 0, mu = (lun ? D.lam_lunes : D.lam_otro) * fl, k = D.nb_r;
    const n = r.pois(r.g(k) * mu / k), out: OT[] = [];
    for (let j = 0; j < n; j++) { const i = r.int(npool()); const o: any = { i, rel: dia, rec: dia - P.ro[i], dl: dia + P.dr[i], done: false, dd: -999, att: 0, av: dia + 1 }; ruido(o, r); out.push(o) }
    return out;
  }
  /** OT concreta (por ejemplo, una cargada por CSV) con su propio ruido: nace abierta el día `dia - 1` y se despacha desde `dia`. */
  function nuevaOT(i: number, dia: number, seed: number): OT {
    const r = mkRng(seed, 55, i), o: any = { i, rel: dia - 1, rec: dia - P.ro[i], dl: dia + P.dr[i], done: false, dd: -999, att: 0, av: dia };
    ruido(o, r); return o as OT;
  }
  const urg = (p: number, d: number) => { d = Math.max(-5, Math.min(15, Math.round(d))); return D.urg[p + "," + d] ?? 50 };
  function clave(rule: string, o: OT, dia: number, ed: number, et: number, cfg: Cfg): number {
    switch (rule) {
      case "FIFO": return o.rec; case "ALEATORIA": return o.ur; case "VENCIMIENTO": return o.dl + 1e-4 * o.rec;
      case "MENOR_DURACION": return et; case "MENOR_HOLGURA": return (o.dl - dia) - et / 540;
      case "DIFUSA": return -urg(P.pr[o.i], o.dl - dia);
      default: { const rest = o.dl - dia; return rest <= cfg.theta ? rest * 1e3 + ed : 1e7 + cfg.w_desp * ed + (et - ed) }
    }
  }
  function simDia(ots: OT[], rule: string, dia: number, seedC: number, opt: Opt) {
    const CRW = opt.cr, NC = CRW.n, cap = opt.cap, cfg = opt.cfg, help = rule === "OPTIMIZADA" && cfg.ayuda;
    const [a0, bh, bk] = D.costo, [ia, ib] = D.inc, [pf0, pf1] = D.p_fallo;
    const rc = mkRng(seedC, 99, dia), disp: boolean[] = []; for (let k = 0; k < NC; k++) disp.push(rc.u() < opt.pdisp);
    const m: DayM = { serv: 0, desp: 0, km: 0, costo: 0, vis: 0, fallos: 0, ayuda: 0, term: 0, tarde: 0 }, log: LogRow[] = [];
    for (let e = 0; e < NESP; e++) {
      const cand = ots.filter(o => !o.done && o.av <= dia && P.esp[o.i] === e), taken = new Set<OT>(), heap: number[][] = [];
      for (let k = 0; k < NC; k++) if (CRW.esp[k] === e && disp[k]) heap.push([0, k, 0]);
      while (heap.length && taken.size < cand.length) {
        heap.sort((x, y) => x[0] - y[0] || x[1] - y[1]); const [t, k, pos0] = heap.shift()!; const cs = CRW.sub[k], resto = cap - t;
        let best: OT | null = null, bk_ = Infinity, bed = 0;
        for (const o of cand) {
          if (taken.has(o)) continue; const s = P.sub[o.i], same = s === cs; if (!same && !help) continue;
          const ed = P.de[o.i] + (same ? 0 : D.extra[cs][s]), et = ed + P.tg[o.i]; if (et > resto) continue;
          let key = clave(rule, o, dia, ed, et, cfg); if (help && !same) key += 1e9; if (key < bk_) { bk_ = key; best = o; bed = ed }
        }
        if (!best) continue;
        const o = best, a = Math.min(o.att, MAXA - 1), pos = pos0 + 1, pinc = 1 / (1 + Math.exp(-(ia + ib * pos))), inc = o.ui[a] < pinc;
        const ts = P.tg[o.i] * Math.exp(P.mu[o.i] + P.sd[o.i] * o.z[a]) * (inc ? Math.exp(D.delta_inc) : 1);
        const td = bed * o.e[a], km = td * P.vel[o.i], fin = t + td + ts, fallo = o.uf[a] < (inc ? pf1 : pf0), ayu = P.sub[o.i] !== cs;
        m.serv += ts; m.desp += td; m.km += km; m.vis++; m.costo += a0 + bh * (ts + td) / 60 * CRW.h[k] + bk * km * CRW.km[k]; if (ayu) m.ayuda++;
        o.att++; taken.add(o);
        if (fallo) { m.fallos++; o.av = dia + 1 } else { o.done = true; o.dd = dia; m.term++; if (dia > o.dl) m.tarde++ }
        log.push({ k, t, td, ts, fallo, ayu, ot: o }); heap.push([fin, k, pos]);
      }
    }
    return { m, log, disp };
  }
  const estado = (ots: OT[], dia: number) => { let ab = 0, ven = 0; for (const o of ots) { if (!o.done && o.rel < dia) { ab++; if (o.dl < dia) ven++ } } return { ab, ven } };
  /** Una semana completa desde el inventario inicial (laboratorio estadístico en vivo). */
  function semana(rule: string, seed: number, op: Opt, dias = 5) {
    let ots: OT[] = llegadas(seed, -1, 1).map(o => ({ ...o, rel: -1, av: 0 })), term = 0, tarde = 0, costo = 0, desp = 0;
    for (let d = 0; d < dias; d++) { ots = ots.concat(llegadas(seed, d, op.fl)); const { m } = simDia(ots, rule, d, seed, op); term += m.term; tarde += m.tarde; costo += m.costo; desp += m.desp }
    const ven = ots.filter(o => !o.done && o.dl < dias && o.rel < dias).length;
    return { inc: (tarde + ven) / Math.max(term + ven, 1), deuda: tarde + ven, term, costo, cpo: costo / Math.max(term, 1), desp };
  }

  /** Experimento del gemelo: futuros con números aleatorios comunes. Genera por tandas para no bloquear la interfaz. */
  interface Alt { key: string; label: string; rule: string; extra: number; cr: Crews; deuda: number[]; inc: number[]; term: number; costo: number; desp: number; dm: number; im: number; gana: number }
  function experimento(copia: OT[], dia0: number, H: number, REPS: number, op: Opt, alts: Alt[], desde: number, hasta: number) {
    for (let rep = desde; rep < hasta; rep++) {
      const rr = mkRng(777, rep, dia0), baseOts = copia.map(o => { const c: any = { ...o }; ruido(c, rr); return c as OT });
      const fut: OT[][] = []; for (let d = 0; d < H; d++) fut.push(llegadas(777 * 1000 + rep, dia0 + d, op.fl));
      for (const a of alts) {
        let ots = baseOts.map(o => ({ ...o })), tarde = 0, term = 0, costo = 0, desp = 0;
        for (let d = 0; d < H; d++) { ots = ots.concat(fut[d].map(o => ({ ...o }))); const { m } = simDia(ots, a.rule, dia0 + d, 777 * 1000 + rep, { ...op, cr: a.cr }); tarde += m.tarde; term += m.term; costo += m.costo; desp += m.desp }
        const ven = ots.filter(o => !o.done && o.dl < dia0 + H).length, deuda = tarde + ven;
        a.deuda.push(deuda); a.inc.push(deuda / Math.max(term + ven, 1)); a.term += term; a.costo += costo; a.desp += desp;
      }
    }
  }
  function cerrarExperimento(alts: Alt[], REPS: number) {
    alts.forEach(a => { a.term /= REPS; a.costo /= REPS; a.desp /= REPS; a.dm = mean(a.deuda); a.im = mean(a.inc) });
    const mejorN = alts.map(() => 0); for (let i = 0; i < REPS; i++) { let b = 0; alts.forEach((a, j) => { if (a.deuda[i] < alts[b].deuda[i]) b = j }); mejorN[b]++ }
    alts.forEach((a, j) => a.gana = mejorN[j] / REPS);
  }
  function nuevasAlternativas(kind: "reglas" | "cuadrillas", base0: number, ruleActual: string, RN: Record<string, string>, RS: Record<string, string>): Alt[] {
    const mk = (x: Partial<Alt>) => ({ deuda: [], inc: [], term: 0, costo: 0, desp: 0, dm: 0, im: 0, gana: 0, ...x }) as Alt;
    if (kind === "reglas") { const cr = buildCrews(base0); return RULES.map(r => mk({ key: r, label: RN[r], rule: r, extra: base0, cr })) }
    return [0, 5, 10, 20].map(n => mk({ key: "x" + n, label: n ? `${RS[ruleActual]} con +${n} cuadrillas` : `${RS[ruleActual]} sin cuadrillas nuevas`, rule: ruleActual, extra: base0 + n, cr: buildCrews(base0 + n) }));
  }
  return { P, buildCrews, llegadas, nuevaOT, simDia, estado, semana, experimento, cerrarExperimento, nuevasAlternativas, qtl };
}
export type Engine = ReturnType<typeof createEngine>;
export type Alt = ReturnType<Engine["nuevasAlternativas"]>[number];
