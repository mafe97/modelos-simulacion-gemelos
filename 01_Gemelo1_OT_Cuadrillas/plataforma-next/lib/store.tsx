"use client";
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createEngine, mkRng, type Engine, type OT, type Opt, type Crews, type Alt } from "./engine";
import { RULES, RN, RS, fmt, mean, qtl } from "./fmt";
import type { EntradaCatalogo } from "./ot-csv";

export type Cyc = "obs" | "sync" | "exp" | "dec" | "eval";
export interface Reality { seed: number; dia: number; ots: OT[]; hist: { dia: number; deuda: number; ab: number; ven: number; rule: string }[]; rule: string; tarde: number; term: number; costo: number; lastLog: any[]; lastDisp: boolean[]; lastM: any; lastRes: any; lastCr?: Crews;
  /** OT abiertas al empezar el último día y las que llegaron durante él (las usa la Ciudad en vivo para animar la jornada). */
  lastAntes?: OtRef[]; lastNuevas?: OtRef[] }
export interface OtRef { id: number; i: number; dl: number }
export interface Val { n: number; dia0: number; H: number; label: string; pred: number; lo: number; hi: number; obs: number; err: number; dentro: boolean }
export const DEF_PARAMS = { jor: 540, disp: 96, lleg: 100, xcr: 0, th: 2, wd: 1, ayuda: true, hor: 3, reps: 20, lN: 40, auto: false };
export const DEF_META = { meta: 12, tope: 245, wc: 60, wk: 30, wt: 10 };

export class Sim {
  E: Engine; D: any; v = 0; ls = new Set<() => void>();
  params = { ...DEF_PARAMS }; metas = { ...DEF_META };
  R!: Reality; G: { copia: OT[] | null; dia: number | null; res: any; reglas: any } = { copia: null, dia: null, res: null, reglas: null };
  TR: any = null; VAL: Val[] = []; SRC: "est" | "viv" = "est"; log: string[] = []; busy = false; cyc: Cyc = "obs";
  /** OT cargadas por CSV: ids ya inyectados en esta realidad, índice de cada una en el catálogo y las que están a la espera. */
  inyectadas = new Set<string>(); poolCarg = new Map<string, number>(); pendCarg = 0; totalCarg = 0; autoCarg = false;
  prog = 0; animRes: any = null; private animDone: (() => void) | null = null; uid = 0; private crewCache = new Map<number, Crews>();
  constructor(D: any) { this.D = D; this.E = createEngine(D); this.poolCarg = new Map(Object.entries<number>(D.cargadas ?? {})); this.nuevaRealidad(42) }
  sub = (f: () => void) => { this.ls.add(f); return () => { this.ls.delete(f) } };
  snap = () => this.v;
  emit() { this.v++; this.ls.forEach(f => f()) }
  crews(x = this.params.xcr): Crews { let c = this.crewCache.get(x); if (!c) { c = this.E.buildCrews(x); this.crewCache.set(x, c) } return c }
  opts(): Opt { const p = this.params; return { cap: p.jor, pdisp: p.disp / 100, fl: p.lleg / 100, cfg: { theta: p.th, w_desp: p.wd, ayuda: p.ayuda }, cr: this.crews() } }
  set(k: keyof typeof DEF_PARAMS, v: number | boolean) { (this.params as any)[k] = v; this.emit() }
  setMeta(k: keyof typeof DEF_META, v: number) { this.metas[k] = v; this.emit() }
  bit(t: string) { this.log.unshift(t); if (this.log.length > 80) this.log.pop() }
  stamp(o: OT) { if (o.id == null) o.id = ++this.uid; return o }
  setCyc(c: Cyc) { this.cyc = c }

  nuevaRealidad(seed: number) {
    this.R = { seed, dia: 0, ots: this.E.llegadas(seed, -1, 1).map(o => this.stamp({ ...o, rel: -1, av: 0 })), hist: [], rule: "FIFO", tarde: 0, term: 0, costo: 0, lastLog: [], lastDisp: [], lastM: null, lastRes: null };
    this.G = { copia: null, dia: null, res: null, reglas: null }; this.TR = null; this.log = []; this.inyectadas.clear(); this.bit(`Día 0 · nueva realidad (semilla ${seed}); regla FIFO.`); this.cyc = "obs"; this.animRes = null; this.emit();
  }
  reiniciar() { this.nuevaRealidad(this.R.seed) } otraRealidad() { this.nuevaRealidad(this.R.seed + 1) }
  setRule(r: string) { this.R.rule = r; this.TR = null; this.bit(`Día ${this.R.dia} · cambio manual de regla: ${RN[r]} (sin pasar por el gemelo).`); this.emit() }

  /** Consulta cuántas OT cargadas por CSV están esperando entrar a la operación de esta realidad. */
  async revisarCargadas(): Promise<EntradaCatalogo[]> {
    const j = await fetch("/api/ot/pendientes", { cache: "no-store" }).then(r => r.json()), e: EntradaCatalogo[] = j.entradas ?? [];
    this.totalCarg = e.length; this.pendCarg = e.filter(x => !this.inyectadas.has(x.id_ot)).length; this.emit(); return e;
  }
  /** Mete al backlog actual las OT cargadas por CSV que aún no están: nacen abiertas y se despachan desde el día en curso. */
  async inyectarCargadas(): Promise<number> {
    const R = this.R, P = this.E.P, D = this.D; let n = 0;
    for (const e of await this.revisarCargadas()) {
      if (this.inyectadas.has(e.id_ot)) continue;
      let i: number = this.poolCarg.get(e.id_ot) ?? -1;
      if (i < 0 || i >= P.tg.length) { // aún no está en el catálogo de esta sesión: se agrega (y las llegadas simuladas también la muestrean)
        let m = D.mun.indexOf(e.municipio); if (m < 0) { m = D.mun.length; D.mun.push(e.municipio) }
        i = P.tg.length; this.poolCarg.set(e.id_ot, i);
        P.esp.push(e.esp); P.sub.push(e.sub); P.tg.push(e.tg); P.de.push(e.de); P.mu.push(e.mu); P.sd.push(e.sd); P.vel.push(e.vel); P.dr.push(e.dr); P.ro.push(e.ro); P.pr.push(e.pr); P.mun.push(m);
      }
      R.ots.push(this.stamp(this.E.nuevaOT(i, R.dia, R.seed))); this.inyectadas.add(e.id_ot); n++;
    }
    if (n) this.bit(`Día ${R.dia} · ${n} OT cargadas por CSV entran a la operación.`);
    this.pendCarg = 0; this.emit(); return n;
  }

  avanzarDia() {
    const R = this.R, op = this.opts(), ref = (o: OT): OtRef => ({ id: o.id!, i: o.i, dl: o.dl });
    const antes = R.ots.filter(o => !o.done).map(ref), nuevas = this.E.llegadas(R.seed, R.dia, op.fl).map(o => this.stamp(o));
    R.ots = R.ots.concat(nuevas); R.lastAntes = antes; R.lastNuevas = nuevas.map(ref);
    const { m, log, disp } = this.E.simDia(R.ots, R.rule, R.dia, R.seed, op);
    R.tarde += m.tarde; R.term += m.term; R.costo += m.costo; R.lastLog = log; R.lastDisp = disp; R.lastM = m; R.lastCr = op.cr;
    const dia = R.dia; R.dia++; R.ots = R.ots.filter(o => !o.done || o.dd >= R.dia - 1);
    const st = this.E.estado(R.ots, R.dia); R.hist.push({ dia, deuda: R.tarde + st.ven, ab: st.ab, ven: st.ven, rule: R.rule });
    this.bit(`Día ${dia} · ${RN[R.rule]}: ${m.term} terminadas (${m.tarde} tarde), ${m.fallos} visitas fallidas, ${m.ayuda} apoyos.`);
    const res = { log, disp, dia, cap: op.cap, cr: op.cr }; R.lastRes = res;
    if (this.TR && R.dia === this.TR.dia0 + this.TR.H) this.cerrarValidacion(st);
    return res;
  }
  private cerrarValidacion(st: { ab: number; ven: number }) {
    const R = this.R, TR = this.TR, a = TR.alt, p = a.deuda.slice().sort((x: number, y: number) => x - y), lo = qtl(p, .1), hi = qtl(p, .9), mu = mean(a.deuda), obs = (R.tarde - TR.tarde0) + st.ven;
    this.VAL.push({ n: this.VAL.length + 1, dia0: TR.dia0, H: TR.H, label: a.label, pred: mu, lo, hi, obs, err: obs - mu, dentro: obs >= lo && obs <= hi });
    this.bit(`Día ${R.dia} · evaluación: predicho ${fmt(mu, 1)} (P10–P90 ${fmt(lo, 0)}–${fmt(hi, 0)}), observado ${fmt(obs, 0)}.`); this.cyc = "eval"; this.TR = null;
  }
  async correrDias(n: number) {
    if (this.busy) return; this.busy = true; this.emit();
    for (let i = 0; i < n; i++) {
      const res = this.avanzarDia(); if (this.params.auto) this.sincronizar(true); this.cyc = "obs"; this.animRes = res; this.emit();
      await new Promise<void>(r => { this.animDone = r; setTimeout(() => { if (this.animDone === r) this.finAnim() }, 6000) });
    }
    this.busy = false; this.emit();
  }
  /** Avanza un día sin la animación del Gantt: la Ciudad en vivo anima la jornada a su propio ritmo. */
  avanzarCiudad() {
    if (this.busy) return null;
    const res = this.avanzarDia(); if (this.params.auto) this.sincronizar(true); this.cyc = "obs"; this.emit(); return res;
  }
  finAnim() { const f = this.animDone; this.animDone = null; f && f() }

  sincronizar(silent = false) {
    const R = this.R;
    this.G = { copia: R.ots.filter(o => !o.done).map(o => ({ i: o.i, rel: o.rel, rec: o.rec, dl: o.dl, done: false, dd: -999, att: o.att, av: o.av } as OT)), dia: R.dia, res: null, reglas: null };
    if (!silent) this.bit(`Día ${R.dia} · gemelo sincronizado: ${this.G.copia!.length} OT abiertas copiadas.`); this.cyc = "sync"; this.emit();
  }
  get antig() { return this.G.dia === null ? null : this.R.dia - this.G.dia }

  experimentar(kind: "reglas" | "cuadrillas") {
    const { hor: H, reps: REPS, xcr: base0 } = this.params, op = this.opts(), dia0 = this.G.dia!, copia = this.G.copia!;
    const alts = this.E.nuevasAlternativas(kind, base0, this.R.rule, RN, RS); let rep = 0; this.busy = true; this.cyc = "exp"; this.prog = 0; this.emit();
    const step = () => {
      const t0 = performance.now();
      while (rep < REPS && performance.now() - t0 < 40) { this.E.experimento(copia, dia0, H, REPS, op, alts, rep, rep + 1); rep++ }
      this.prog = rep / REPS;
      if (rep < REPS) { this.emit(); setTimeout(step, 0); return }
      this.E.cerrarExperimento(alts, REPS); this.G.res = { kind, H, REPS, alts, dia0 }; if (kind === "reglas") this.G.reglas = this.G.res;
      const best = alts.reduce((a, b) => a.dm <= b.dm ? a : b); this.bit(`Día ${dia0} · experimento (${REPS} futuros × ${H} días): recomienda ${best.label}.`);
      this.cyc = "dec"; this.busy = false; this.prog = 0; this.emit();
    };
    step();
  }
  aplicar(key: string) {
    const r = this.G.res, a: Alt | undefined = r?.alts.find((x: Alt) => x.key === key); if (!a) return;
    if (r.kind === "reglas") this.R.rule = a.rule; else this.params.xcr = Math.min(40, a.extra);
    this.TR = { dia0: this.R.dia, H: r.H, alt: a, tarde0: this.R.tarde }; this.bit(`Día ${this.R.dia} · decisión aplicada: ${a.label}. Se evaluará en ${r.H} días.`); this.cyc = "eval"; this.emit();
  }
  aplicarRegla(rule: string, fuente: string) { this.R.rule = rule; this.TR = null; this.bit(`Día ${this.R.dia} · regla aplicada desde el tablero (${fuente}): ${RN[rule]}.`); this.cyc = "eval"; this.emit() }

  /** Persiste la corrida actual en PostgreSQL. */
  async guardarCorrida() {
    const R = this.R, st = this.E.estado(R.ots, R.dia), deuda = R.tarde + st.ven;
    const r = await fetch("/api/simulaciones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      semilla: R.seed, dias: R.dia, regla: R.rule, cuadrillas: this.crews().n, jornada: this.params.jor, deuda_ans: deuda, incumplimiento: deuda / Math.max(R.term + st.ven, 1), costo_total: R.costo, terminadas: R.term,
      resumen: { hist: R.hist, abiertas: st.ab, vencidas: st.ven, params: this.params }, validaciones: this.VAL }) });
    if (!r.ok) throw new Error("No se pudo guardar"); const j = await r.json(); this.bit(`Corrida guardada en la base de datos (#${j.id}).`); this.emit(); return j.id as number;
  }
}

const Ctx = createContext<Sim | null>(null);
export function SimProvider({ children }: { children: ReactNode }) {
  const [sim, setSim] = useState<Sim | null>(null), [err, setErr] = useState("");
  useEffect(() => { let on = true; fetch("/api/twin").then(r => r.json()).then(D => { if (on) setSim(new Sim(D)) }).catch(() => setErr("No se pudo cargar el gemelo desde la base de datos.")); return () => { on = false } }, []);
  if (err) return <p className="p-6 text-bad">{err}</p>;
  if (!sim) return <p className="p-6 text-muted">Cargando el gemelo desde PostgreSQL…</p>;
  return <Ctx.Provider value={sim}>{children}</Ctx.Provider>;
}
/** Devuelve el store y se vuelve a renderizar cada vez que cambia. */
export function useSim() {
  const s = useContext(Ctx)!; useSyncExternalStore(s.sub, s.snap, s.snap); return s;
}
export { RULES };
