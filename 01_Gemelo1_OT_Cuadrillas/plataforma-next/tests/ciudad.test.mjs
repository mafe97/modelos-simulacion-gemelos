// Pruebas de la «Ciudad en vivo» (lib/ciudad.ts se importa tal cual: Node quita los tipos de TypeScript).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { LADO, crearCiudad, escenaDelDia, estadoEn, eventosHasta, idx, esVia, pinsEn, posMovil } from "../lib/ciudad.ts";

const D = JSON.parse(fs.readFileSync(new URL("../data/twin_data.json", import.meta.url), "utf8")), P = D.pool;
const c = crearCiudad(P, D.subz);
const vecinas = (a, b) => Math.abs((a % LADO) - (b % LADO)) + Math.abs(Math.floor(a / LADO) - Math.floor(b / LADO)) === 1;

test("cada par municipio × subzona del catálogo tiene un edificio propio que da a una calle", () => {
  const pares = new Set(P.mun.map((m, i) => m * 64 + P.sub[i]));
  assert.equal(c.sitios.length, pares.size);
  for (const k of pares) assert.ok(c.sitioDe(Math.floor(k / 64), k % 64) >= 0);
  assert.equal(new Set(c.sitios.map(s => idx(s.x, s.y))).size, c.sitios.length, "dos municipios en el mismo lote");
  for (const s of c.sitios) { assert.ok(esVia(c.tipo[s.acc])); assert.ok(vecinas(s.acc, idx(s.x, s.y))) }
  assert.equal(c.bases.length, D.subz.length);
});

test("hay camino por las calles de cada base a cada municipio", () => {
  for (const b of c.bases) for (const s of c.sitios) {
    const r = c.camino(b.acc, s.acc);
    assert.equal(r[0], b.acc); assert.equal(r.at(-1), s.acc);
    for (let j = 1; j < r.length; j++) { assert.ok(vecinas(r[j - 1], r[j])); assert.ok(esVia(c.tipo[r[j]])) }
  }
});

test("en cada distrito, el municipio de mayor desplazamiento base queda más lejos de la base que el de menor", () => {
  for (let s = 0; s < D.subz.length; s++) {
    const ls = c.sitios.filter(x => x.sub === s).sort((a, b) => a.de - b.de); if (ls.length < 3) continue;
    const largo = x => c.camino(c.bases[s].acc, x.acc).length;
    assert.ok(largo(ls.at(-1)) > largo(ls[0]), D.subz[s]);
  }
});

/* jornada sintética del día 4: CUA-A (subzona 0) hace tres visitas, la última fallida y pasada de los 540 min; CUA-B está ausente;
   CUA-C (subzona 0) va de apoyo a la subzona 1. La OT 101 vence el día 2 (se atiende tarde) y la 104 llega durante el día. */
const deSub = s => P.sub.flatMap((x, i) => (x === s ? [i] : [])), s0 = deSub(0), s1 = deSub(1);
const ref = [s0[0], s0[500], s0[1000], s1[10], s1[20]].map((i, j) => ({ id: 100 + j, i, dl: j === 1 ? 2 : 9 }));
const v = (k, t, td, ts, j, extra = {}) => ({ k, t, td, ts, fallo: false, ayu: false, ot: ref[j], ...extra });
const log = [v(0, 0, 30, 100, 0), v(0, 130, 20, 90, 1), v(0, 240, 40, 320, 2, { fallo: true }), v(2, 0, 50, 60, 3, { ayu: true })];
const cr = { esp: [0, 1, 3], sub: [0, 1, 0], id: ["CUA-A", "CUA-B", "CUA-C"], n: 3 };
const esc = escenaDelDia(c, { dia: 4, cap: 540, nominal: 540, log, disp: [true, false, true], cr, antes: ref.slice(0, 4), nuevas: [ref[4]], P });

test("la camioneta sale de la base, viaja, atiende y vuelve en los minutos del registro", () => {
  const m = esc.moviles[0];
  assert.equal(posMovil(m, 0).e, "viaje"); assert.ok(posMovil(m, 15).f > 0 && posMovil(m, 15).f < 1);
  const at = posMovil(m, 31); assert.equal(at.e, "servicio"); assert.deepEqual(at.p, m.paradas[0].dest);
  assert.equal(posMovil(m, 140).e, "viaje"); assert.equal(posMovil(m, 150).e, "servicio");
  assert.equal(posMovil(m, 600).e, "vuelta"); assert.equal(m.tv0, 600);
  assert.equal(posMovil(m, esc.fin).e, "fin"); assert.deepEqual(posMovil(m, esc.fin).p, m.puesto);
  assert.equal(posMovil(esc.moviles[1], 100).e, "ausente");
});

test("al cierre, los conteos de la ciudad coinciden con el registro del día", () => {
  const r = estadoEn(esc, esc.fin);
  assert.equal(r.atendidas, 3); assert.equal(r.fallidas, 1); assert.equal(r.tarde, 1); assert.equal(r.apoyos, 1); assert.equal(r.nuevas, 1); assert.equal(r.ausente, 1);
  assert.equal(r.pend, ref.length - r.atendidas);
  assert.equal(estadoEn(esc, 300).extra, 0); assert.equal(estadoEn(esc, 560).extra, 1);   // CUA-A sigue atendiendo después de los 540 min
  const pins = pinsEn(esc, c.sitios.length, 0); assert.equal(pins.reduce((a, p) => a + p.n, 0), 4);   // la OT nueva aún no aparece
});

test("los eventos van en orden y la llegada coincide con t + traslado", () => {
  for (let j = 1; j < esc.ev.length; j++) assert.ok(esc.ev[j - 1].t <= esc.ev[j].t);
  const llegadas = esc.ev.filter(e => e.tipo === "llega").map(e => e.t).sort((a, b) => a - b);
  assert.deepEqual(llegadas, log.map(x => x.t + x.td).sort((a, b) => a - b));
  assert.equal(eventosHasta(esc.ev, -1), 0); assert.equal(eventosHasta(esc.ev, esc.fin), esc.ev.length);
  assert.ok(esc.ev.some(e => e.tipo === "extra" && e.k === 0) && esc.ev.some(e => e.tipo === "fallida") && esc.ev.some(e => e.tipo === "apoyo"));
});

test("las tablas de la ficha usan diseño fijo con colgroup y celdas truncadas con title", () => {
  const src = fs.readFileSync(new URL("../components/ciudad.tsx", import.meta.url), "utf8"), n = (src.match(/<table/g) || []).length;
  assert.ok(n >= 3); assert.equal((src.match(/table-fixed/g) || []).length, n); assert.equal((src.match(/<Cols w=/g) || []).length, n);
  assert.ok(/truncate" title=\{`\$\{mun\}/.test(src) && /title=\{m\.id\}/.test(src) && /title=\{tx\}/.test(src));
});
