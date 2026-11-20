"use client";
import { useEffect, useState } from "react";

/** Glosario con búsqueda: consulta la tabla `glosario` de PostgreSQL. */
export function Glosario() {
  const [q, setQ] = useState(""), [rows, setRows] = useState<{ termino: string; definicion: string }[]>([]);
  useEffect(() => { const t = setTimeout(() => fetch("/api/glosario?q=" + encodeURIComponent(q)).then(r => r.json()).then(setRows).catch(() => setRows([])), 150); return () => clearTimeout(t) }, [q]);
  return (
    <div className="grid gap-2">
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar término…" aria-label="Buscar en el glosario" className="w-full max-w-sm rounded-lg border border-rule bg-panel px-3 py-1.5 text-sm text-ink" />
      <dl className="grid gap-2">
        {rows.length ? rows.map(r => <div key={r.termino} className="rounded-lg border border-rule bg-panel p-2.5"><dt className="font-semibold text-ink" dangerouslySetInnerHTML={{ __html: r.termino }} /><dd className="m-0 text-sm text-ink2" dangerouslySetInnerHTML={{ __html: r.definicion }} /></div>) : <p className="text-sm text-muted">Sin resultados.</p>}
      </dl>
    </div>
  );
}
