"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useSim, type Sim } from "@/lib/store";
import { RULES, RN, fmt, tc } from "@/lib/fmt";
import { TURNO_NOMINAL, hora } from "@/lib/rutas";
import {
  COLS_BASE, COLS_OT_SITIO, COLS_PARADAS, LADO, crearCiudad, escenaDelDia, estadoEn, eventosHasta, pinsEn, posMovil, urgencia,
  type Ciudad, type Escena, type EstadoMovil, type Evento, type Parada, type TipoEv,
} from "@/lib/ciudad";
import { ATENCION, ESP_COL, EST_COL, crearAgentes, dibujar, moverAgentes, type Cam, type Fx, type Hit, type Sel } from "./ciudad-dibujo";
import { Panel, Note, Controls, Select, Check, Tile, Legend, Wrap, Callout } from "./ui";

const VELS: [number, string][] = [[10, "Lenta (10 min/s)"], [20, "Normal (20 min/s)"], [45, "Rápida (45 min/s)"], [90, "Muy rápida (90 min/s)"]];
const ESTADO: Record<EstadoMovil, string> = { base: "En la base", viaje: "En camino", servicio: "Atendiendo", vuelta: "Regresando", fin: "Turno terminado", ausente: "Ausente hoy" };
const PILL_EST: Record<EstadoMovil, string> = { base: "mute", viaje: "info", servicio: "acc", vuelta: "mute", fin: "good", ausente: "mute" };
const URG = ["En plazo", "Por vencer", "Vencida"], URG_PILL = ["good", "warn", "bad"];
const COLOR_EV: Record<TipoEv, string> = { lista: "var(--good)", tarde: "var(--warn)", fallida: "var(--bad)", nueva: "var(--blue)", extra: "var(--bad)", apoyo: "var(--help)", sale: "var(--base)", llega: "var(--base)", vuelve: "var(--base)", base: "var(--base)" };
const ZMIN = 0.35, ZMAX = 2.6;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const Cols = ({ w }: { w: readonly (number | null)[] }) => <colgroup>{w.map((x, i) => <col key={i} style={x ? { width: x } : undefined} />)}</colgroup>;

/** Escena del último día simulado (si lo hay) o la ciudad a las 06:30 con las OT abiertas, antes de simular. */
function escenaActual(s: Sim, city: Ciudad): Escena {
  const R = s.R, P = s.E.P, res = R.lastRes;
  if (res && R.lastAntes) return escenaDelDia(city, { dia: res.dia, cap: res.cap, nominal: TURNO_NOMINAL, log: res.log, disp: res.disp, cr: res.cr, antes: R.lastAntes, nuevas: R.lastNuevas ?? [], P });
  return escenaDelDia(city, { dia: R.dia, cap: s.params.jor, nominal: TURNO_NOMINAL, log: [], disp: [], cr: s.crews(), antes: R.ots.filter(o => !o.done).map(o => ({ id: o.id!, i: o.i, dl: o.dl })), nuevas: [], P });
}

export function CiudadEnVivo() {
  const s = useSim(), D = s.D, P = s.E.P, R = s.R;
  const city = useMemo(() => crearCiudad(P, D.subz), [P, D, P.tg.length]) // el catálogo crece si se inyectan OT cargadas por CSV;
  const SUBC: string[] = useMemo(() => D.subz.map(tc), [D]);
  const ESPS: string[] = useMemo(() => D.esps.map((e: string) => tc(e.replace(/_/g, " ")).replace("Medida Especial", "Medida especial")), [D]);
  const nombreSitio = useCallback((i: number) => { const S = city.sitios[i]; return S ? tc(D.mun[S.mun]) + (S.dup ? ` (${SUBC[S.sub]})` : "") : "" }, [city, D, SUBC]);
  const amb = useMemo(() => crearAgentes(city, 26, 24), [city]);

  const cv = useRef<HTMLCanvasElement>(null), tipRef = useRef<HTMLDivElement>(null);
  const esc = useRef<Escena | null>(null), reloj = useRef(0), play = useRef(false), velR = useRef(20), evI = useRef(0), fx = useRef<Fx[]>([]), ultBurbuja = useRef(0);
  const cam = useRef<Cam>({ cx: LADO / 2, cy: LADO / 2, z: 0.7, W: 900, H: 600 }), listo = useRef(false), hits = useRef<Hit[]>([]);
  const selR = useRef<Sel>(null), hovR = useRef<Sel>(null), seguirR = useRef(false), capas = useRef({ trafico: true, nombres: true }), autoR = useRef(false);
  const arrastre = useRef<{ x: number; y: number; cx: number; cy: number; mov: boolean } | null>(null);
  if (!esc.current) { esc.current = escenaActual(s, city); reloj.current = esc.current.viva ? esc.current.fin : 0; evI.current = eventosHasta(esc.current.ev, reloj.current) }
  const E = esc.current;

  const [, setVer] = useState(0), [hud, setHud] = useState({ t: reloj.current, n: evI.current });
  const [playing, setPlaying] = useState(false), [vel, setVel] = useState(20), [sel, setSel] = useState<Sel>(null), [seguir, setSeguir] = useState(false);
  const [trafico, setTrafico] = useState(true), [nombres, setNombres] = useState(true), [auto, setAuto] = useState(false), [soloSel, setSoloSel] = useState(false), [conNuevas, setConNuevas] = useState(false);
  const nom = useRef({ sitio: nombreSitio, sub: (i: number) => SUBC[i] }); nom.current = { sitio: nombreSitio, sub: (i: number) => SUBC[i] };

  /* ---------- carga y control de la jornada ---------- */
  const cargar = useCallback((e: Escena, jugar: boolean) => {
    esc.current = e; reloj.current = jugar || !e.viva ? 0 : e.fin; evI.current = eventosHasta(e.ev, reloj.current); fx.current = [];
    play.current = jugar; setPlaying(jugar); setHud({ t: reloj.current, n: evI.current }); setVer(v => v + 1);
  }, []);
  const simular = useCallback(() => { if (s.avanzarCiudad()) cargar(escenaActual(s, city), true) }, [s, city, cargar]);
  const simRef = useRef(simular); simRef.current = simular;
  const rPrev = useRef(R);
  useEffect(() => { if (rPrev.current !== R) { rPrev.current = R; cargar(escenaActual(s, city), false) } }, [R, s, city, cargar]);   // Reiniciar / Nueva realidad desde el Demo

  const ir = (t: number) => { const e = esc.current!; reloj.current = clamp(t, 0, e.fin); evI.current = eventosHasta(e.ev, reloj.current); fx.current = []; setHud({ t: reloj.current, n: evI.current }) };
  const pausar = () => { play.current = false; setPlaying(false) };
  const alternar = () => { const e = esc.current!; if (!e.viva) return; if (reloj.current >= e.fin) ir(0); play.current = !play.current; setPlaying(play.current) };

  /* ---------- cámara ---------- */
  const zoomEn = (f: number, mx: number, my: number) => {
    const C = cam.current, z1 = clamp(C.z * f, ZMIN, ZMAX), dx = mx - C.W / 2, dy = my - C.H / 2;
    const wx = C.cx + dx / (64 * C.z) + dy / (32 * C.z), wy = C.cy + dy / (32 * C.z) - dx / (64 * C.z);
    C.z = z1; C.cx = wx - (dx / (64 * z1) + dy / (32 * z1)); C.cy = wy - (dy / (32 * z1) - dx / (64 * z1));
  };
  const encuadrar = () => { const C = cam.current; C.z = clamp(Math.min(C.W / (LADO * 64), (C.H - 30) / (LADO * 32 + 150)) * 1.02, ZMIN, ZMAX); C.cx = C.cy = LADO / 2 - 1.2 };
  const irA = (d: number) => { const C = cam.current, p = city.centros[d]; C.cx = p.x; C.cy = p.y; C.z = Math.max(C.z, 1.1); dejarDeSeguir() };
  const dejarDeSeguir = () => { if (seguirR.current) { seguirR.current = false; setSeguir(false) } };
  const elegir = (h: Sel) => { selR.current = h; setSel(h); if (h?.tipo !== "movil") dejarDeSeguir() };

  /* ---------- eventos que se ven en la escena: marcas, avisos y burbujas ---------- */
  const lanzar = (e: Escena, ev: Evento, now: number) => {
    const S = ev.s >= 0 ? city.sitios[ev.s] : null, m = ev.k >= 0 ? e.moviles[ev.k] : null, sp = S ? { x: S.x + 0.5, y: S.y + 0.5 } : { x: 0, y: 0 }, F = fx.current;
    if (S && (ev.tipo === "lista" || ev.tipo === "tarde")) F.push({ tipo: "ok", texto: "", k: -1, p: sp, h: S.h + 0.2, t0: now, dur: 1300, punto: "" });
    if (S && ev.tipo === "fallida") F.push({ tipo: "no", texto: "", k: -1, p: sp, h: S.h + 0.2, t0: now, dur: 1500, punto: "" });
    if (S && ev.tipo === "nueva") F.push({ tipo: "ping", texto: "", k: -1, p: sp, h: 0, t0: now, dur: 1100, punto: "" });
    const txt: Partial<Record<TipoEv, string>> = {
      sale: "¡Salimos!", apoyo: S ? `De apoyo a ${nom.current.sub(S.sub)}` : "", llega: `Llegamos · OT #${ev.ot}`, lista: `OT #${ev.ot} lista ✓`, tarde: `OT #${ev.ot} lista, fuera de plazo`,
      fallida: "No se pudo: vuelve mañana", extra: "Seguimos en hora extra", vuelve: "Terminamos, a la base", nueva: `Nueva OT #${ev.ot}`,
    };
    const t = txt[ev.tipo]; if (!t) return;
    const sel = selR.current, esSel = (sel?.tipo === "movil" && sel.id === ev.k) || (sel?.tipo === "sitio" && sel.id === ev.s), prio = ev.tipo === "fallida" || ev.tipo === "extra" || ev.tipo === "apoyo" || ev.tipo === "tarde";
    if (!esSel && (now - ultBurbuja.current < (prio ? 450 : 1200) || F.filter(f => f.tipo === "burbuja").length >= 6)) return;
    ultBurbuja.current = now;
    F.push({ tipo: "burbuja", texto: t, k: m ? m.k : -1, p: sp, h: S ? S.h + 0.6 : 0, t0: now, dur: 2600, punto: m ? ESP_COL[m.esp] : ATENCION });
  };
  const lanzarRef = useRef(lanzar); lanzarRef.current = lanzar;

  /* ---------- bucle de animación ---------- */
  useEffect(() => {
    const canvas = cv.current!, ctx = canvas.getContext("2d")!, reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, prev = performance.now(), ultHud = 0, fondo = "#E9EDEB", cuadro = 0;
    const medir = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), C = cam.current;
      canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr)); C.W = r.width; C.H = r.height;
      if (!listo.current && r.width > 0) { listo.current = true; encuadrar() }
    };
    const ro = new ResizeObserver(medir); ro.observe(canvas); medir();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000), e = esc.current!; prev = now;
      if (play.current) {
        const t0 = reloj.current, t1 = Math.min(e.fin, t0 + dt * velR.current); reloj.current = t1;
        let i = evI.current; while (i < e.ev.length && e.ev[i].t <= t1) { const ev = e.ev[i++]; if (ev.t >= t0) lanzarRef.current(e, ev, now) } evI.current = i;
        if (t1 >= e.fin) {
          play.current = false; setPlaying(false); setHud({ t: t1, n: evI.current });
          if (autoR.current) setTimeout(() => { if (autoR.current && esc.current === e) simRef.current() }, 1500);
        }
      }
      if (play.current || !(e.viva && reloj.current < e.fin)) moverAgentes(city, amb, dt * (reducir ? 0.5 : 1));
      const sl = selR.current;
      if (seguirR.current && sl?.tipo === "movil" && e.moviles[sl.id]) { const p = posMovil(e.moviles[sl.id], reloj.current).p, C = cam.current, k = Math.min(1, dt * 4); C.cx += (p.x - C.cx) * k; C.cy += (p.y - C.cy) * k }
      if (cuadro++ % 30 === 0) fondo = getComputedStyle(document.documentElement).getPropertyValue("--band").trim() || fondo;
      const C = cam.current, dpr = canvas.width / Math.max(1, C.W); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dibujar(ctx, city, e, reloj.current, C, { sel: sl, hov: hovR.current, trafico: capas.current.trafico, nombres: capas.current.nombres, ms: now, reducir, fondo, pins: pinsEn(e, city.sitios.length, reloj.current), nombreSitio: nom.current.sitio, nombreSub: nom.current.sub }, amb, fx.current, hits.current);
      if (play.current && now - ultHud > 160) { ultHud = now; setHud({ t: reloj.current, n: evI.current }) }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const rueda = (ev: WheelEvent) => { ev.preventDefault(); const r = canvas.getBoundingClientRect(); zoomEn(Math.exp(-ev.deltaY * 0.0015), ev.clientX - r.left, ev.clientY - r.top) };
    canvas.addEventListener("wheel", rueda, { passive: false });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener("wheel", rueda) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, amb]);

  /* ---------- puntero y teclado ---------- */
  const golpe = (mx: number, my: number): Sel => { const H = hits.current; for (let i = H.length - 1; i >= 0; i--) { const h = H[i]; if (mx >= h.x0 && mx <= h.x1 && my >= h.y0 && my <= h.y1) return { tipo: h.tipo, id: h.id } } return null };
  const local = (e: PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
  const describir = (h: Sel) => {
    const e = esc.current!, t = reloj.current; if (!h) return "";
    if (h.tipo === "movil") { const m = e.moviles[h.id], q = posMovil(m, t), p = m.paradas[q.j]; return `${m.id} · ${ESPS[m.esp]} · ` + (q.e === "viaje" && p ? `en camino a ${nombreSitio(p.s)}` : q.e === "servicio" && p ? `atendiendo la OT #${p.ot} en ${nombreSitio(p.s)}` : ESTADO[q.e].toLowerCase()) }
    if (h.tipo === "sitio") { const n = pinsEn(e, city.sitios.length, t)[h.id].n; return `${nombreSitio(h.id)} · ${SUBC[city.sitios[h.id].sub]} · ${n} OT pendiente${n === 1 ? "" : "s"}` }
    return `Base ${SUBC[h.id]} · ${e.moviles.filter(m => m.sub === h.id).length} cuadrillas`;
  };
  const onDown = (e: PointerEvent) => { const [x, y] = local(e); arrastre.current = { x, y, cx: cam.current.cx, cy: cam.current.cy, mov: false }; cv.current!.setPointerCapture(e.pointerId) };
  const onMove = (e: PointerEvent) => {
    const [x, y] = local(e), a = arrastre.current, tip = tipRef.current!, C = cam.current;
    if (a) {
      const dx = x - a.x, dy = y - a.y; if (Math.abs(dx) + Math.abs(dy) > 4) a.mov = true;
      if (a.mov) { C.cx = clamp(a.cx - (dx / (64 * C.z) + dy / (32 * C.z)), -2, LADO + 2); C.cy = clamp(a.cy - (dy / (32 * C.z) - dx / (64 * C.z)), -2, LADO + 2); dejarDeSeguir(); tip.hidden = true; cv.current!.style.cursor = "grabbing" }
      return;
    }
    const h = golpe(x, y); hovR.current = h; cv.current!.style.cursor = h ? "pointer" : "grab";
    if (h) { tip.textContent = describir(h); tip.hidden = false; tip.style.left = Math.min(x + 14, C.W - tip.offsetWidth - 8) + "px"; tip.style.top = y + 16 + "px" } else tip.hidden = true;
  };
  const onUp = (e: PointerEvent) => { const a = arrastre.current; arrastre.current = null; cv.current!.style.cursor = "grab"; if (a && !a.mov) { const [x, y] = local(e); elegir(golpe(x, y)) } };
  const onLeave = () => { hovR.current = null; tipRef.current!.hidden = true };
  const onKey = (e: KeyboardEvent) => {
    const C = cam.current, mov: Record<string, [number, number]> = { ArrowUp: [-1, -1], ArrowDown: [1, 1], ArrowLeft: [-1, 1], ArrowRight: [1, -1] };
    if (mov[e.key]) { C.cx = clamp(C.cx + mov[e.key][0], -2, LADO + 2); C.cy = clamp(C.cy + mov[e.key][1], -2, LADO + 2); dejarDeSeguir() }
    else if (e.key === "+" || e.key === "=") zoomEn(1.2, C.W / 2, C.H / 2); else if (e.key === "-") zoomEn(1 / 1.2, C.W / 2, C.H / 2);
    else if (e.key === " ") alternar(); else if (e.key === "Escape") elegir(null); else return;
    e.preventDefault();
  };

  /* ---------- lo que muestra la página ---------- */
  const t = hud.t, st = estadoEn(E, t), terminado = E.viva && t >= E.fin;
  const chip: [string, string] = !E.viva ? ["mute", "Antes del turno"] : terminado ? ["good", "Turno cerrado"] : t > E.nominal ? ["bad", "Hora extra"] : ["acc", "Jornada nominal"];
  const motor = E.viva && R.lastRes?.dia === E.dia ? R.lastM : null, conExtra = E.moviles.filter(m => m.paradas.length && m.tv0 > E.nominal).length;
  const txtEv = (e: Evento) => {
    const m = e.k >= 0 ? E.moviles[e.k] : null, id = m?.id ?? "", sit = e.s >= 0 ? nombreSitio(e.s) : "";
    switch (e.tipo) {
      case "sale": return `${id} sale de la base hacia ${sit} (OT #${e.ot})`;
      case "apoyo": return `${id} va de apoyo a ${SUBC[city.sitios[e.s].sub]}: ${sit} (OT #${e.ot})`;
      case "llega": return `${id} llega a ${sit} · OT #${e.ot}`;
      case "lista": return `OT #${e.ot} atendida en ${sit} (${id})`;
      case "tarde": return `OT #${e.ot} atendida fuera de plazo en ${sit} (${id})`;
      case "fallida": return `Visita fallida a la OT #${e.ot} en ${sit} (${id}): vuelve mañana`;
      case "extra": return `${id} entra en hora extra`;
      case "vuelve": return `${id} termina su ruta y regresa a la base`;
      case "base": return `${id} llega a la base`;
      case "nueva": return `Nueva OT #${e.ot} en ${sit} (se programa desde mañana)`;
    }
  };
  const feed: [Evento, number][] = [];
  for (let i = hud.n - 1; i >= 0 && feed.length < 80; i--) {
    const e = E.ev[i]; if (!e || (!conNuevas && e.tipo === "nueva")) continue;
    if (soloSel && sel && !((sel.tipo === "movil" && e.k === sel.id) || (sel.tipo === "sitio" && e.s === sel.id) || (sel.tipo === "base" && e.k >= 0 && E.moviles[e.k].sub === sel.id))) continue;
    feed.push([e, i]);
  }
  const estadoParada = (p: Parada): [string, string] => t < p.t0 ? ["mute", "pendiente"] : t < p.llega ? ["info", "en camino"] : t < p.sale ? ["acc", "atendiendo"] : p.fallo ? ["bad", "fallida"] : E.dia > p.dl ? ["warn", "fuera de plazo"] : ["good", "atendida"];

  const ficha = () => {
    if (!sel) return <Note>Haga clic en una camioneta, en un edificio con letrero (o su marcador) o en una base para ver su detalle. Arrastre para mover el plano; la rueda o los botones + y − acercan y alejan.</Note>;
    if (sel.tipo === "movil") {
      const m = E.moviles[sel.id]; if (!m) return null;
      const q = posMovil(m, t), ps = m.paradas, cur = ps[q.j], km = ps.reduce((a, p) => a + p.km, 0);
      const ahora = q.e === "viaje" && cur ? `hacia ${nombreSitio(cur.s)}${cur.apoyo ? " (apoyo a otra subzona)" : ""}; llega a las ${hora(cur.llega)}` : q.e === "servicio" && cur ? `OT #${cur.ot} en ${nombreSitio(cur.s)} · ${fmt(q.f * 100)} % · sale a las ${hora(cur.sale)}` : q.e === "vuelta" ? `llega a la base a las ${hora(m.tv1)}` : "";
      return (
        <div className="grid min-w-0 gap-2.5">
          <div className="flex flex-wrap items-center gap-2"><span className="rounded-full px-2.5 py-0.5 font-mono text-xs font-bold text-white" style={{ background: ESP_COL[m.esp] }}>{m.id}</span><span className="text-sm text-ink2">{ESPS[m.esp]} · Base {SUBC[m.sub]}</span></div>
          <p className="text-sm text-ink"><span className={`pill ${PILL_EST[q.e]} mr-1.5`}>{ESTADO[q.e]}</span>{ahora}</p>
          <div className="grid grid-cols-3 gap-2">
            <Tile l="Paradas" v={fmt(ps.length)} /><Tile l="Atendidas" v={fmt(ps.filter(p => !p.fallo).length)} /><Tile l="Fallidas" v={fmt(ps.filter(p => p.fallo).length)} />
            <Tile l="Km del día" v={fmt(km, 1)} /><Tile l="Fin del servicio" v={ps.length ? hora(m.tv0) : "—"} /><Tile l="Hora extra (min)" v={ps.length && m.tv0 > E.nominal ? fmt(m.tv0 - E.nominal) : "0"} alert={!!ps.length && m.tv0 > E.nominal} />
          </div>
          <Check label="Seguir con la cámara" checked={seguir} onChange={v => { setSeguir(v); seguirR.current = v }} />
          {ps.length > 0 && <Wrap><table className="tbl w-full table-fixed">
            <Cols w={COLS_PARADAS} />
            <thead><tr><th>#</th><th>Llega</th><th className="t">Municipio</th><th className="t">Estado</th></tr></thead>
            <tbody>{ps.map((p, j) => { const [cl, tx] = estadoParada(p), mun = nombreSitio(p.s) + (p.apoyo ? " · apoyo" : ""); return (
              <tr key={j} className={j === q.j && (q.e === "viaje" || q.e === "servicio") ? "best" : ""}><td>{j + 1}</td><td>{hora(p.llega)}</td><td className="t truncate" title={`${mun} · OT #${p.ot}`}>{mun}</td><td className="t truncate"><span className={`pill ${cl}`}>{tx}</span></td></tr>) })}</tbody>
          </table></Wrap>}
          {!m.disp && <Note>Ausente hoy: la disponibilidad diaria la dejó fuera del despacho.</Note>}
          {m.disp && !ps.length && <Note>{E.viva ? "Estuvo disponible, pero la regla no le asignó OT hoy." : "Simule un día para ver su ruta."}</Note>}
        </div>
      );
    }
    if (sel.tipo === "sitio") {
      const S = city.sitios[sel.id]; if (!S) return null;
      const aqui = E.ots.filter(o => o.s === sel.id), pend = aqui.filter(o => o.ap <= t && !(o.k >= 0 && !o.fallo && t >= o.sale)).sort((a, b) => a.dl - b.dl || a.id - b.id);
      const hechas = aqui.filter(o => o.k >= 0 && !o.fallo && t >= o.sale).length, visitan = new Set(aqui.filter(o => o.k >= 0).map(o => E.moviles[o.k].id));
      return (
        <div className="grid min-w-0 gap-2.5">
          <p className="text-sm text-ink2"><b className="text-ink">{nombreSitio(sel.id)}</b> · subzona {SUBC[S.sub]} · {fmt(S.ot)} OT en el catálogo · desplazamiento base medio {fmt(S.de)} min</p>
          <div className="grid grid-cols-3 gap-2"><Tile l="Pendientes ahora" v={fmt(pend.length)} /><Tile l="Atendidas hoy" v={fmt(hechas)} /><Tile l="Cuadrillas hoy" v={fmt(visitan.size)} /></div>
          {pend.length > 0 && <Wrap><table className="tbl w-full table-fixed">
            <Cols w={COLS_OT_SITIO} />
            <thead><tr><th>OT</th><th>Vence</th><th className="t">Estado</th></tr></thead>
            <tbody>{pend.slice(0, 8).map(o => { const at = o.k >= 0 && t >= o.llega && t < o.sale, u = urgencia(o.dl, E.dia), tx = at ? `en atención · ${E.moviles[o.k].id}` : URG[u]; return (
              <tr key={o.id}><td>#{o.id}</td><td>d{o.dl}</td><td className="t truncate" title={tx}><span className={`pill ${at ? "info" : URG_PILL[u]}`}>{tx}</span></td></tr>) })}</tbody>
          </table></Wrap>}
          {pend.length > 8 && <Note>Y {pend.length - 8} más.</Note>}
        </div>
      );
    }
    const ms = E.moviles.filter(m => m.sub === sel.id);
    return (
      <div className="grid min-w-0 gap-2.5">
        <p className="text-sm text-ink2"><b className="text-ink">Base {SUBC[sel.id]}</b> · {ms.length} cuadrillas · {ms.filter(m => !m.disp).length} ausentes hoy</p>
        <Wrap><table className="tbl w-full table-fixed">
          <Cols w={COLS_BASE} />
          <thead><tr><th className="t">Cuadrilla</th><th className="t">Especialidad</th><th className="t">Ahora</th></tr></thead>
          <tbody>{ms.map(m => { const e = posMovil(m, t).e; return (
            <tr key={m.k} onClick={() => elegir({ tipo: "movil", id: m.k })} style={{ cursor: "pointer" }}><td className="t truncate" title={m.id}>{m.id}</td><td className="t truncate" title={ESPS[m.esp]}><i className="mr-1.5 inline-block size-2.5 rounded-sm align-middle" style={{ background: ESP_COL[m.esp] }} />{ESPS[m.esp]}</td><td className="t truncate"><span className={`pill ${PILL_EST[e]}`}>{ESTADO[e]}</span></td></tr>) })}</tbody>
        </table></Wrap>
      </div>
    );
  };

  return (
    <>
      <p className="max-w-[80ch] text-ink2">La misma operación del Demo, vista como una ciudad. Cada <b>distrito</b> es una subzona con su <b>base</b>; cada <b>edificio con letrero</b> es un municipio con OT; cada <b>camioneta</b> es una cuadrilla del color de su especialidad, con dos operarios. Al simular un día, las cuadrillas salen de la base a las 06:30, recorren sus OT en el orden en que las despachó la regla y vuelven al terminar.</p>

      <Panel id="ciuT" title="Ciudad en vivo" tag={E.viva ? `día ${E.dia} · turno ${hora(0)}–${hora(E.cap)}` : `día ${R.dia} por simular · ${fmt(st.pend)} OT abiertas`}>
        <Controls>
          <button className="btn btn-primary" disabled={s.busy || (playing && !terminado)} onClick={simular}>▶ Simular el día {R.dia}</button>
          <button className="btn" disabled={!E.viva} onClick={alternar}>{playing ? "❚❚ Pausa" : terminado ? "↺ Repetir el día" : "▶ Continuar"}</button>
          <button className="btn" disabled={!E.viva || terminado} onClick={() => { pausar(); ir(E.fin) }}>Saltar al cierre</button>
          <Check label="días seguidos" checked={auto} onChange={v => { setAuto(v); autoR.current = v }} />
        </Controls>
        <Controls>
          <Select label="Velocidad" value={vel} onChange={v => { setVel(+v); velR.current = +v }}>{VELS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</Select>
          <Select label="Regla para el próximo día" value={R.rule} onChange={v => s.setRule(v)}>{RULES.map(r => <option key={r} value={r}>{RN[r]}</option>)}</Select>
          <Select label="Jornada (min)" value={s.params.jor} onChange={v => s.set("jor", +v)}>{[...new Set([540, 850, s.params.jor])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}{n === 540 ? " · nominal" : n === 850 ? " · efectiva observada" : ""}</option>)}</Select>
          <Check label="tráfico y peatones" checked={trafico} onChange={v => { setTrafico(v); capas.current.trafico = v }} />
          <Check label="nombres de municipios" checked={nombres} onChange={v => { setNombres(v); capas.current.nombres = v }} />
        </Controls>

        <div className="relative min-w-0 overflow-hidden rounded-xl border border-rule">
          <canvas ref={cv} tabIndex={0} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onLeave} onKeyDown={onKey}
            role="img" aria-label={`Ciudad isométrica a las ${hora(t)}: ${E.moviles.length} cuadrillas, ${city.sitios.length} municipios y ${st.pend} OT pendientes. Arrastre o use las flechas para mover el plano; rueda, + y − para acercar; espacio para pausar.`}
            className="block h-[min(72vh,680px)] min-h-[420px] w-full cursor-grab touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue" />
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-rule bg-panel/90 px-3 py-2 shadow-md backdrop-blur">
            <span className="block font-mono text-[11px] uppercase tracking-widest text-muted">Día {E.dia}</span>
            <span className="flex items-center gap-2"><b className="font-mono text-2xl tabular-nums text-ink">{hora(t)}</b><span className={`pill ${chip[0]}`}>{chip[1]}</span></span>
          </div>
          <div className="absolute right-3 top-3 flex flex-col gap-1.5">
            <button className="btn !px-2.5" aria-label="Acercar" onClick={() => zoomEn(1.25, cam.current.W / 2, cam.current.H / 2)}>+</button>
            <button className="btn !px-2.5" aria-label="Alejar" onClick={() => zoomEn(0.8, cam.current.W / 2, cam.current.H / 2)}>−</button>
            <button className="btn !px-2.5" aria-label="Ver toda la ciudad" title="Ver toda la ciudad" onClick={() => { encuadrar(); dejarDeSeguir() }}>⤢</button>
          </div>
          <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1.5">
            {SUBC.map((n, i) => <button key={n} className="btn !px-2 !py-1 !text-xs" onClick={() => irA(i)}>{n}</button>)}
          </div>
          {!E.viva && <div className="pointer-events-none absolute inset-x-0 top-20 mx-auto w-fit max-w-[90%] rounded-xl bg-ink/85 px-4 py-2 text-center text-sm text-bg">Pulse «Simular el día {R.dia}» para ver salir a las cuadrillas.</div>}
          <div ref={tipRef} hidden className="pointer-events-none absolute z-10 max-w-xs rounded-lg bg-ink px-2 py-1 text-xs text-bg shadow-lg" />
        </div>

        <div className="relative">
          <input type="range" min={0} max={E.fin} step={1} value={Math.round(t)} disabled={!E.viva} aria-label="Hora de la jornada" onChange={e => { pausar(); ir(+e.target.value) }} className="w-full accent-[var(--accent)]" />
          <div className="flex justify-between font-mono text-[11px] text-muted"><span>{hora(0)}</span><span>fin de la jornada nominal: {hora(E.nominal)}</span><span>{hora(E.fin)}</span></div>
        </div>
        {terminado && motor && (
          <Callout kind="good" title={`Día ${E.dia} cerrado`}>
            {fmt(motor.term)} OT atendidas ({fmt(motor.tarde)} fuera de plazo), {fmt(motor.fallos)} visitas fallidas, {fmt(motor.ayuda)} apoyos entre subzonas y {fmt(conExtra)} cuadrillas con hora extra. Puede repetir el día, revisar el Demo o <button className="font-semibold text-accent underline disabled:opacity-50" disabled={s.busy} onClick={simular}>simular el día {R.dia}</button>.
          </Callout>
        )}
        <Legend items={[...ESPS.map((n, i) => [`Cuadrilla de ${n.toLowerCase()}`, ESP_COL[i]] as [string, string]), ["OT en plazo", EST_COL[0]], ["OT por vencer (≤ 2 días)", EST_COL[1]], ["OT vencida", EST_COL[2]], ["Anillo: OT en atención", ATENCION]]} />
        <Note>El número del marcador es la cantidad de OT pendientes en el municipio. El reloj rojo sobre una camioneta indica hora extra; la baliza naranja de una base, que tiene cuadrillas en la calle. Al caer la tarde la ciudad se oscurece y se encienden las ventanas.</Note>
      </Panel>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-3">
        <Panel id="ahoraT" title="Ahora en la ciudad" tag={hora(t)}>
          <div className="grid grid-cols-2 gap-2">
            <Tile l="Cuadrillas en camino" v={fmt(st.viaje)} /><Tile l="Atendiendo una OT" v={fmt(st.servicio)} />
            <Tile l="Regresando a la base" v={fmt(st.vuelta)} /><Tile l="En la base" v={fmt(st.base + st.fin)} />
            <Tile l="Ausentes hoy" v={fmt(st.ausente)} /><Tile l="En hora extra ahora" v={fmt(st.extra)} alert={st.extra > 0} />
            <Tile l="OT pendientes" v={fmt(st.pend)} /><Tile l="Atendidas hoy" v={`${fmt(st.atendidas)}${st.tarde ? ` (${fmt(st.tarde)} tarde)` : ""}`} />
            <Tile l="Visitas fallidas" v={fmt(st.fallidas)} /><Tile l="OT nuevas hoy" v={fmt(st.nuevas)} />
            <Tile l="Km recorridos" v={fmt(st.km, 0)} /><Tile l="Apoyos entre subzonas" v={fmt(st.apoyos)} />
          </div>
        </Panel>
        <Panel id="selT" title="Selección" tag={sel ? (sel.tipo === "movil" ? "cuadrilla" : sel.tipo === "sitio" ? "municipio" : "base") : undefined}>
          {ficha()}
          {sel && <div><button className="btn !py-1 !text-xs" onClick={() => elegir(null)}>Quitar selección</button></div>}
        </Panel>
        <Panel id="bitT" title="Bitácora de la ciudad" tag={`${fmt(hud.n)} de ${fmt(E.ev.length)} eventos`}>
          <Controls><Check label="incluir OT nuevas" checked={conNuevas} onChange={setConNuevas} />{sel && <Check label="solo la selección" checked={soloSel} onChange={setSoloSel} />}</Controls>
          <ol className="max-h-[26rem] overflow-y-auto rounded-lg bg-band p-2 text-xs text-ink2" aria-label="Eventos de la jornada, del más reciente al más antiguo">
            {!feed.length && <li className="py-1 text-muted">{E.viva ? "Aún no hay eventos." : "Simule un día para ver los eventos de la jornada."}</li>}
            {feed.map(([e, i]) => (
              <li key={i} className="flex gap-2 border-b border-grid py-1 last:border-0">
                <span className="shrink-0 font-mono text-muted">{hora(e.t)}</span><i aria-hidden className="mt-1 inline-block size-2 shrink-0 rounded-full" style={{ background: COLOR_EV[e.tipo] }} /><span className="min-w-0">{txtEv(e)}</span>
              </li>))}
          </ol>
        </Panel>
      </div>

      <Panel title="Qué viene del motor y qué es ilustrativo">
        <Note><b>Del motor</b> (las mismas cifras de Demo → D. Rutas y turnos): qué cuadrillas salen y cuáles faltan, a qué OT va cada una y en qué orden, la hora de llegada, el tiempo de traslado y de servicio, las visitas fallidas, los apoyos entre subzonas y las horas extra. Simular aquí avanza la misma realidad del Demo, con su regla y su jornada.</Note>
        <Note><b>Ilustrativo:</b> el plano (cada subzona es un distrito y cada municipio un edificio, más lejos de la base cuanto mayor es su desplazamiento base), el trazado por las calles, el regreso a la base (el motor no lo cuenta), la hora del día en que aparece cada OT nueva, los dos operarios por cuadrilla y el tráfico y los peatones de fondo.</Note>
      </Panel>
    </>
  );
}
