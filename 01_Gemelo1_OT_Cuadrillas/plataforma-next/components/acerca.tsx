import { EQUIPO, avatarRects, type Avatar } from "@/lib/equipo";
import { Panel } from "@/components/ui";

/** Muñeco de píxeles de estilo isométrico, dibujado aquí (no usa imágenes ni personajes de Habbo). */
export function Muneco({ a, nombre, size = 140 }: { a: Avatar; nombre: string; size?: number }) {
  return (
    <svg role="img" aria-label={`Avatar de ${nombre}`} viewBox="0 0 44 44" width={size} height={size} shapeRendering="crispEdges" className="mx-auto block">
      <rect width="44" height="44" rx="6" fill={a.fondo} />
      <path d="M22 28 L42 38 L22 48 L2 38Z" fill="#00000026" /><path d="M22 26 L40 35 L22 44 L4 35Z" fill="#ffffff66" stroke="#00000022" strokeWidth=".4" />
      <g transform="translate(12 3) scale(.9)">{avatarRects(a).map(([x, y, w, h, c], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={c} />)}</g>
    </svg>
  );
}

export function Acerca() {
  return (
    <>
      <Panel title="El equipo" tag={<span className="pill warn">Perfiles ficticios</span>}>
        <ul className="grid gap-5 md:grid-cols-3">
          {EQUIPO.map(p => (
            <li key={p.id} className="flex flex-col rounded-2xl border border-rule bg-panel p-5 shadow-sm">
              <Muneco a={p.avatar} nombre={p.nombre} />
              <h3 className="mt-4 font-head text-xl font-extrabold text-ink">{p.nombre}</h3>
              <p className="text-sm font-semibold text-accent">{p.rol}</p>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted">{p.area}</p>
              <p className="mt-3 text-sm italic text-ink2">{p.lema}</p>
              <p className="mt-2 text-sm text-ink2">{p.sobre}</p>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
                {p.datos.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="truncate font-semibold text-ink" title={v}>{v}</dd></div>)}
              </dl>
              <ul className="mt-3 grid gap-1.5" aria-label={`Habilidades de ${p.nombre}`}>
                {p.habilidades.map(([h, n]) => (
                  <li key={h} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[13px] text-ink2">
                    <span className="truncate" title={h}>{h}</span>
                    <span role="img" aria-label={`${n} de 5`} className="flex gap-0.5">{[0, 1, 2, 3, 4].map(i => <i key={i} className={`block h-2 w-3.5 rounded-sm ${i < n ? "bg-accent" : "bg-band"}`} />)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Sobre Cuadriga">
        <p className="max-w-[72ch] text-ink2">Cuadriga es un gemelo digital de cuadrillas de trabajo: reproduce la operación día a día, prueba reglas de programación sobre los mismos futuros posibles y recomienda cuál usar. Es un proyecto del curso Modelos y Simulación de la I.U. Pascual Bravo.</p>
      </Panel>
    </>
  );
}
