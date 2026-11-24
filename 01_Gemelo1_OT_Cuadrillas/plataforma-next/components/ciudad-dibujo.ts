/** Dibujo de la «Ciudad en vivo» en un canvas 2D con proyección isométrica 2:1 (solo cliente).
 *  Orden: suelo (lotes, calles, río) → ruta seleccionada → objetos ordenados por profundidad (edificios, árboles,
 *  vehículos, personas) → marcadores de OT, nombres y burbujas. Todo se dibuja con primitivas, sin imágenes. */
import { LADO, LOTE, PASO, PUENTE, RIO, azar, centro, en, esVia, idx, posMovil, type Ciudad, type Escena, type Lote, type Movil, type Pin, type Pt, type Tramo } from "@/lib/ciudad";

/** Color de cada especialidad (camioneta y chaleco), en el orden de D.esps: conexiones, infraestructura, medida especial, redes. */
export const ESP_COL = ["#E07B24", "#2F7BD8", "#8A5CD6", "#169C9C"];
/** Marcador de OT: en plazo, por vencer (≤ 2 días), vencida. */
export const EST_COL = ["#2E9E5B", "#E2A31B", "#D9463B"];
export const ATENCION = "#2F7BD8";

export interface Cam { cx: number; cy: number; z: number; W: number; H: number }
export type Sel = { tipo: "movil" | "sitio" | "base"; id: number } | null;
export interface Hit { tipo: "movil" | "sitio" | "base"; id: number; x0: number; y0: number; x1: number; y1: number }
export interface Fx { tipo: "burbuja" | "ok" | "no" | "ping"; texto: string; k: number; p: Pt; h: number; t0: number; dur: number; punto: string }
export interface Agente { a: number; b: number; f: number; vel: number; col: string; lado: number; ped: boolean; fase: number; piel: number }
export interface Vista {
  sel: Sel; hov: Sel; trafico: boolean; nombres: boolean; ms: number; reducir: boolean; fondo: string; pins: Pin[];
  nombreSitio: (s: number) => string; nombreSub: (s: number) => string;
}

const PASTO = ["#8DBA6A", "#97C06C", "#86B56F", "#A2BF68", "#93BB72"], PLAZA = "#CDD1CA";
const TORRE = ["#A9B4BE", "#C3C8CC", "#8E9BA8", "#BDB2A4", "#9FB0A3"], SITIO_M = ["#D9C3A5", "#C98F6B", "#E3D3B8", "#B7C9D9", "#D6B48C"];
const SITIO_R = ["#F0DDB4", "#E7C2A8", "#CFE0E6", "#E9D08E", "#D8E2C4"], CASA = ["#F1E3C6", "#E9C9B5", "#D6E3EA", "#F3D7A1", "#E4E9D3"], TEJA = ["#B5523B", "#9C4A35", "#7A5A44", "#5F7686"];
const AUTOS = ["#C94C4C", "#3C6FB0", "#E8E4DA", "#2F3A44", "#7FA05A", "#D9A441", "#8C8F94", "#5B4E8C"], ROPA = ["#C2554A", "#3F7CC0", "#E0B43C", "#5E9E6E", "#8A63B8", "#D77FA1", "#4B5A68", "#E58B3A"];
const PIEL = ["#F1C9A5", "#E9B48A", "#C68B5E", "#8D5A3B"];

/* ---------- color ---------- */
const cacheC = new Map<string, string>();
/** Aclara (f > 1) u oscurece (f < 1) un color y le aplica la luz de la hora (de noche baja y tira a azul). */
function tono(hex: string, f: number, luz: number) {
  const k = hex + "|" + f + "|" + luz, hit = cacheC.get(k); if (hit) return hit;
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f > 1) { const a = f - 1; r += (255 - r) * a; g += (255 - g) * a; b += (255 - b) * a } else { r *= f; g *= f; b *= f }
  r *= luz; g *= luz; b *= Math.min(1, luz + (1 - luz) * 0.45);
  const c = `rgb(${r | 0},${g | 0},${b | 0})`; cacheC.set(k, c); return c;
}
/** Luz según la hora del turno (t en minutos desde las 06:30): amanece, día pleno y anochece después de las 17:00. */
export function luzDe(t: number) {
  const h = 6.5 + t / 60, l = h < 7.5 ? 0.86 + 0.14 * (h - 6.5) : h <= 17 ? 1 : h <= 19 ? 1 - 0.2 * (h - 17) : 0.6;
  return Math.round(l * 20) / 20;
}

/* ---------- tráfico y peatones de fondo (decorativos) ---------- */
function siguiente(c: Ciudad, a: number, prev: number, r: number) {
  const x = a % LADO, y = (a / LADO) | 0, op: number[] = [];
  for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (nx < 0 || ny < 0 || nx >= LADO || ny >= LADO) continue; const n = idx(nx, ny); if (n !== prev && esVia(c.tipo[n])) op.push(n) }
  if (!op.length) return prev;
  const recto = prev >= 0 ? a + (a - prev) : -1; if (op.includes(recto) && r < 0.65) return recto;
  return op[Math.floor(r * 997) % op.length];
}
export function crearAgentes(c: Ciudad, nAutos: number, nGente: number): Agente[] {
  const V: number[] = []; for (let t = 0; t < c.tipo.length; t++) if (esVia(c.tipo[t])) V.push(t);
  return Array.from({ length: nAutos + nGente }, (_, i) => {
    const ped = i >= nAutos, a = V[Math.floor(azar(i, 11) * V.length)];
    return { a, b: siguiente(c, a, -1, azar(i, 12)), f: azar(i, 13), vel: ped ? 0.22 + 0.14 * azar(i, 14) : 0.8 + 0.6 * azar(i, 14), col: (ped ? ROPA : AUTOS)[Math.floor(azar(i, 15) * 8)],
      lado: ped ? (azar(i, 16) < 0.5 ? 0.41 : -0.41) : 0.17, ped, fase: azar(i, 17) * 6, piel: Math.floor(azar(i, 18) * PIEL.length) };
  });
}
export function moverAgentes(c: Ciudad, ag: Agente[], dt: number) {
  for (const g of ag) { g.f += g.vel * dt; g.fase += dt * 9; while (g.f >= 1) { g.f -= 1; const p = g.a; g.a = g.b; g.b = siguiente(c, g.b, p, Math.random()) } }
}
function posAgente(g: Agente) {
  const A = centro(g.a), B = centro(g.b), dx = Math.sign(B.x - A.x), dy = Math.sign(B.y - A.y);
  return { p: { x: A.x + (B.x - A.x) * g.f - dy * g.lado, y: A.y + (B.y - A.y) * g.f + dx * g.lado }, dir: { x: dx, y: dy } };
}

/** Dónde trabajan los dos operarios de una parada: a lado y lado de la camioneta, frente al edificio. */
function puestosTrabajo(c: Ciudad, m: Movil, j: number): Pt[] {
  const p = m.paradas[j], S = c.sitios[p.s], a = centro(S.acc), tx = Math.sign(S.x + 0.5 - a.x), ty = Math.sign(S.y + 0.5 - a.y), off = [0, 0.3, -0.3, 0.6, -0.6][p.slot % 5];
  const b = { x: a.x + tx * 0.52 + ty * off, y: a.y + ty * 0.52 + tx * off };
  return [{ x: b.x + ty * 0.27, y: b.y + tx * 0.27 }, { x: b.x - ty * 0.27, y: b.y - tx * 0.27 }];
}

/* =========================================================================================================== */
export function dibujar(ctx: CanvasRenderingContext2D, c: Ciudad, esc: Escena, t: number, cam: Cam, v: Vista, amb: Agente[], fx: Fx[], hits: Hit[]) {
  const { W, H, z } = cam, TW = 64 * z, TH = 32 * z, ox = W / 2 - (cam.cx - cam.cy) * TW / 2, oy = H / 2 - (cam.cx + cam.cy) * TH / 2;
  const luz = luzDe(t), T = (hex: string, f = 1) => tono(hex, f, luz), ms = v.ms, det = TW >= 30;
  const X = (x: number, y: number) => ox + (x - y) * TW / 2, Y = (x: number, y: number, h = 0) => oy + (x + y) * TH / 2 - h * TH;
  hits.length = 0;
  ctx.fillStyle = v.fondo; ctx.fillRect(0, 0, W, H); ctx.lineJoin = "round"; ctx.lineCap = "round";

  /* ---------- primitivas ---------- */
  const quad = (ax: number, ay: number, ah: number, bx: number, by: number, bh: number, cx: number, cy: number, ch: number, dx: number, dy: number, dh: number, fill: string, stroke?: string) => {
    ctx.beginPath(); ctx.moveTo(X(ax, ay), Y(ax, ay, ah)); ctx.lineTo(X(bx, by), Y(bx, by, bh)); ctx.lineTo(X(cx, cy), Y(cx, cy, ch)); ctx.lineTo(X(dx, dy), Y(dx, dy, dh)); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke() }
  };
  const tri = (ax: number, ay: number, ah: number, bx: number, by: number, bh: number, cx: number, cy: number, ch: number, fill: string, stroke?: string) => {
    ctx.beginPath(); ctx.moveTo(X(ax, ay), Y(ax, ay, ah)); ctx.lineTo(X(bx, by), Y(bx, by, bh)); ctx.lineTo(X(cx, cy), Y(cx, cy, ch)); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke() }
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, h: number, fill: string, stroke?: string) => quad(x0, y0, h, x1, y0, h, x1, y1, h, x0, y1, h, fill, stroke);
  /** Caja con caras izquierda (mira a +y), derecha (mira a +x) y techo, con la luz desde arriba a la izquierda. */
  const caja = (x0: number, y0: number, x1: number, y1: number, h0: number, h1: number, col: string, borde = true) => {
    const lin = borde ? T(col, 0.55) : undefined;
    quad(x0, y1, h0, x1, y1, h0, x1, y1, h1, x0, y1, h1, T(col, 1), lin);
    quad(x1, y1, h0, x1, y0, h0, x1, y0, h1, x1, y1, h1, T(col, 0.78), lin);
    quad(x0, y0, h1, x1, y0, h1, x1, y1, h1, x0, y1, h1, T(col, 1.16), lin);
  };
  const linea = (x0: number, y0: number, x1: number, y1: number, h: number, col: string, w = 1) => { ctx.beginPath(); ctx.moveTo(X(x0, y0), Y(x0, y0, h)); ctx.lineTo(X(x1, y1), Y(x1, y1, h)); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke() };
  const circulo = (x: number, y: number, r: number, fill: string, stroke?: string, w = 1) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke() } };
  const elipse = (x: number, y: number, rx: number, ry: number, fill: string) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill() };
  const texto = (s: string, x: number, y: number, font: string, fill: string, halo = "rgba(255,255,255,.92)") => {
    ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(s, x, y); ctx.fillStyle = fill; ctx.fillText(s, x, y);
  };
  const pastilla = (s: string, x: number, y: number, bg: string, fg: string, font = "600 10.5px system-ui, sans-serif") => {
    ctx.font = font; const w = ctx.measureText(s).width + 12, h = 17;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8.5); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s, x, y + 0.5);
  };
  const enVista = (x: number, y: number, h = 0) => { const sx = X(x, y), sy = Y(x, y); return sx > -TW && sx < W + TW && sy > -TH * 2 && sy - h * TH < H + TH * 2 };

  /* ---------- suelo ---------- */
  const G = 0.6;   // grosor del tablero
  quad(0, LADO, 0, LADO, LADO, 0, LADO, LADO, -G, 0, LADO, -G, T("#7B5B3E"), T("#5A4230"));
  quad(LADO, LADO, 0, LADO, 0, 0, LADO, 0, -G, LADO, LADO, -G, T("#62492F"), T("#4A3625"));
  const agua = (x: number, y: number) => {
    rect(x, y, x + 1, y + 1, 0, T("#4C93CC"));
    if (det) { const w = ((ms / 2600 + x * 0.37) % 1) * 0.5; linea(x + 0.1 + w, y + 0.3, x + 0.35 + w, y + 0.3, 0, T("#8CC0E6"), 1.2); linea(x + 0.55 - w * 0.6, y + 0.68, x + 0.8 - w * 0.6, y + 0.68, 0, T("#8CC0E6"), 1.2) }
  };
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    if (!enVista(x + 0.5, y + 0.5)) continue;
    const ti = idx(x, y), tp = c.tipo[ti];
    if (tp === LOTE) {
      const l = c.lotes[c.loteEn[ti]], base = l.d === c.metro ? PLAZA : PASTO[l.d % PASTO.length];
      if (l.uso === "patio") { rect(x, y, x + 1, y + 1, 0, T("#6E747B"), T("#5F656B")); if (det) { linea(x + 0.5, y + 0.06, x + 0.5, y + 0.94, 0, T("#E6E6E0")); linea(x + 0.06, y + 0.5, x + 0.94, y + 0.5, 0, T("#E6E6E0")) } }
      else if (l.uso === "parque") rect(x, y, x + 1, y + 1, 0, T("#78B257"), det ? T("#6AA24B") : undefined);
      else if (l.uso === "campo") { const col = l.v < 0.5 ? "#C8B66A" : "#A9BE5F"; rect(x, y, x + 1, y + 1, 0, T(col), det ? T(col, 0.85) : undefined); if (det) for (const f of [0.25, 0.5, 0.75]) linea(x + 0.08, y + f, x + 0.92, y + f, 0, T(col, 0.82), 1.2) }
      else rect(x, y, x + 1, y + 1, 0, T(base, (x + y) % 2 ? 1 : 0.965), det ? T(base, 0.9) : undefined);
    } else if (tp === RIO) agua(x, y);
    else {
      const vx = x % PASO === 0, vy = y % PASO === 0, asf = T("#5E656D");
      if (tp === PUENTE) { agua(x, y); rect(x + 0.08, y, x + 0.92, y + 1, 0, T("#7D8389"), T("#C9CDD1")); continue }
      rect(x, y, x + 1, y + 1, 0, T("#B9BCB4"));
      if (vx) rect(x + 0.12, y, x + 0.88, y + 1, 0, asf);
      if (vy) rect(x, y + 0.12, x + 1, y + 0.88, 0, asf);
      if (det && vx !== vy) { ctx.setLineDash([TW * 0.09, TW * 0.09]); if (vx) linea(x + 0.5, y, x + 0.5, y + 1, 0, T("#E9E3C8")); else linea(x, y + 0.5, x + 1, y + 0.5, 0, T("#E9E3C8")); ctx.setLineDash([]) }
    }
  }
  /* resalte del lote seleccionado o bajo el cursor */
  const marcoLote = (x: number, y: number, col: string) => { ctx.setLineDash([]); quad(x, y, 0, x + 1, y, 0, x + 1, y + 1, 0, x, y + 1, 0, "rgba(0,0,0,0)", col); ctx.lineWidth = 1 };
  for (const s of [v.hov, v.sel]) {
    if (!s) continue;
    if (s.tipo === "sitio") { const S = c.sitios[s.id]; if (S) { ctx.lineWidth = 2; marcoLote(S.x, S.y, s === v.sel ? "#C8641A" : "#FFFFFF") } }
    if (s.tipo === "base") { const B = c.bases[s.id]; if (B) marcoLote(B.x, B.y, s === v.sel ? "#C8641A" : "#FFFFFF") }
  }

  /* ---------- ruta de la cuadrilla seleccionada ---------- */
  const selM = v.sel?.tipo === "movil" ? esc.moviles[v.sel.id] : undefined;
  if (selM) {
    const q = posMovil(selM, t), trs: { tr: Tramo; f: number; vuelta: boolean }[] = [];
    if (q.e === "base" || q.e === "viaje" || q.e === "servicio") selM.paradas.forEach((p, j) => { if (j > q.j || (j === q.j && q.e === "viaje")) trs.push({ tr: p.tr, f: j === q.j ? q.f : 0, vuelta: false }) });
    if (selM.vuelta && q.e !== "fin" && q.e !== "ausente") trs.push({ tr: selM.vuelta, f: q.e === "vuelta" ? q.f : 0, vuelta: true });
    ctx.lineWidth = Math.max(2, 3 * z);
    for (const { tr, f, vuelta } of trs) {
      const a = en(tr, f).p, d = f * tr.len; ctx.beginPath(); ctx.moveTo(X(a.x, a.y), Y(a.x, a.y));
      tr.pts.forEach((p, j) => { if (tr.acum[j] > d) ctx.lineTo(X(p.x, p.y), Y(p.x, p.y)) });
      ctx.setLineDash(vuelta ? [3, 5] : [8, 5]); ctx.strokeStyle = vuelta ? "rgba(40,48,56,.55)" : ESP_COL[selM.esp]; ctx.stroke();
    }
    ctx.setLineDash([]);
    selM.paradas.forEach((p, j) => { if (q.e === "base" || ((q.e === "viaje" || q.e === "servicio") && j >= q.j)) { const sx = X(p.dest.x, p.dest.y), sy = Y(p.dest.x, p.dest.y); circulo(sx, sy, 8, "#FFFFFF", ESP_COL[selM.esp], 2); texto(String(j + 1), sx, sy + 0.5, "700 9.5px system-ui, sans-serif", "#1E2830", "rgba(0,0,0,0)") } });
  }

  /* ---------- objetos ordenados por profundidad ---------- */
  const sp: [number, () => void][] = [], etiquetas: (() => void)[] = [], qs = esc.moviles.map(m => posMovil(m, t));
  const fuera = new Set(esc.moviles.filter((m, i) => qs[i].e === "viaje" || qs[i].e === "servicio" || qs[i].e === "vuelta").map(m => m.sub));   // bases con cuadrillas en la calle: baliza encendida

  const ventanas = (x0: number, y0: number, x1: number, y1: number, h0: number, h1: number, pisos: number, cols: number, seed: number) => {
    if (!det) return; const ph = (h1 - h0) / pisos;
    for (let f = 0; f < pisos; f++) for (let k = 0; k < cols; k++) {
      const lit = luz < 0.9 && azar(seed, f, k) < 0.6, u0 = (k + 0.24) / cols, u1 = (k + 0.76) / cols, a = h0 + ph * (f + 0.3), b = h0 + ph * (f + 0.78);
      const lx0 = x0 + (x1 - x0) * u0, lx1 = x0 + (x1 - x0) * u1, ry0 = y1 + (y0 - y1) * u0, ry1 = y1 + (y0 - y1) * u1;
      quad(lx0, y1, a, lx1, y1, a, lx1, y1, b, lx0, y1, b, lit ? "#FFD978" : T("#D3E3EC"));
      quad(x1, ry0, a, x1, ry1, a, x1, ry1, b, x1, ry0, b, lit ? "#F2C960" : T("#AFC4D2"));
    }
  };
  const tejado = (x0: number, y0: number, x1: number, y1: number, h: number, r: number, col: string, pared: string, alongX: boolean) => {
    const e = 0.04; x0 -= e; y0 -= e; x1 += e; y1 += e;
    if (alongX) { const ym = (y0 + y1) / 2;
      quad(x0, y0, h, x1, y0, h, x1, ym, h + r, x0, ym, h + r, T(col, 1.12), T(col, 0.6));
      tri(x1 - e, y0 + e, h, x1 - e, y1 - e, h, x1 - e, ym, h + r, T(pared, 0.78), T(pared, 0.55));
      quad(x0, y1, h, x1, y1, h, x1, ym, h + r, x0, ym, h + r, T(col), T(col, 0.6));
    } else { const xm = (x0 + x1) / 2;
      quad(x0, y0, h, x0, y1, h, xm, y1, h + r, xm, y0, h + r, T(col, 1.12), T(col, 0.6));
      tri(x0 + e, y1 - e, h, x1 - e, y1 - e, h, xm, y1 - e, h + r, T(pared), T(pared, 0.55));
      quad(x1, y0, h, x1, y1, h, xm, y1, h + r, xm, y0, h + r, T(col, 0.85), T(col, 0.55));
    }
  };
  const puerta = (x0: number, x1: number, y1: number, alto: number, col: string) => quad(x0, y1, 0, x1, y1, 0, x1, y1, alto, x0, y1, alto, T(col), T(col, 0.6));
  const letrero = (x0: number, x1: number, y1: number, h: number) => {
    caja(x0 + 0.14, y1 - 0.08, x1 - 0.14, y1 - 0.03, h, h + 0.22, "#F7F5EF");
    quad(x0 + 0.18, y1 - 0.03, h + 0.07, x1 - 0.18, y1 - 0.03, h + 0.07, x1 - 0.18, y1 - 0.03, h + 0.15, x0 + 0.18, y1 - 0.03, h + 0.15, T("#C8641A"));
  };
  const edificio = (l: Lote) => {
    const m = l.uso === "base" ? 0.06 : 0.12, x0 = l.x + m, y0 = l.y + m, x1 = l.x + 1 - m, y1 = l.y + 1 - m, h = l.h, pal = (a: string[]) => a[Math.floor(l.v * 997) % a.length];
    if (l.uso === "torre") {
      caja(x0, y0, x1, y1, 0, h, pal(TORRE)); ventanas(x0, y0, x1, y1, 0.08, h - 0.08, Math.max(1, Math.round(h / 0.38)), 3, l.x * 31 + l.y);
      if (det) caja(x0 + 0.22, y0 + 0.22, x0 + 0.42, y0 + 0.42, h, h + 0.14, "#8A939B");
    } else if (l.uso === "casa") {
      const p = pal(CASA), a = l.v < 0.5; caja(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 0, h, p);
      if (det) { puerta(x0 + 0.3, x0 + 0.44, y1 - 0.05, 0.42, "#7A5236"); ventanas(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 0.12, h - 0.05, 1, 2, l.x * 17 + l.y) }
      tejado(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, h, 0.38, pal(TEJA), p, a);
    } else if (l.uso === "sitio") {
      if (l.d === c.metro) {
        const col = pal(SITIO_M); caja(x0, y0, x1, y1, 0, h, col); ventanas(x0, y0, x1, y1, 0.1, h - 0.22, Math.max(1, Math.round(h / 0.36)), 3, l.x * 13 + l.y);
        caja(x0, y0, x1, y1, h - 0.16, h, "#33414E"); letrero(x0, x1, y1, h);
      } else {
        const col = pal(SITIO_R); caja(x0, y0, x1, y1, 0, h, col);
        ventanas(x0, y0, x1, y1, 0.48, h - 0.1, Math.max(1, Math.round((h - 0.4) / 0.42)), 2, l.x * 7 + l.y);
        if (det) { puerta(x0 + 0.3, x0 + 0.5, y1, 0.36, "#5B4636"); quad(x0 + 0.06, y1, 0.46, x1 - 0.06, y1, 0.46, x1 - 0.06, y1 + 0.1, 0.38, x0 + 0.06, y1 + 0.1, 0.38, T("#C8641A"), T("#9A4A12")) }
        caja(x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, h + 0.06, col); letrero(x0, x1, y1, h + 0.06);
      }
    } else if (l.uso === "base") {
      caja(x0, y0, x1, y1, 0, h, "#DCE1E5");
      puerta(x0 + 0.14, x1 - 0.14, y1, 0.6, "#4E565E");
      if (det) for (const f of [0.15, 0.3, 0.45]) linea(x0 + 0.14, y1, x1 - 0.14, y1, f, T("#6C757E"));
      quad(x0, y1, h - 0.16, x1, y1, h - 0.16, x1, y1, h - 0.05, x0, y1, h - 0.05, T("#C8641A"));
      quad(x1, y1, h - 0.16, x1, y0, h - 0.16, x1, y0, h - 0.05, x1, y1, h - 0.05, T("#A9531A"));
      const on = fuera.has(l.d) && Math.floor(ms / 400) % 2 === 0; caja(x0 + 0.42, y0 + 0.42, x0 + 0.56, y0 + 0.56, h, h + 0.1, on ? "#FFB020" : "#9A8F7A", false);
    }
  };
  const arbol = (px: number, py: number, s: number) => {
    const sx = X(px, py), sy = Y(px, py); elipse(sx, sy, TW * 0.13 * s, TH * 0.13 * s, "rgba(0,0,0,.16)");
    ctx.fillStyle = T("#7A5635"); ctx.fillRect(sx - TW * 0.018, sy - TH * 0.6 * s, TW * 0.036, TH * 0.6 * s);
    circulo(sx, sy - TH * 0.85 * s, TW * 0.15 * s, T("#3F8A3F"), T("#2C6A2E")); circulo(sx - TW * 0.045 * s, sy - TH * 0.97 * s, TW * 0.075 * s, T("#5BAA4E"));
  };
  const vidrio = (x0: number, y0: number, x1: number, y1: number) => {
    quad(x0 + 0.02, y1, 0.18, x1 - 0.02, y1, 0.18, x1 - 0.02, y1, 0.27, x0 + 0.02, y1, 0.27, T("#36475A"));
    quad(x1, y1 - 0.02, 0.18, x1, y0 + 0.02, 0.18, x1, y0 + 0.02, 0.27, x1, y1 - 0.02, 0.27, T("#2C3A4A"));
  };
  const vehiculo = (p: Pt, dir: Pt, col: string, cuad: boolean, luces: boolean) => {
    const L2 = cuad ? 0.3 : 0.21, W2 = cuad ? 0.16 : 0.12, ax = dir.x !== 0, hx = ax ? L2 : W2, hy = ax ? W2 : L2, x0 = p.x - hx, x1 = p.x + hx, y0 = p.y - hy, y1 = p.y + hy;
    rect(x0 - 0.02, y0 - 0.02, x1 + 0.05, y1 + 0.05, 0, "rgba(0,0,0,.2)"); caja(x0, y0, x1, y1, 0, 0.05, "#2B3036", false);
    if (!cuad) { caja(x0, y0, x1, y1, 0.05, 0.15, col); caja(x0 + (ax ? 0.07 : 0.02), y0 + (ax ? 0.02 : 0.07), x1 - (ax ? 0.05 : 0.02), y1 - (ax ? 0.02 : 0.05), 0.15, 0.25, "#3D4B58"); return }
    const cl = 0.21; let cab: number[], car: number[];
    if (dir.x > 0) { cab = [x1 - cl, y0, x1, y1]; car = [x0, y0, x1 - cl - 0.02, y1] } else if (dir.x < 0) { cab = [x0, y0, x0 + cl, y1]; car = [x0 + cl + 0.02, y0, x1, y1] }
    else if (dir.y > 0) { cab = [x0, y1 - cl, x1, y1]; car = [x0, y0, x1, y1 - cl - 0.02] } else { cab = [x0, y0, x1, y0 + cl]; car = [x0, y0 + cl + 0.02, x1, y1] }
    const dCab = () => { caja(cab[0], cab[1], cab[2], cab[3], 0.05, 0.3, "#F3F2EE"); vidrio(cab[0], cab[1], cab[2], cab[3]) };
    const dCar = () => { caja(car[0], car[1], car[2], car[3], 0.05, 0.4, col); quad(car[0], car[3], 0.16, car[2], car[3], 0.16, car[2], car[3], 0.2, car[0], car[3], 0.2, T("#F4F1E6")); quad(car[2], car[3], 0.16, car[2], car[1], 0.16, car[2], car[1], 0.2, car[2], car[3], 0.2, T("#DEDAD0")) };
    if (cab[0] + cab[1] < car[0] + car[1]) { dCab(); dCar() } else { dCar(); dCab() }
    const mx = (cab[0] + cab[2]) / 2, my = (cab[1] + cab[3]) / 2, on = luces && Math.floor(ms / 300) % 2 === 0;
    caja(mx - 0.06, my - 0.04, mx + 0.06, my + 0.04, 0.3, 0.35, on ? "#FFB020" : luces ? "#B57B10" : "#8C8F94", false);
  };
  const persona = (p: Pt, ropa: string, casco: string | null, piel: string, fase: number, modo: "quieto" | "camina" | "trabaja") => {
    const sx = X(p.x, p.y), sy = Y(p.x, p.y), u = Math.max(9, TH * 1.0), s = modo === "camina" ? Math.sin(fase) * u * 0.06 : 0;
    elipse(sx, sy, u * 0.17, u * 0.07, "rgba(0,0,0,.2)");
    ctx.fillStyle = T("#34404D"); ctx.fillRect(sx - u * 0.1, sy - u * 0.34, u * 0.085, u * 0.34 - Math.max(0, s)); ctx.fillRect(sx + u * 0.015, sy - u * 0.34, u * 0.085, u * 0.34 - Math.max(0, -s));
    ctx.beginPath(); ctx.roundRect(sx - u * 0.14, sy - u * 0.66, u * 0.28, u * 0.36, u * 0.06); ctx.fillStyle = T(ropa); ctx.fill(); ctx.strokeStyle = T(ropa, 0.55); ctx.lineWidth = 1; ctx.stroke();
    if (casco) { ctx.fillStyle = T("#F4F1E6"); ctx.fillRect(sx - u * 0.14, sy - u * 0.51, u * 0.28, u * 0.045) }
    ctx.fillStyle = T(ropa, 0.85);
    if (modo === "trabaja") {
      const g = v.reducir ? 0 : Math.sin(fase * 1.7) * u * 0.07; ctx.fillRect(sx - u * 0.21, sy - u * 0.62, u * 0.07, u * 0.27); ctx.fillRect(sx + u * 0.14, sy - u * 0.9 + g, u * 0.07, u * 0.3);
      ctx.fillStyle = T("#8E959C"); ctx.fillRect(sx + u * 0.1, sy - u * 0.95 + g, u * 0.17, u * 0.055);
      if (!v.reducir && det) for (let i = 0; i < 3; i++) if (azar(Math.floor(ms / 90), i, Math.round(p.x * 50)) < 0.5) { ctx.fillStyle = "#FFD24A"; ctx.fillRect(sx + u * (0.22 + 0.12 * azar(i, Math.floor(ms / 90))), sy - u * (0.95 + 0.15 * azar(Math.floor(ms / 90), i)), 2, 2) }
    } else { ctx.fillRect(sx - u * 0.21, sy - u * 0.62 + s * 0.5, u * 0.07, u * 0.27); ctx.fillRect(sx + u * 0.14, sy - u * 0.62 - s * 0.5, u * 0.07, u * 0.27) }
    circulo(sx, sy - u * 0.82, u * 0.15, T(piel), T(piel, 0.7));
    if (casco) { ctx.beginPath(); ctx.arc(sx, sy - u * 0.86, u * 0.165, Math.PI, 0); ctx.closePath(); ctx.fillStyle = T(casco); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.stroke(); ctx.fillStyle = T(casco, 0.85); ctx.fillRect(sx - u * 0.2, sy - u * 0.87, u * 0.4, u * 0.035) }
    else { ctx.beginPath(); ctx.arc(sx, sy - u * 0.86, u * 0.155, Math.PI * 1.05, Math.PI * 1.95); ctx.fillStyle = T("#3A2A22"); ctx.fill() }
  };

  /* edificios, árboles y bases */
  for (const l of c.lotes) {
    if (!enVista(l.x + 0.5, l.y + 0.5, l.h + 1)) continue;
    if (l.uso === "parque") { const n = 1 + Math.floor(l.v * 3); [[0.3, 0.32], [0.7, 0.62], [0.34, 0.76]].slice(0, n).forEach(([a, b], i) => { const px = l.x + a, py = l.y + b; sp.push([px + py, () => arbol(px, py, 0.85 + 0.3 * azar(l.x, l.y, i))]) }); continue }
    if (l.uso === "campo" || l.uso === "patio") continue;
    sp.push([l.x + l.y + 1, () => {
      edificio(l);
      const tipo = l.uso === "sitio" ? "sitio" : l.uso === "base" ? "base" : null; if (!tipo) return;
      const id = tipo === "sitio" ? l.s : c.bases.findIndex(b => b.x === l.x && b.y === l.y);
      hits.push({ tipo, id, x0: X(l.x, l.y + 1), y0: Y(l.x, l.y, l.h + 0.4), x1: X(l.x + 1, l.y), y1: Y(l.x + 1, l.y + 1) });
    }]);
  }

  /* cuadrillas: camioneta y dos operarios */
  for (const m of esc.moviles) {
    const q = qs[m.k], col = m.disp ? ESP_COL[m.esp] : "#9AA0A6", esSel = v.sel?.tipo === "movil" && v.sel.id === m.k, esHov = v.hov?.tipo === "movil" && v.hov.id === m.k;
    if (!enVista(q.p.x, q.p.y, 1)) continue;
    const enMarcha = q.e === "viaje" || q.e === "vuelta" || q.e === "servicio", extra = (q.e === "viaje" || q.e === "servicio") && t > esc.nominal;
    sp.push([q.p.x + q.p.y, () => {
      const sx = X(q.p.x, q.p.y), sy = Y(q.p.x, q.p.y);
      if (esSel || esHov) { ctx.beginPath(); ctx.ellipse(sx, sy, TW * 0.36 + (esSel && !v.reducir ? Math.sin(ms / 200) * 2 : 0), TH * 0.36, 0, 0, Math.PI * 2); ctx.strokeStyle = esSel ? "#C8641A" : "#FFFFFF"; ctx.lineWidth = 2.5; ctx.stroke() }
      vehiculo(q.p, q.dir, col, true, enMarcha);
      hits.push({ tipo: "movil", id: m.k, x0: sx - TW * 0.32, y0: sy - TH * 0.95, x1: sx + TW * 0.32, y1: sy + TH * 0.35 });
      if (esSel || esHov || z >= 1.5 || extra) etiquetas.push(() => {
        const ty = sy - TH * 0.6 - 14;
        if (esSel || esHov || z >= 1.5) pastilla(m.id, sx, ty, ESP_COL[m.esp], "#FFFFFF");
        if (extra) { const bx = sx + (esSel || esHov || z >= 1.5 ? 34 : 0), by = ty; circulo(bx, by, 7, "#D9463B", "#FFFFFF", 1.5); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + 3, by + 1.5); ctx.stroke() }
      });
    }]);
    const vest = ESP_COL[m.esp], piel = PIEL[m.k % PIEL.length];
    if (q.e === "servicio") {
      const par = m.paradas[q.j], spots = puestosTrabajo(c, m, q.j), dur = par.sale - par.llega, w = Math.min(8, dur * 0.12), tt = t - par.llega;
      spots.forEach((s, i) => {
        const g = tt < w ? tt / w : par.sale - t < w ? (par.sale - t) / w : 1, p = { x: par.dest.x + (s.x - par.dest.x) * g, y: par.dest.y + (s.y - par.dest.y) * g };
        sp.push([p.x + p.y + 0.01, () => persona(p, vest, i ? "#F2C230" : "#F5F5F0", PIEL[(m.k + i) % PIEL.length], ms / 110 + m.k + i * 2, g < 1 ? "camina" : "trabaja")]);
      });
    } else if ((q.e === "base" || q.e === "fin") && det && m.disp) { const p = { x: m.puesto.x + 0.21, y: m.puesto.y + 0.05 }; sp.push([p.x + p.y, () => persona(p, vest, "#F5F5F0", piel, 0, "quieto")]) }
  }

  /* tráfico y peatones de fondo */
  if (v.trafico) for (const g of amb) {
    const { p, dir } = posAgente(g); if (!enVista(p.x, p.y, 1)) continue;
    if (g.ped) { if (det) sp.push([p.x + p.y, () => persona(p, g.col, null, PIEL[g.piel], g.fase, "camina")]) }
    else sp.push([p.x + p.y, () => vehiculo(p, dir, g.col, false, false)]);
  }

  sp.sort((a, b) => a[0] - b[0]); for (const [, f] of sp) f();

  /* ---------- capa superior: marcadores de OT, nombres, bases y burbujas ---------- */
  const fuente = "600 10.5px system-ui, sans-serif";
  for (let s = 0; s < c.sitios.length; s++) {
    const P = v.pins[s], S = c.sitios[s], marcado = v.sel?.tipo === "sitio" && v.sel.id === s, encima = v.hov?.tipo === "sitio" && v.hov.id === s;
    const sx = X(S.x + 0.5, S.y + 0.5), sy = Y(S.x + 0.5, S.y + 0.5, S.h + 0.5); if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 80) continue;
    let py = sy;
    if (P && P.n > 0) {
      const r = Math.max(7, Math.min(12, 8 * Math.sqrt(z * 1.6))), bob = v.reducir ? 0 : Math.sin(ms / 420 + s) * 1.5, col = P.peor >= 0 ? EST_COL[P.peor] : ATENCION; py = sy - r - 6 + bob;
      ctx.beginPath(); ctx.moveTo(sx - r * 0.55, py + r * 0.55); ctx.lineTo(sx, py + r + 6); ctx.lineTo(sx + r * 0.55, py + r * 0.55); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      circulo(sx, py, r, col, "#FFFFFF", 2); texto(String(P.n), sx, py + 0.5, `700 ${r > 9 ? 11 : 9.5}px system-ui, sans-serif`, "#FFFFFF", "rgba(0,0,0,0)");
      if (P.aten >= 0) { ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, py, r + 4, 0, Math.PI * 2); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.stroke(); ctx.beginPath(); ctx.arc(sx, py, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * P.aten); ctx.strokeStyle = ATENCION; ctx.stroke() }
      hits.push({ tipo: "sitio", id: s, x0: sx - r - 4, y0: py - r - 4, x1: sx + r + 4, y1: py + r + 8 });
      py -= r + 4;
    }
    if ((v.nombres && z >= 0.95) || marcado || encima) texto(v.nombreSitio(s), sx, py - 9, fuente, "#1E2830");
  }
  c.bases.forEach((B, i) => { const sx = X(B.x + 0.5, B.y + 0.5), sy = Y(B.x + 0.5, B.y + 0.5, 1.3); pastilla("Base " + v.nombreSub(i), sx, sy - 8, "rgba(30,40,48,.86)", "#FFFFFF") });
  if (z < 1.3) { const sx = X(2.6, 14.5), sy = Y(2.6, 14.5); texto("Río Aburrá", sx, sy, "italic 600 11px system-ui, sans-serif", "#1F5E92") }
  for (const f of etiquetas) f();

  for (let i = fx.length - 1; i >= 0; i--) if (ms - fx[i].t0 > fx[i].dur) fx.splice(i, 1);
  for (const e of fx) {
    const age = ms - e.t0; let p = e.p, h = e.h;
    if (e.k >= 0) { const m = esc.moviles[e.k]; if (m) { p = posMovil(m, t).p; h = 0.5 } }
    const sx = X(p.x, p.y), sy = Y(p.x, p.y, h); if (sx < -120 || sx > W + 120 || sy < -60 || sy > H + 60) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, (e.dur - age) / 450));
    if (e.tipo === "burbuja") {
      const y = sy - 18 - (v.reducir ? 0 : Math.min(10, age / 40)); ctx.font = "600 11px system-ui, sans-serif"; const w = ctx.measureText(e.texto).width + 28, hb = 21, x = sx - w / 2, yb = y - hb;
      ctx.beginPath(); ctx.roundRect(x, yb, w, hb, 7); ctx.fillStyle = "#FFFFFF"; ctx.fill(); ctx.strokeStyle = "#1E2830"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - 5, y - 0.7); ctx.lineTo(sx, y + 6); ctx.lineTo(sx + 5, y - 0.7); ctx.fillStyle = "#FFFFFF"; ctx.fill(); ctx.beginPath(); ctx.moveTo(sx - 5, y); ctx.lineTo(sx, y + 6); ctx.lineTo(sx + 5, y); ctx.stroke();
      circulo(x + 10, yb + hb / 2, 4.5, e.punto); ctx.fillStyle = "#1E2830"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(e.texto, x + 19, yb + hb / 2 + 0.5);
    } else if (e.tipo === "ok" || e.tipo === "no") texto(e.tipo === "ok" ? "✓" : "✕", sx, sy - 12 - (v.reducir ? 0 : (age / e.dur) * 24), "800 16px system-ui, sans-serif", e.tipo === "ok" ? "#1F8A4C" : "#C8372D");
    else { const r = 5 + (age / e.dur) * 20; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.5, 0, 0, Math.PI * 2); ctx.strokeStyle = ATENCION; ctx.lineWidth = 2; ctx.stroke() }
    ctx.globalAlpha = 1;
  }
}
