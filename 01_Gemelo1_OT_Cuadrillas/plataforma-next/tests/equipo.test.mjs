import test from "node:test"; import assert from "node:assert/strict";
import { EQUIPO, avatarRects } from "../lib/equipo.ts";

test("el equipo tiene a Miguel, Miller y María con rol y avatar", () => {
  assert.deepEqual(EQUIPO.map(p => p.nombre), ["Miguel", "Miller", "María"]);
  for (const p of EQUIPO) { assert.ok(p.rol && p.area && p.habilidades.length); assert.ok(p.habilidades.every(([, n]) => n >= 1 && n <= 5)) }
});
test("cada avatar cabe en su cuadrícula de 20 × 34 y son distintos", () => {
  const dib = EQUIPO.map(p => avatarRects(p.avatar));
  for (const r of dib) for (const [x, y, w, h] of r) assert.ok(x >= 0 && y >= 0 && x + w <= 20 && y + h <= 34);
  assert.equal(new Set(dib.map(r => JSON.stringify(r))).size, 3);
});
