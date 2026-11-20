"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSim } from "@/lib/store";
import { RN } from "@/lib/fmt";

const TABS = [["/", "Simulador"], ["/comparacion", "Comparación"], ["/tablero", "Tablero de decisión"], ["/documentos", "Documentos"], ["/historial", "Historial"]] as const;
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
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-rule bg-panel">
        <div className="gut mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-2 py-2">
          <div className="min-w-0">
            <span className="block font-mono text-[10.5px] uppercase tracking-widest text-muted">Taller Final · Modelos y Simulación · I.U. Pascual Bravo</span>
            <h1 className="font-head text-xl font-bold leading-tight text-ink">Plataforma Gemelo de OT</h1>
          </div>
          <nav aria-label="Secciones" className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
            {TABS.map(([h, n]) => {
              const on = h === "/" ? path === "/" : path.startsWith(h);
              return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? "bg-accent text-on-accent" : "text-ink hover:bg-band"}`}>{n}</Link>;
            })}
          </nav>
          <ThemeButton />
        </div>
      </header>
      <div className="border-b border-rule bg-band">
        <div className="gut mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-1 py-1.5 text-[13px] text-ink2">
          <span className={`pill ${chip[0]}`}>{chip[1]}</span>
          <span>Día hábil <b className="font-mono text-ink">{R.dia}</b></span>
          <span>Regla en operación <b className="text-ink">{RN[R.rule].split(" (")[0]}</b></span>
          <span>Cuadrillas <b className="font-mono text-ink">{s.crews().n}</b></span>
          <span>Deuda ANS <b className="font-mono text-ink">{R.tarde + st.ven}</b></span>
          <span>Copia del día <b className="font-mono text-ink">{s.G.dia ?? "—"}</b></span>
        </div>
      </div>
      <main className="gut mx-auto grid max-w-[1280px] min-w-0 grid-cols-[minmax(0,1fr)] gap-4 py-5">{children}</main>
    </>
  );
}
