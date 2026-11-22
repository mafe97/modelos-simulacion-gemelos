"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSim } from "@/lib/store";
import { RN } from "@/lib/fmt";

const TABS = [["/simulador", "Simulador"], ["/comparacion", "Comparación"], ["/tablero", "Tablero de decisión"], ["/documentos", "Documentos"], ["/historial", "Historial"]] as const;
const HERO: Record<string, [string, string, string]> = {
  "/simulador": ["Simulador", "Opere el gemelo día a día", "Avance la operación, sincronice la copia y deje que el gemelo compare reglas de programación sobre los mismos futuros posibles."],
  "/comparacion": ["Comparación", "Siete reglas, 1.000 semanas pareadas", "Percentiles, histogramas y diferencias frente a FIFO con intervalo de confianza del 95 %."],
  "/tablero": ["Tablero de decisión", "Qué regla usar y qué riesgo se asume", "Indicadores del estado actual, metas editables y una recomendación respaldada por la evidencia."],
  "/documentos": ["Documentos", "Guía, validación y glosario", "Todo lo necesario para entender, sustentar y reproducir el gemelo."],
  "/historial": ["Historial", "Lo que la plataforma ha guardado", "Corridas, validaciones, decisiones y notas, almacenadas en PostgreSQL."],
};
const THEMES = ["sistema", "claro", "oscuro"] as const;

function ThemeButton() {
  const [i, setI] = useState(0);
  useEffect(() => { try { const t = localStorage.getItem("gemelo-tema"); const k = THEMES.indexOf(t as any); if (k > 0) setI(k) } catch {} }, []);
  const next = () => {
    const k = (i + 1) % 3, r = document.documentElement; setI(k);
    if (k === 0) r.removeAttribute("data-theme"); else r.setAttribute("data-theme", k === 1 ? "light" : "dark");
    try { localStorage.setItem("gemelo-tema", THEMES[k]) } catch {}
  };
  return <button type="button" onClick={next} aria-label="Cambiar tema claro u oscuro" className="btn ml-auto">Tema: {THEMES[i]}</button>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), s = useSim(), R = s.R, st = s.E.estado(R.ots, R.dia), ant = s.antig;
  const chip = ant === null ? ["warn", "Sin sincronizar"] : ant === 0 ? ["good", "Gemelo vigente"] : ["bad", `Copia desactualizada · ${ant} día${ant > 1 ? "s" : ""}`];
  if (path === "/") return (
    <>
      <header className="sticky top-0 z-50 border-b border-rule bg-panel/80 backdrop-blur">
        <div className="gut mx-auto flex max-w-[1180px] items-center gap-4 py-3">
          <Link href="/" className="font-head text-lg font-extrabold text-ink"><span className="text-accent">◆</span> Gemelo de OT</Link>
          <nav aria-label="Portada" className="ml-4 hidden gap-1 md:flex">
            {[["#como", "Cómo funciona"], ["#resultados", "Resultados"], ["/documentos", "Documentos"]].map(([h, n]) => <a key={h} href={h} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-ink2 hover:bg-band hover:text-ink">{n}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-2"><ThemeButton /><Link href="/simulador" className="btn btn-primary">Abrir simulador</Link></div>
        </div>
      </header>
      {children}
    </>
  );
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-rule bg-panel/80 backdrop-blur">
        <div className="gut mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-2 py-2">
          <Link href="/" className="min-w-0">
            <span className="block font-mono text-[10.5px] uppercase tracking-widest text-muted">Taller Final · Modelos y Simulación · I.U. Pascual Bravo</span>
            <h1 className="font-head text-xl font-bold leading-tight text-ink">Plataforma Gemelo de OT</h1>
          </Link>
          <nav aria-label="Secciones" className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
            {TABS.map(([h, n]) => {
              const on = path.startsWith(h);
              return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? "bg-accent text-on-accent" : "text-ink hover:bg-band"}`}>{n}</Link>;
            })}
          </nav>
          <ThemeButton />
        </div>
      </header>
      <div className="border-b border-rule bg-band/60">
        <div className="gut mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-1 py-1.5 text-[13px] text-ink2">
          <span className={`pill ${chip[0]}`}>{chip[1]}</span>
          <span>Día hábil <b className="font-mono text-ink">{R.dia}</b></span>
          <span>Regla en operación <b className="text-ink">{RN[R.rule].split(" (")[0]}</b></span>
          <span>Cuadrillas <b className="font-mono text-ink">{s.crews().n}</b></span>
          <span>Deuda ANS <b className="font-mono text-ink">{R.tarde + st.ven}</b></span>
          <span>Copia del día <b className="font-mono text-ink">{s.G.dia ?? "—"}</b></span>
        </div>
      </div>
      {(() => { const k = Object.keys(HERO).find(h => path.startsWith(h)); if (!k) return null; const [e, t, d] = HERO[k]; return (
        <section className="relative overflow-hidden border-b border-rule">
          <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_120%_at_85%_0%,var(--accent-soft),transparent),radial-gradient(40%_100%_at_0%_100%,var(--blue-soft),transparent)]" />
          <div className="gut mx-auto max-w-[1280px] py-8 md:py-10">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">{e}</p>
            <h2 className="mt-1 font-head text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{t}</h2>
            <p className="mt-2 max-w-2xl text-ink2">{d}</p>
          </div>
        </section>); })()}
      <main className="gut mx-auto grid max-w-[1280px] min-w-0 grid-cols-[minmax(0,1fr)] gap-5 py-8">{children}</main>
      <footer className="border-t border-rule py-8 text-center text-xs text-muted">Taller Final · Modelos y Simulación · I.U. Pascual Bravo · <Link href="/" className="underline hover:text-ink">Volver al inicio</Link></footer>
    </>
  );
}
