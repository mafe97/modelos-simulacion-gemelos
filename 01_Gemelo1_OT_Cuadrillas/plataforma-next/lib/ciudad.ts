/** «Ciudad en vivo»: la operación de cuadrillas como una ciudad isométrica.
 *  Plano (distritos = subzonas, un edificio por municipio con OT, una base por subzona), caminos por las calles
 *  y la línea de tiempo de una jornada armada con el registro de visitas del motor (lib/engine.ts).
 *  Módulo plano, sin "use client" ni imports, para usarlo en el cliente y probarlo con `node --test`. */

export const NB = 7, PASO = 4, LADO = NB * PASO + 1, FILA_RIO = 14;   // 7×7 manzanas de 3×3 lotes; calle cada 4 casillas
export const CALLE = 0, LOTE = 1, RIO = 2, PUENTE = 3;
const CARRIL = 0.17;                                                     // desplazamiento del carril (se circula por la derecha)

/** Anchos fijos (px) de las tablas de la ficha de selección; la columna `null` toma el resto. Así no saltan al cambiar de selección. */
export const COLS_PARADAS = [28, 50, null, 112] as const;
export const COLS_OT_SITIO = [64, 56, null] as const;
export const COLS_BASE = [76, null, 128] as const;

export interface Pt { x: number; y: number }
export type Uso = "sitio" | "base" | "patio" | "torre" | "casa" | "parque" | "campo";
export interface Lote { x: number; y: number; d: number; uso: Uso; acc: number; h: number; v: number; s: number }
export interface Sitio { mun: number; sub: number; x: number; y: number; acc: number; ot: number; de: number; h: number; dup: boolean }
export interface Base { sub: number; x: number; y: number; acc: number; puestos: Pt[] }
export interface Ciudad {
  tipo: Uint8Array; lotes: Lote[]; loteEn: Int32Array; sitios: Sitio[]; bases: Base[]; centros: Pt[]; metro: number;
  sitioDe: (mun: number, sub: number) => number; camino: (a: number, b: number) => number[];
}

export const idx = (x: number, y: number) => y * LADO + x;
export const esVia = (t: number) => t === CALLE || t === PUENTE;
export const centro = (t: number): Pt => ({ x: (t % LADO) + 0.5, y: Math.floor(t / LADO) + 0.5 });
function hash(...a: number[]) { let h = 2166136261 >>> 0; for (const x of a) { h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= (x >>> 16) & 0xffff; h = Math.imul(h, 16777619) >>> 0 } return h }
/** Número pseudoaleatorio en [0, 1) fijo para unos mismos argumentos (el plano y los adornos no cambian entre visitas). */
export const azar = (...a: number[]) => (hash(...a) % 100003) / 100003;

/* Posición de cada subzona en el plano (en manzanas): arriba = norte. La Metropolitana Sur ocupa el centro. */
const SEM: Record<string, Pt> = { NORDESTE: { x: 3, y: 0.2 }, ORIENTE: { x: 6, y: 3 }, SUROESTE: { x: 3, y: 6 }, OCCIDENTE: { x: 0, y: 3 } };
const C = (NB - 1) / 2;
function semilla(nombre: string, i: number, n: number): Pt {
  for (const k in SEM) if (nombre.includes(k)) return SEM[k];
  const a = 2 * Math.PI * i / n; return { x: C + C * Math.cos(a), y: C + C * Math.sin(a) };
}

/** Distancias en casillas por las calles desde una casilla de vía. */
function bfs(tipo: Uint8Array, desde: number) {
  const L = LADO, d = new Int32Array(L * L).fill(1e9), cola = [desde]; d[desde] = 0;
  for (let q = 0; q < cola.length; q++) {
    const t = cola[q], x = t % L, y = (t / L) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= L || ny >= L) continue; const n = idx(nx, ny);
      if (esVia(tipo[n]) && d[n] > d[t] + 1) { d[n] = d[t] + 1; cola.push(n) }
    }
  }
  return d;
}

/** Arma el plano. `P` es el catálogo de OT del gemelo (municipio, subzona y desplazamiento base de cada OT). */
export function crearCiudad(P: { mun: number[]; sub: number[]; de: number[] }, subz: string[]): Ciudad {
  const L = LADO, NS = subz.length, tipo = new Uint8Array(L * L), loteEn = new Int32Array(L * L).fill(-1);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const via = x % PASO === 0 || y % PASO === 0, rio = y === FILA_RIO;
    tipo[idx(x, y)] = via ? (rio ? PUENTE : CALLE) : (rio ? RIO : LOTE);
  }
  const metro = subz.findIndex(n => n.includes("METROPOLITANA")), sem = subz.map((n, i) => semilla(n, i, NS));
  const distrito = (bx: number, by: number) => {
    if (metro >= 0 && Math.abs(bx - C) + Math.abs(by - C) <= 1) return metro;
    let b = -1, bd = Infinity;
    for (let i = 0; i < NS; i++) { if (i === metro) continue; const d = (bx - sem[i].x) ** 2 + (by - sem[i].y) ** 2 + i * 1e-6; if (d < bd) { bd = d; b = i } }
    return b < 0 ? metro : b;
  };

  /* manzanas y lotes; cada lote del borde da a una calle (acc) */
  const lotes: Lote[] = [], bloques: { bx: number; by: number; d: number; lotes: Lote[] }[] = [];
  for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
    const B = { bx, by, d: distrito(bx, by), lotes: [] as Lote[] };
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const x = bx * PASO + 1 + i, y = by * PASO + 1 + j; if (tipo[idx(x, y)] === RIO) continue;
      const vec: number[] = []; if (i === 0) vec.push(idx(x - 1, y)); if (i === 2) vec.push(idx(x + 1, y)); if (j === 0) vec.push(idx(x, y - 1)); if (j === 2) vec.push(idx(x, y + 1));
      const l: Lote = { x, y, d: B.d, uso: vec.length ? "casa" : "parque", acc: vec.length ? vec[hash(x, y, 7) % vec.length] : -1, h: 0, v: azar(x, y, 1), s: -1 };
      loteEn[idx(x, y)] = lotes.length; lotes.push(l); B.lotes.push(l);
    }
    bloques.push(B);
  }

  /* una base por subzona, del lado del distrito que mira al centro (sin río), para que los municipios lejanos queden en la periferia;
     garaje arriba y patio con puestos */
  const filaRio = Math.floor((FILA_RIO - 1) / PASO), bases: Base[] = [];
  for (let s = 0; s < NS; s++) {
    const cand = bloques.filter(b => b.d === s); if (!cand.length) throw new Error(`La subzona ${subz[s]} no tiene manzanas en el plano`);
    const cen = s === metro ? { x: C, y: C } : { x: C + (sem[s].x - C) * 0.45, y: C + (sem[s].y - C) * 0.45 }, score = (b: typeof cand[number]) => (b.bx - cen.x) ** 2 + (b.by - cen.y) ** 2 + (b.by === filaRio ? 100 : 0);
    const B = cand.reduce((a, b) => (score(b) < score(a) ? b : a));
    const gx = B.bx * PASO + 2, gy = B.by * PASO + 1, acc = idx(gx, B.by * PASO + 4), puerta = centro(acc), puestos: Pt[] = [];
    for (const l of B.lotes) {
      if (l.x === gx && l.y === gy) { l.uso = "base"; l.h = 0.85; continue }
      l.uso = "patio"; for (const [ox, oy] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]]) puestos.push({ x: l.x + 0.5 + ox, y: l.y + 0.5 + oy });
    }
    puestos.sort((a, b) => Math.hypot(a.x - puerta.x, a.y - puerta.y) - Math.hypot(b.x - puerta.x, b.y - puerta.y));
    bases.push({ sub: s, x: gx, y: gy, acc, puestos });
  }

  /* sitios: cada par (municipio, subzona) del catálogo; más lejos de la base cuanto mayor su desplazamiento base */
  const agg = new Map<number, { mun: number; sub: number; n: number; de: number }>(), subsDe = new Map<number, Set<number>>();
  for (let i = 0; i < P.mun.length; i++) {
    const k = P.mun[i] * 64 + P.sub[i], a = agg.get(k); if (a) { a.n++; a.de += P.de[i] } else agg.set(k, { mun: P.mun[i], sub: P.sub[i], n: 1, de: P.de[i] });
    (subsDe.get(P.mun[i]) ?? subsDe.set(P.mun[i], new Set()).get(P.mun[i])!).add(P.sub[i]);
  }
  const maxOt = Math.max(1, ...[...agg.values()].map(a => a.n)), sitios: Sitio[] = [], mapa = new Map<number, number>(), distBase = bases.map(b => bfs(tipo, b.acc));
  for (let s = 0; s < NS; s++) {
    const lista = [...agg.values()].filter(a => a.sub === s).map(a => ({ ...a, de: a.de / a.n })).sort((a, b) => a.de - b.de || a.mun - b.mun);
    const D0 = distBase[s], cand = lotes.filter(l => l.d === s && l.uso === "casa").sort((a, b) => D0[a.acc] - D0[b.acc] || a.v - b.v);
    if (cand.length < lista.length) throw new Error(`No caben los ${lista.length} municipios de ${subz[s]}`);
    const usado = new Uint8Array(cand.length), lo = lista[0]?.de ?? 0, hi = lista.at(-1)?.de ?? 0;
    for (const a of lista) {
      const k0 = Math.round((hi > lo ? (a.de - lo) / (hi - lo) : 0) * (cand.length - 1));
      let k = k0; for (let r = 0; usado[k]; r++) { k = k0 + (r % 2 ? -(r + 1) / 2 : r / 2); if (k < 0 || k >= cand.length) k = usado.indexOf(0) }
      usado[k] = 1; const l = cand[k], f = Math.log(a.n + 1) / Math.log(maxOt + 1), h = s === metro ? 2 + 3.4 * f : 0.85 + 1.5 * f;
      l.uso = "sitio"; l.s = sitios.length; l.h = h; mapa.set(a.mun * 64 + s, sitios.length);
      sitios.push({ mun: a.mun, sub: s, x: l.x, y: l.y, acc: l.acc, ot: a.n, de: a.de, h, dup: (subsDe.get(a.mun)?.size ?? 1) > 1 });
    }
  }

  /* relleno: torres en el centro; casas, parques y campos alrededor, más ralos lejos de la base */
  for (const l of lotes) {
    if (l.uso === "sitio" || l.uso === "base" || l.uso === "patio") continue;
    const b = bases[l.d], e = Math.hypot(l.x - b.x, l.y - b.y), r = azar(l.x, l.y, 3);
    if (l.d === metro) { l.uso = l.acc >= 0 && l.v < 0.85 ? "torre" : "parque"; l.h = 1.3 + 2.4 * azar(l.x, l.y, 2); continue }
    const p = e < 7 ? 0.75 : e < 12 ? 0.45 : 0.25;
    l.uso = l.acc >= 0 && l.v < p ? "casa" : e >= 7 && r < 0.5 ? "campo" : "parque"; l.h = 0.6 + 0.35 * azar(l.x, l.y, 2);
  }
  const centros = subz.map((_, s) => { const ls = lotes.filter(l => l.d === s); return { x: ls.reduce((a, l) => a + l.x + 0.5, 0) / ls.length, y: ls.reduce((a, l) => a + l.y + 0.5, 0) / ls.length } });

  /* camino más corto por las calles, penalizando los giros para que las rutas se vean naturales */
  const cache = new Map<number, number[]>(), DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const camino = (a: number, b: number): number[] => {
    if (a === b) return [a];
    const key = a * L * L + b, hit = cache.get(key); if (hit) return hit;
    const S = L * L * 4, costo = new Int32Array(S).fill(1e9), prev = new Int32Array(S).fill(-1), cubos: number[][] = [];
    const meter = (s: number, c: number) => { (cubos[c] ??= []).push(s) };
    for (let d = 0; d < 4; d++) { costo[a * 4 + d] = 0; meter(a * 4 + d, 0) }
    let fin = -1;
    for (let c = 0; c < cubos.length && fin < 0; c++) {
      const cubo = cubos[c]; if (!cubo) continue;
      for (const s of cubo) {
        if (costo[s] !== c) continue; const t = s >> 2, d = s & 3; if (t === b) { fin = s; break }
        const x = t % L, y = (t / L) | 0;
        for (let nd = 0; nd < 4; nd++) {
          const nx = x + DX[nd], ny = y + DY[nd]; if (nx < 0 || ny < 0 || nx >= L || ny >= L) continue;
          const nt = idx(nx, ny); if (!esVia(tipo[nt])) continue;
          const ns = nt * 4 + nd, nc = c + 2 + (nd === d ? 0 : 1); if (nc < costo[ns]) { costo[ns] = nc; prev[ns] = s; meter(ns, nc) }
        }
      }
    }
    const out: number[] = []; for (let s = fin; s >= 0; s = prev[s]) out.push(s >> 2);
    out.reverse(); cache.set(key, out); return out;
  };

  return { tipo, lotes, loteEn, sitios, bases, centros, metro, sitioDe: (m, s) => mapa.get(m * 64 + s) ?? -1, camino };
}

/* ------------------------------------------------------------------ jornada ------------------------------------------------------------------ */

export interface VisitaLog { k: number; t: number; td: number; ts: number; fallo: boolean; ayu: boolean; ot: { id?: number; i: number; dl: number } }
export interface OtRef { id: number; i: number; dl: number }
export interface Tramo { pts: Pt[]; acum: number[]; len: number }
export interface Parada { ot: number; i: number; s: number; t0: number; llega: number; sale: number; fallo: boolean; apoyo: boolean; dl: number; km: number; slot: number; dest: Pt; tr: Tramo }
export interface Movil { k: number; id: string; esp: number; sub: number; disp: boolean; puesto: Pt; paradas: Parada[]; vuelta: Tramo | null; tv0: number; tv1: number }
export interface OtE { id: number; i: number; s: number; dl: number; ap: number; nueva: boolean; k: number; llega: number; sale: number; fallo: boolean }
export type TipoEv = "sale" | "apoyo" | "llega" | "lista" | "tarde" | "fallida" | "extra" | "vuelve" | "base" | "nueva";
export interface Evento { t: number; tipo: TipoEv; k: number; s: number; ot: number }
export interface Escena { dia: number; cap: number; nominal: number; fin: number; moviles: Movil[]; ots: OtE[]; ev: Evento[]; viva: boolean }
export interface DatosDia {
  dia: number; cap: number; nominal: number; log: VisitaLog[]; disp: boolean[]; cr: { esp: number[]; sub: number[]; id: string[]; n: number };
  antes: OtRef[]; nuevas: OtRef[]; P: { mun: number[]; sub: number[]; vel: number[] };
}

function hacerTramo(pts: Pt[]): Tramo {
  const acum = [0]; for (let j = 1; j < pts.length; j++) acum.push(acum[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y));
  return { pts, acum, len: acum[acum.length - 1] };
}
/** Recorrido de `desde` a `hasta` por las calles (de la casilla `a` a la `b`), por el carril derecho. */
function tramo(c: Ciudad, desde: Pt, a: number, b: number, hasta: Pt): Tramo {
  const via = c.camino(a, b).map(centro), pts: Pt[] = [desde], u = (p: Pt, q: Pt) => ({ x: Math.sign(q.x - p.x), y: Math.sign(q.y - p.y) });
  for (let j = 0; j < via.length; j++) {
    const p = via[j], din = j > 0 ? u(via[j - 1], p) : j + 1 < via.length ? u(p, via[j + 1]) : null, dout = j + 1 < via.length ? u(p, via[j + 1]) : din;
    if (!din || !dout) { pts.push(p); continue }
    const igual = din.x === dout.x && din.y === dout.y, ox = -din.y + (igual ? 0 : -dout.y), oy = din.x + (igual ? 0 : dout.x);
    pts.push({ x: p.x + CARRIL * ox, y: p.y + CARRIL * oy });
  }
  pts.push(hasta); return hacerTramo(pts);
}
/** Punto y rumbo (en uno de los cuatro ejes) a la fracción f del tramo. */
export function en(tr: Tramo, f: number): { p: Pt; dir: Pt } {
  const d = Math.max(0, Math.min(1, f)) * tr.len, P = tr.pts; let j = 1;
  while (j < P.length - 1 && tr.acum[j] < d) j++;
  const a = P[j - 1], b = P[j], seg = tr.acum[j] - tr.acum[j - 1], g = seg > 0 ? (d - tr.acum[j - 1]) / seg : 1;
  return { p: { x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g }, dir: rumbo(tr, j) };
}
function rumbo(tr: Tramo, j: number): Pt {
  for (let i = j; i >= 1; i--) { const dx = tr.pts[i].x - tr.pts[i - 1].x, dy = tr.pts[i].y - tr.pts[i - 1].y; if (Math.abs(dx) + Math.abs(dy) > 1e-6) return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) } }
  return { x: 0, y: 1 };
}
/** Dónde se estaciona la camioneta frente al sitio; `slot` separa a las que coinciden en el mismo sitio. */
export function reposo(c: Ciudad, s: number, slot: number): Pt {
  const S = c.sitios[s], a = centro(S.acc), tx = Math.sign(S.x + 0.5 - a.x), ty = Math.sign(S.y + 0.5 - a.y), off = [0, 0.3, -0.3, 0.6, -0.6][slot % 5];
  return { x: a.x + tx * 0.3 + ty * off, y: a.y + ty * 0.3 + tx * off };
}

/** Línea de tiempo de una jornada: recorridos, estados de las OT y eventos, a partir del registro de visitas del motor. */
export function escenaDelDia(c: Ciudad, a: DatosDia): Escena {
  const { P, cr } = a, sitioOt = (i: number) => { const s = c.sitioDe(P.mun[i], P.sub[i]); if (s < 0) throw new Error(`OT ${i} sin sitio en el plano`); return s };
  const ots = new Map<number, OtE>(), vacia = (o: OtRef, ap: number, nueva: boolean): OtE => ({ id: o.id, i: o.i, s: sitioOt(o.i), dl: o.dl, ap, nueva, k: -1, llega: 0, sale: 0, fallo: false });
  for (const o of a.antes) ots.set(o.id, vacia(o, 0, false));
  const span = Math.max(60, a.nominal - 60);
  for (const o of a.nuevas) ots.set(o.id, vacia(o, 20 + azar(o.id, 5) * span, true));

  const ocup = c.bases.map(() => 0), moviles: Movil[] = [];
  for (let k = 0; k < cr.n; k++) { const b = c.bases[cr.sub[k]], puesto = b.puestos[ocup[cr.sub[k]]++ % b.puestos.length]; moviles.push({ k, id: cr.id[k], esp: cr.esp[k], sub: cr.sub[k], disp: a.disp.length ? !!a.disp[k] : true, puesto, paradas: [], vuelta: null, tv0: 0, tv1: 0 }) }

  /* puesto frente a cada sitio: el primero libre a la hora de llegada */
  const slot = new Map<VisitaLog, number>(), porSitio = new Map<number, VisitaLog[]>();
  for (const v of a.log) { const s = sitioOt(v.ot.i), l = porSitio.get(s); if (l) l.push(v); else porSitio.set(s, [v]) }
  for (const vs of porSitio.values()) {
    const libre: number[] = [];
    for (const v of [...vs].sort((x, y) => x.t + x.td - (y.t + y.td))) { let j = libre.findIndex(f => f <= v.t + v.td); if (j < 0) { j = libre.length; libre.push(0) } libre[j] = v.t + v.td + v.ts; slot.set(v, j) }
  }
  const porK = new Map<number, VisitaLog[]>(); for (const v of a.log) { const l = porK.get(v.k); if (l) l.push(v); else porK.set(v.k, [v]) }
  for (const m of moviles) {
    const vs = [...(porK.get(m.k) ?? [])].sort((x, y) => x.t - y.t); let desde = m.puesto, acc = c.bases[m.sub].acc, sumTd = 0, sumLen = 0;
    for (const v of vs) {
      const s = sitioOt(v.ot.i), S = c.sitios[s], sl = slot.get(v)!, dest = reposo(c, s, sl), tr = tramo(c, desde, acc, S.acc, dest), id = v.ot.id ?? v.ot.i;
      m.paradas.push({ ot: id, i: v.ot.i, s, t0: v.t, llega: v.t + v.td, sale: v.t + v.td + v.ts, fallo: v.fallo, apoyo: v.ayu, dl: v.ot.dl, km: v.td * P.vel[v.ot.i], slot: sl, dest, tr });
      sumTd += v.td; sumLen += tr.len; desde = dest; acc = S.acc;
      const o = ots.get(id) ?? (ots.set(id, vacia({ id, i: v.ot.i, dl: v.ot.dl }, 0, false)), ots.get(id)!);
      o.k = m.k; o.llega = v.t + v.td; o.sale = v.t + v.td + v.ts; o.fallo = v.fallo;
    }
    if (vs.length) {
      /* el regreso es ilustrativo (el motor no lo cuenta): al ritmo medio de los traslados de la cuadrilla */
      const tr = tramo(c, desde, acc, c.bases[m.sub].acc, m.puesto), ritmo = sumLen > 0 ? sumTd / sumLen : 4;
      m.vuelta = tr; m.tv0 = m.paradas[m.paradas.length - 1].sale; m.tv1 = m.tv0 + Math.min(180, Math.max(8, tr.len * ritmo));
    }
  }

  const ev: Evento[] = [];
  for (const m of moviles) {
    const ps = m.paradas; if (!ps.length) continue;
    ps.forEach((p, j) => {
      if (j === 0 || p.apoyo) ev.push({ t: p.t0, tipo: p.apoyo ? "apoyo" : "sale", k: m.k, s: p.s, ot: p.ot });
      ev.push({ t: p.llega, tipo: "llega", k: m.k, s: p.s, ot: p.ot });
      ev.push({ t: p.sale, tipo: p.fallo ? "fallida" : a.dia > p.dl ? "tarde" : "lista", k: m.k, s: p.s, ot: p.ot });
    });
    if (m.tv0 > a.nominal) ev.push({ t: Math.max(a.nominal, ps[0].t0), tipo: "extra", k: m.k, s: -1, ot: -1 });
    ev.push({ t: m.tv0, tipo: "vuelve", k: m.k, s: -1, ot: -1 }, { t: m.tv1, tipo: "base", k: m.k, s: -1, ot: -1 });
  }
  for (const o of ots.values()) if (o.nueva) ev.push({ t: o.ap, tipo: "nueva", k: -1, s: o.s, ot: o.id });
  const ORD: Record<TipoEv, number> = { lista: 0, tarde: 0, fallida: 0, vuelve: 1, base: 1, extra: 2, nueva: 3, apoyo: 4, sale: 4, llega: 5 };
  ev.sort((x, y) => x.t - y.t || ORD[x.tipo] - ORD[y.tipo]);
  const fin = Math.ceil(Math.max(a.nominal, ...moviles.map(m => m.tv1)) + 4);
  return { dia: a.dia, cap: a.cap, nominal: a.nominal, fin, moviles, ots: [...ots.values()], ev, viva: a.log.length > 0 };
}

export type EstadoMovil = "base" | "viaje" | "servicio" | "vuelta" | "fin" | "ausente";
export interface Pos { p: Pt; dir: Pt; e: EstadoMovil; j: number; f: number }
const QUIETO: Pt = { x: 0, y: 1 };
/** Dónde está y qué hace la cuadrilla en el minuto t de la jornada (0 = 06:30). */
export function posMovil(m: Movil, t: number): Pos {
  if (!m.disp) return { p: m.puesto, dir: QUIETO, e: "ausente", j: -1, f: 0 };
  const ps = m.paradas; if (!ps.length || t < ps[0].t0) return { p: m.puesto, dir: QUIETO, e: "base", j: -1, f: 0 };
  for (let j = 0; j < ps.length; j++) {
    const p = ps[j];
    if (t < p.llega) { const f = (t - p.t0) / Math.max(p.llega - p.t0, 1e-6), q = en(p.tr, f); return { p: q.p, dir: q.dir, e: "viaje", j, f } }
    if (t < p.sale) return { p: p.dest, dir: en(p.tr, 1).dir, e: "servicio", j, f: (t - p.llega) / Math.max(p.sale - p.llega, 1e-6) };
  }
  if (m.vuelta && t < m.tv1) { const f = (t - m.tv0) / Math.max(m.tv1 - m.tv0, 1e-6), q = en(m.vuelta, f); return { p: q.p, dir: q.dir, e: "vuelta", j: ps.length, f } }
  return { p: m.puesto, dir: QUIETO, e: "fin", j: ps.length, f: 1 };
}

/** Conteos de la ciudad en el minuto t. Al cierre coinciden con el día del motor (terminadas, tarde, fallidas, apoyos). */
export function estadoEn(esc: Escena, t: number) {
  const r = { base: 0, viaje: 0, servicio: 0, vuelta: 0, fin: 0, ausente: 0, extra: 0, pend: 0, atendidas: 0, tarde: 0, fallidas: 0, nuevas: 0, apoyos: 0, km: 0 };
  for (const m of esc.moviles) {
    const q = posMovil(m, t); r[q.e]++; if ((q.e === "viaje" || q.e === "servicio") && t > esc.nominal) r.extra++;
    for (const p of m.paradas) {
      r.km += t >= p.llega ? p.km : t > p.t0 ? p.km * (t - p.t0) / (p.llega - p.t0) : 0;
      if (t >= p.sale) { if (p.fallo) r.fallidas++; else { r.atendidas++; if (esc.dia > p.dl) r.tarde++ } }
      if (p.apoyo && t >= p.t0) r.apoyos++;
    }
  }
  for (const o of esc.ots) { if (o.ap > t) continue; if (o.nueva) r.nuevas++; if (!(o.k >= 0 && !o.fallo && t >= o.sale)) r.pend++ }
  return r;
}
export type Resumen = ReturnType<typeof estadoEn>;

/** Estado de vencimiento frente al día de la escena: 0 en plazo, 1 por vencer (≤ 2 días), 2 vencida. */
export const urgencia = (dl: number, dia: number) => { const d = dl - dia; return d < 0 ? 2 : d <= 2 ? 1 : 0 };
export interface Pin { n: number; peor: number; aten: number }
/** OT pendientes por sitio en el minuto t, con la peor urgencia y el avance de la que se esté atendiendo (−1 si ninguna). */
export function pinsEn(esc: Escena, nSitios: number, t: number): Pin[] {
  const out: Pin[] = Array.from({ length: nSitios }, () => ({ n: 0, peor: -1, aten: -1 }));
  for (const o of esc.ots) {
    if (o.ap > t || o.s < 0 || (o.k >= 0 && !o.fallo && t >= o.sale)) continue;
    const p = out[o.s]; p.n++; p.peor = Math.max(p.peor, urgencia(o.dl, esc.dia));
    if (o.k >= 0 && t >= o.llega && t < o.sale) p.aten = Math.max(p.aten, (t - o.llega) / Math.max(o.sale - o.llega, 1e-6));
  }
  return out;
}
/** Cuántos eventos ocurrieron hasta el minuto t (búsqueda binaria). */
export function eventosHasta(ev: Evento[], t: number) { let lo = 0, hi = ev.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].t <= t) lo = m + 1; else hi = m } return lo }
