import Link from "next/link";
import { fmt, pct } from "@/lib/fmt";
import { ContactoForm } from "@/components/contacto";
import { Logo } from "@/components/logo";

type C = Awaited<ReturnType<typeof import("@/lib/landing").cifrasPortada>>;

const PASOS = [
  ["01", "Observar", "La operación avanza día a día y el gemelo mantiene una copia sincronizada de las órdenes abiertas."],
  ["02", "Experimentar", "Antes de actuar, prueba varias reglas de programación sobre los mismos futuros posibles."],
  ["03", "Decidir", "Elige la alternativa con menor deuda ANS esperada y la aplica a las cuadrillas."],
  ["04", "Evaluar", "Compara lo predicho con lo ocurrido y aprende cuándo confiar en el gemelo."],
] as const;

const SECCIONES = [
  ["/demo", "Demo", "Avance la operación día a día, sincronice el gemelo y vea el despacho de las 40 cuadrillas.", "▶"],
  ["/cargar", "Cargar OT", "Suba un CSV con sus órdenes de trabajo, revíselo antes de enviarlo y vea cómo entra a la operación de la demo.", "⇪"],
  ["/ciudad", "Ciudad en vivo", "La jornada como una ciudad isométrica: camionetas que salen de su base, recorren las calles y atienden OT.", "▚"],
  ["/comparacion", "Comparación", "Siete reglas sobre 1.000 semanas pareadas, con percentiles, histogramas e IC 95 %.", "▦"],
  ["/tablero", "Tablero de decisión", "Una recomendación clara con su evidencia: qué regla usar y qué riesgo se asume.", "◎"],
  ["/guia", "Guía", "Guía, validación con datos 2026 y glosario.", "❡"],
  ["/acerca", "Acerca de", "El equipo de Cuadriga, con sus perfiles y roles.", "☺"],
  ["#contacto", "Contáctenos", "Cuéntenos su caso y agende una conversación sobre su operación.", "✉"],
] as const;

function Visual() {
  // Tablero de despacho estilizado: filas = cuadrillas, bloques = visitas
  const filas = [[0, 3, 0], [1, 2, 1], [0, 4, 2], [2, 2, 0], [1, 3, 1]];
  const col = ["bg-accent", "bg-blue", "bg-good"];
  return (
    <div aria-hidden className="relative">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-accent/30 via-blue/20 to-transparent blur-2xl" />
      <div className="relative rounded-2xl border border-rule bg-panel/90 p-4 shadow-2xl backdrop-blur">
        <div className="mb-3 flex items-center justify-between text-xs text-muted">
          <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-bad" /><i className="size-2.5 rounded-full bg-warn" /><i className="size-2.5 rounded-full bg-good" /></span>
          <span className="font-mono">gemelo · día hábil 12</span>
        </div>
        <div className="space-y-2">
          {filas.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-14 font-mono text-[10px] text-muted">Cuad. {i + 1}</span>
              <div className="flex h-6 flex-1 gap-1 rounded bg-band p-0.5">
                {f.map((c, j) => <i key={j} className={`${col[c]} block rounded-sm opacity-90`} style={{ flex: (j + i) % 3 + 1 }} />)}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[["Deuda ANS", "−22 %"], ["Apoyos", "3"], ["Vigente", "✓"]].map(([l, v]) => (
            <div key={l} className="rounded-lg bg-band py-2"><b className="block font-mono text-lg text-ink">{v}</b><span className="text-[10px] text-muted">{l}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Landing({ c }: { c: C }) {
  const max = Math.max(...c.modos.map(m => m.deuda_ANS), 1);
  return (
    <div className="overflow-x-clip">
      {/* HERO */}
      <section className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_75%_0%,var(--accent-soft),transparent),radial-gradient(50%_40%_at_0%_30%,var(--blue-soft),transparent)]" />
        <div className="gut mx-auto grid max-w-[1180px] items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="pill acc">Gemelo digital · Programación de cuadrillas</span>
            <h1 className="mt-5 font-head text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Decida <span className="text-accent">antes</span> de despachar, no después de incumplir.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink2">
              Una réplica virtual de su operación que prueba reglas de programación sobre miles de futuros posibles y le dice cuál reduce más los incumplimientos ANS de sus órdenes de trabajo.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/demo" className="btn btn-primary !px-6 !py-3 !text-[1.0625rem] shadow-lg shadow-accent/25">Abrir demo →</Link>
              <Link href="/comparacion" className="btn !px-6 !py-3 !text-[1.0625rem]">Ver la evidencia</Link>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4">
              {[[fmt(c.ot), "órdenes de trabajo"], [fmt(c.cuadrillas), "cuadrillas"], [fmt(c.semanas), "semanas simuladas"]].map(([v, l]) => (
                <div key={l}><dt className="sr-only">{l}</dt><dd className="font-head text-3xl font-extrabold text-ink">{v}</dd><span className="text-xs text-muted">{l}</span></div>
              ))}
            </dl>
          </div>
          <Visual />
        </div>
      </section>

      {/* PROBLEMA */}
      <section className="border-y border-rule bg-band">
        <div className="gut mx-auto grid max-w-[1180px] gap-8 py-14 md:grid-cols-3">
          {[["El problema", "Las OT llegan sin parar y cada día hay que decidir quién atiende qué. Con FIFO, las urgentes esperan."], ["La idea", "Un gemelo copia el estado real, ensaya alternativas con los mismos escenarios y elige con evidencia."], ["El resultado", "Menos órdenes vencidas con los mismos recursos, y un registro de por qué se decidió así."]].map(([t, d]) => (
            <div key={t}><h2 className="font-head text-lg font-bold text-ink">{t}</h2><p className="mt-2 text-ink2">{d}</p></div>
          ))}
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section id="como" className="gut mx-auto max-w-[1180px] scroll-mt-20 py-20">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Cómo funciona</p>
        <h2 className="mt-2 max-w-2xl font-head text-3xl font-extrabold text-ink sm:text-4xl">Un ciclo de cuatro pasos que se repite cada día hábil</h2>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(([n, t, d]) => (
            <li key={n} className="group rounded-2xl border border-rule bg-panel p-5 transition hover:-translate-y-1 hover:shadow-xl">
              <span className="font-mono text-sm font-bold text-accent">{n}</span>
              <h3 className="mt-3 font-head text-xl font-bold text-ink">{t}</h3>
              <p className="mt-2 text-sm text-ink2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* RESULTADOS */}
      <section id="resultados" className="bg-band py-20">
        <div className="gut mx-auto grid max-w-[1180px] items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Resultados</p>
            <h2 className="mt-2 font-head text-3xl font-extrabold text-ink sm:text-4xl">
              {c.deudaMenos != null ? <>Hasta {fmt(c.deudaMenos, 0)} % menos deuda ANS que FIFO</> : "Menos deuda ANS que FIFO"}
            </h2>
            <p className="mt-4 text-ink2">
              {c.incFifo != null && c.incOpt != null && <>Con las 40 cuadrillas actuales, el incumplimiento semanal baja de <b className="text-ink">{pct(c.incFifo)}</b> (FIFO) a <b className="text-ink">{pct(c.incOpt)}</b> (regla optimizada). </>}
              Cifras calculadas sobre 1.000 semanas pareadas y validadas con datos reales de 2026.
            </p>
            <Link href="/tablero" className="btn btn-primary mt-6 !px-5 !py-2.5">Ir al tablero de decisión</Link>
          </div>
          <div className="rounded-2xl border border-rule bg-panel p-6 shadow-lg">
            <h3 className="font-head font-bold text-ink">Deuda ANS al final del periodo</h3>
            <p className="text-xs text-muted">Menor es mejor · promedio de réplicas</p>
            <ul className="mt-5 space-y-4">
              {[...c.modos].sort((a, b) => b.deuda_ANS - a.deuda_ANS).map(m => (
                <li key={m.modo}>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-ink2">{m.modo}</span><b className="font-mono text-ink">{fmt(m.deuda_ANS)}</b></div>
                  <div className="h-3 overflow-hidden rounded-full bg-band"><i className={`block h-full rounded-full ${m.modo.startsWith("FIFO") ? "bg-base" : "bg-accent"}`} style={{ width: (m.deuda_ANS / max) * 100 + "%" }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SECCIONES */}
      <section className="gut mx-auto max-w-[1180px] py-20">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Explore la plataforma</p>
        <h2 className="mt-2 font-head text-3xl font-extrabold text-ink sm:text-4xl">Todo lo que necesita para decidir y sustentar</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {SECCIONES.map(([h, t, d, ic]) => (
            <Link key={h} href={h} className="group flex gap-4 rounded-2xl border border-rule bg-panel p-6 transition hover:border-accent hover:shadow-xl">
              <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-xl text-accent">{ic}</span>
              <span><b className="font-head text-lg text-ink">{t} <span className="inline-block text-accent transition group-hover:translate-x-1">→</span></b><span className="mt-1 block text-sm text-ink2">{d}</span></span>
            </Link>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="gut mx-auto max-w-[1180px] pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-accent to-accent-2 px-8 py-14 text-center text-on-accent">
          <h2 className="font-head text-3xl font-extrabold sm:text-4xl">Pruebe el gemelo con su propia semilla</h2>
          <p className="mx-auto mt-3 max-w-xl opacity-90">Avance la operación, sincronice y compare reglas en menos de un minuto.</p>
          <Link href="/demo" className="mt-7 inline-block rounded-lg bg-panel px-7 py-3 font-semibold text-ink shadow-lg transition hover:scale-105">Abrir demo</Link>
        </div>
      </section>

      {/* CONTACTO */}
      <section id="contacto" className="scroll-mt-20 border-t border-rule bg-band py-20">
        <div className="gut mx-auto grid max-w-[1180px] items-start gap-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Contáctenos</p>
            <h2 className="mt-2 font-head text-3xl font-extrabold text-ink sm:text-4xl">Llevemos Cuadriga a su operación</h2>
            <p className="mt-4 text-ink2">Si programa cuadrillas para órdenes de trabajo con plazos ANS, podemos calibrar el gemelo con sus datos y mostrarle qué regla de despacho le conviene. Escríbanos y le respondemos.</p>
            <ul className="mt-6 space-y-2 text-sm text-ink2">
              <li>• Calibración con sus órdenes de trabajo y cuadrillas</li>
              <li>• Demo guiada con su propio escenario</li>
              <li>• Informe de decisión con la evidencia</li>
            </ul>
          </div>
          <ContactoForm />
        </div>
      </section>

      <footer className="border-t border-rule py-8 text-center text-xs text-muted">
        <div className="mb-3 flex justify-center"><Logo size={24} /></div>
        Cuadriga · Modelos y Simulación · I.U. Pascual Bravo · Datos sintéticos calibrados con el caso 2025 y validados con 2026
      </footer>
    </div>
  );
}
