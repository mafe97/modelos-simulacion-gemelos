"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSim } from "@/lib/store";
import { fmt } from "@/lib/fmt";
import { CAMPOS, COLS_CAMPOS, COLS_ERRORES, COLS_LOTES, COLS_MAPEO, COLS_PREVIA, validarCsv, type OtFila, type Resultado } from "@/lib/ot-csv";
import { Callout, Controls, Note, Panel, Tile, Wrap } from "./ui";

const Cols = ({ w }: { w: readonly (number | null)[] }) => <colgroup>{w.map((x, i) => <col key={i} style={x ? { width: x } : undefined} />)}</colgroup>;
// La guía es estática (no se pagina ni cambia de datos): sus textos largos se leen completos; las tablas de datos sí truncan y llevan title.
const wrap = "!whitespace-normal align-top", tdc = "truncate", f = (d: string) => new Date(d).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });

/** Cómo cada campo del CSV termina en el motor del gemelo (la pregunta típica: «¿y esto para qué sirve?»). */
const MAPEO: [string, string, string][] = [
  ["especialidad_requerida, subzona", "Grupo de cuadrillas que la atiende", "Solo cuadrillas de esa especialidad; las de otra subzona pueden apoyar si la regla optimizada lo permite."],
  ["municipio, tipo_direccion", "Desplazamiento esperado y velocidad", "Promedio del catálogo 2025 para ese municipio y tipo de dirección (rural 0,631 km/min; urbano 0,496). El CSV no trae minutos de traslado: se derivan."],
  ["tiempo_target_min, complejidad_sintetica", "Servicio = planeado × lognormal", "La complejidad elige la media del factor lognormal (alta +0,151; media +0,026; baja −0,090 en log)."],
  ["dias_restantes_ans", "Vencimiento = día de entrada + días restantes", "Es el único dato del plazo que usa el motor; las fechas de límite del CSV son informativas."],
  ["fecha_hora_recibo, fecha_programacion", "Antigüedad (cuántos días espera)", "Desempata la regla FIFO."],
  ["prioridad_proxy_0_100", "Índice de urgencia difusa", "Entra a la regla de urgencia difusa del Taller 2."],
  ["apta_programacion", "Entra o no al catálogo", "Solo las aptas (1) se despachan; las no aptas se guardan para consulta."],
];

export function CargarOT() {
  const s = useSim();
  const [res, setRes] = useState<Resultado | null>(null), [csv, setCsv] = useState(""), [nombre, setNombre] = useState(""), [solo, setSolo] = useState(true);
  const [est, setEst] = useState<"" | "leyendo" | "enviando">(""), [msg, setMsg] = useState<{ k: "good" | "bad" | "warn"; t: string } | null>(null), [arrastre, setArrastre] = useState(false);
  const [sum, setSum] = useState<any>(null), input = useRef<HTMLInputElement>(null);

  const refrescar = useCallback(() => fetch("/api/ot", { cache: "no-store" }).then(r => r.json()).then(setSum).catch(() => setMsg({ k: "bad", t: "No se pudo leer lo cargado en la base de datos." })), []);
  useEffect(() => { refrescar(); s.revisarCargadas().catch(() => {}) }, [refrescar, s]);

  async function leer(file: File | undefined) {
    if (!file) return;
    setMsg(null); setRes(null);
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") { setMsg({ k: "bad", t: "El archivo debe ser .csv." }); return }
    if (file.size > 15_000_000) { setMsg({ k: "bad", t: "El archivo supera 15 MB. Divídalo en varios." }); return }
    setEst("leyendo"); const texto = await file.text(); setEst(""); setCsv(texto); setNombre(file.name); setRes(validarCsv(texto));
  }
  async function enviar() {
    if (!res) return; setEst("enviando"); setMsg(null);
    const r = await fetch("/api/ot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archivo: nombre, csv, soloValidas: solo }) }).catch(() => null);
    const j = await r?.json().catch(() => null); setEst("");
    if (!r || !r.ok) { setMsg({ k: "bad", t: j?.error ?? "No se pudo cargar el archivo." }); return }
    setMsg(j.nuevas ? { k: "good", t: `Listo: ${fmt(j.nuevas)} OT nuevas registradas (${fmt(j.aptas)} aptas)${j.omitidas ? ` y ${fmt(j.omitidas)} omitidas por ya existir` : ""}. Entran a la demo al inyectarlas o en la próxima carga del gemelo.` }
      : { k: "warn", t: `No se registró nada: las ${fmt(j.omitidas)} OT ya estaban cargadas.` });
    setRes(null); setCsv(""); setNombre(""); if (input.current) input.current.value = ""; refrescar(); s.revisarCargadas().catch(() => {});
  }
  async function borrar(id: number | "todo") {
    await fetch(id === "todo" ? "/api/ot?todo=1" : "/api/ot?lote=" + id, { method: "DELETE" }); refrescar(); s.revisarCargadas().catch(() => {});
    setMsg({ k: "warn", t: "Se borró lo cargado. Las OT ya inyectadas en la demo siguen allí hasta reiniciar la realidad; el catálogo del gemelo las deja de incluir al recargar la página." });
  }
  async function inyectar() { const n = await s.inyectarCargadas(); setMsg(n ? { k: "good", t: `${fmt(n)} OT cargadas entraron a la operación del día ${s.R.dia}. Avance un día en la Demo para verlas despachar.` } : { k: "warn", t: "No hay OT cargadas pendientes de inyectar en esta realidad." }) }

  const nValidas = res?.validas.length ?? 0, hayError = (res?.filasConError ?? 0) > 0, puede = !!res && res.cabeceraOk && nValidas > 0 && (!hayError || solo) && est === "";

  return (
    <>
      <Note>Alimente el gemelo con sus propias órdenes de trabajo: suba un CSV con las mismas 21 columnas del archivo del taller (<code>03_planificacion_caso_3_meses_2025.csv</code>). Las OT quedan en PostgreSQL, se suman al catálogo del que el gemelo sortea sus llegadas y pueden inyectarse al backlog de la Demo sin reiniciarla.</Note>

      <Panel id="cgA" title="A. Cómo preparar el archivo" tag="21 columnas · .csv">
        <details open className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Guía de campos: qué lleva cada columna</summary>
          <Controls><a className="btn btn-primary" href="/api/ot/plantilla" download>Descargar plantilla (.csv con 4 ejemplos)</a>
            <span className="text-xs text-muted">Se abre en Excel o en cualquier editor. Acepta coma o punto y coma, y comillas para valores con coma.</span></Controls>
          <Wrap><table className="tbl w-full table-fixed">
            <Cols w={COLS_CAMPOS} />
            <thead><tr><th className="t">Campo</th><th className="t">Tipo</th><th className="t">Obligatorio</th><th className="t">Valores permitidos</th><th className="t">Ejemplo</th><th className="t">Comentario</th></tr></thead>
            <tbody>{CAMPOS.map(c => (
              <tr key={c.campo}><td className={"t font-mono align-top " + tdc} title={c.campo}>{c.campo}</td><td className={"t align-top " + tdc} title={c.tipo}>{c.tipo}</td>
                <td className="t align-top"><span className={`pill ${c.obligatorio ? "bad" : "mute"}`}>{c.obligatorio ? "sí" : "opcional"}</span></td>
                <td className={"t " + wrap}>{c.valores}</td><td className={"t font-mono " + wrap}>{c.ejemplo}</td><td className={"t " + wrap}>{c.comentario}</td></tr>))}</tbody>
          </table></Wrap>
          <Callout kind="warn" title="Reglas que el cargador verifica">
            <ul className="ml-4 list-disc">
              <li>La primera fila es el encabezado con los nombres exactos de las 21 columnas (el orden es libre; las columnas de más se ignoran).</li>
              <li>Cada <code>id_ot</code> es único: si ya existe se omite, así puede volver a subir un archivo sin duplicar.</li>
              <li>Fechas en <code>AAAA-MM-DD HH:MM:SS</code> (hora) y <code>AAAA-MM-DD</code> (programación). La programación no puede ser anterior al recibo.</li>
              <li><code>apta_programacion</code> = 1 solo si la viabilidad es <code>VIABLE</code>. Las aptas alimentan el gemelo; las demás se guardan.</li>
              <li>Solo datos conocidos al programar. <b>No se cargan resultados</b> (tiempo real de servicio, traslado, incidente, costo): sería fuga de información hacia el modelo.</li>
              <li>Hasta 50.000 filas y 15 MB por archivo. Una fila con error no frena las demás: puede cargar solo las válidas.</li>
            </ul>
          </Callout>
          <h3 className="font-head text-sm font-bold text-ink">Qué hace el gemelo con cada dato</h3>
          <Wrap><table className="tbl w-full table-fixed">
            <Cols w={COLS_MAPEO} />
            <thead><tr><th className="t">Campos del CSV</th><th className="t">Variable del motor</th><th className="t">Cómo se usa</th></tr></thead>
            <tbody>{MAPEO.map(([a, b, c]) => <tr key={a}><td className={"t font-mono " + wrap}>{a}</td><td className={"t " + wrap}>{b}</td><td className={"t " + wrap}>{c}</td></tr>)}</tbody>
          </table></Wrap>
          <Note>Cómo alimenta el tiempo real: al cargar, las OT aptas entran al catálogo (las llegadas simuladas empiezan a muestrearlas) y, con «Inyectar en la demo», también se agregan tal cual al backlog del día en curso. Las estadísticas de la sección Comparación (1.000 semanas) están precalculadas y no se recalculan con sus OT.</Note>
        </details>
      </Panel>

      <Panel id="cgB" title="B. Cargar archivo" tag={nombre || "ningún archivo"}>
        <div onDragOver={e => { e.preventDefault(); setArrastre(true) }} onDragLeave={() => setArrastre(false)} onDrop={e => { e.preventDefault(); setArrastre(false); leer(e.dataTransfer.files[0]) }}
          className={`grid place-items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${arrastre ? "border-accent bg-accent-soft" : "border-rule bg-band"}`}>
          <p className="text-sm text-ink2">Arrastre aquí su archivo <b>.csv</b> o</p>
          <input ref={input} id="csvOT" type="file" accept=".csv,text/csv" className="sr-only" onChange={e => leer(e.target.files?.[0])} />
          <label htmlFor="csvOT" className="btn btn-primary cursor-pointer">Elegir archivo</label>
          <span role="status" className="text-xs text-muted">{est === "leyendo" ? "Leyendo…" : nombre ? `${nombre} · ${fmt(csv.length / 1024, 0)} KB` : "Se revisa en su navegador antes de enviarlo."}</span>
        </div>

        {res && !res.cabeceraOk && <Callout kind="bad" title="No se puede cargar este archivo">{res.faltantes.length ? <>Faltan estas columnas en el encabezado: <b className="font-mono">{res.faltantes.join(", ")}</b>. Descargue la plantilla y compare.</> : res.avisos[0]}</Callout>}
        {res && res.cabeceraOk && <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Tile l="Filas leídas" v={fmt(res.leidas)} /><Tile l="Válidas" v={fmt(nValidas)} /><Tile l="Con error" v={fmt(res.filasConError)} alert={hayError} />
            <Tile l="Aptas para programar" v={fmt(res.aptas)} /><Tile l="No aptas (se guardan)" v={fmt(res.noAptas)} />
          </div>
          {res.avisos.map(a => <Callout key={a} kind="info" title="Aviso">{a}</Callout>)}
          {hayError && <>
            <Callout kind="warn" title={`${fmt(res.filasConError)} fila(s) con errores`}>Corrija el archivo y vuelva a subirlo, o cargue solo las filas válidas.</Callout>
            <Wrap><table className="tbl w-full table-fixed"><Cols w={COLS_ERRORES} />
              <thead><tr><th>Fila</th><th className="t">id_ot</th><th className="t">Campo</th><th className="t">Qué pasa</th></tr></thead>
              <tbody>{res.errores.slice(0, 30).map((e, i) => <tr key={i}><td>{e.fila}</td><td className={"t " + tdc} title={e.id}>{e.id || "—"}</td><td className={"t font-mono " + tdc} title={e.campo}>{e.campo}</td><td className={"t " + tdc} title={e.mensaje}>{e.mensaje}</td></tr>)}</tbody></table></Wrap>
            {res.errores.length > 30 && <Note>Se muestran los primeros 30 de {fmt(res.errores.length)} errores.</Note>}
          </>}
          {nValidas > 0 && <><h3 className="font-head text-sm font-bold text-ink">Vista previa (primeras {Math.min(8, nValidas)} de {fmt(nValidas)} filas válidas)</h3><TablaOT filas={res.validas.slice(0, 8)} /></>}
          <Controls>
            {hayError && <label className="flex items-center gap-2 text-sm text-ink2"><input type="checkbox" checked={solo} onChange={e => setSolo(e.target.checked)} className="size-4 accent-[var(--accent)]" />Cargar solo las filas válidas</label>}
            <button className="btn btn-primary" disabled={!puede} onClick={enviar}>{est === "enviando" ? "Cargando…" : `Cargar ${fmt(nValidas)} OT`}</button>
            <button className="btn" type="button" onClick={() => { setRes(null); setCsv(""); setNombre(""); if (input.current) input.current.value = "" }}>Descartar</button>
          </Controls>
        </>}
        {msg && <p role="status" className={`callout ${msg.k === "good" ? "good" : msg.k === "bad" ? "bad" : "warn"}`}>{msg.t}</p>}
      </Panel>

      <Panel id="cgC" title="C. Lo ya cargado" tag={sum ? `${fmt(sum.total)} OT` : "…"}>
        {!sum ? <p className="text-sm text-muted">Cargando…</p> : <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Tile l="OT cargadas" v={fmt(sum.total)} /><Tile l="Aptas (alimentan el gemelo)" v={fmt(sum.aptas)} /><Tile l="Municipios" v={fmt(sum.municipios)} />
            <Tile l="Pendientes de inyectar en la demo" v={fmt(s.pendCarg)} alert={s.pendCarg > 0} /><Tile l="Última carga" v={sum.ultima ? f(sum.ultima) : "—"} />
          </div>
          <Controls>
            <button className="btn btn-primary" disabled={!s.pendCarg} onClick={inyectar}>Inyectar {s.pendCarg ? fmt(s.pendCarg) + " " : ""}OT en la demo ahora</button>
            <Link href="/demo" className="btn">Abrir la demo</Link>
            <button className="btn" disabled={!sum.total} onClick={() => borrar("todo")}>Borrar todo lo cargado</button>
          </Controls>
          <h3 className="font-head text-sm font-bold text-ink">Cargas realizadas</h3>
          <Wrap><table className="tbl w-full table-fixed"><Cols w={COLS_LOTES} />
            <thead><tr><th>#</th><th className="t">Fecha</th><th className="t">Archivo</th><th>Leídas</th><th>Nuevas</th><th>Omitidas</th><th>Aptas</th><th className="t">Acción</th></tr></thead>
            <tbody>{sum.lotes.length ? sum.lotes.map((l: any) => <tr key={l.id}><td>{l.id}</td><td className="t">{f(l.creado)}</td><td className={"t " + tdc} title={l.archivo}>{l.archivo}</td><td>{fmt(l.leidas)}</td><td>{fmt(l.nuevas)}</td><td>{fmt(l.omitidas)}</td><td>{fmt(l.aptas)}</td>
              <td className="t"><button className="text-xs text-muted underline" onClick={() => borrar(l.id)}>borrar carga</button></td></tr>)
              : <tr><td colSpan={8} className="t text-muted">Aún no hay cargas.</td></tr>}</tbody></table></Wrap>
          {sum.ultimas.length > 0 && <><h3 className="font-head text-sm font-bold text-ink">Últimas OT cargadas</h3><TablaOT filas={sum.ultimas} /></>}
        </>}
      </Panel>
    </>
  );
}

/** Tabla de OT con columnas de ancho fijo: no cambia de una vista previa a otra ni de una página de datos a otra. */
function TablaOT({ filas }: { filas: OtFila[] }) {
  return (
    <Wrap><table className="tbl w-full table-fixed"><Cols w={COLS_PREVIA} />
      <thead><tr><th className="t">id_ot</th><th className="t">Recibo</th><th className="t">Municipio</th><th className="t">Subzona</th><th className="t">Especialidad</th><th className="t">Complejidad</th><th>Target min</th><th>Días rest.</th><th>Apta</th></tr></thead>
      <tbody>{filas.map(o => <tr key={o.id_ot}>
        <td className={"t " + tdc} title={o.id_ot}>{o.id_ot}</td><td className={"t " + tdc} title={o.fecha_hora_recibo}>{o.fecha_hora_recibo}</td><td className={"t " + tdc} title={o.municipio}>{o.municipio}</td>
        <td className={"t " + tdc} title={o.subzona}>{o.subzona}</td><td className={"t " + tdc} title={o.especialidad_requerida}>{o.especialidad_requerida}</td><td className={"t " + tdc} title={o.complejidad_sintetica}>{o.complejidad_sintetica}</td>
        <td>{o.tiempo_target_min}</td><td className={o.dias_restantes_ans < 0 ? "text-bad" : ""}>{o.dias_restantes_ans}</td><td><span className={`pill ${o.apta_programacion ? "good" : "mute"}`}>{o.apta_programacion ? "sí" : "no"}</span></td></tr>)}</tbody></table></Wrap>
  );
}
