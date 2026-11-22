"use client";
import { createContext, useCallback, useContext, useState, type ReactNode, type PointerEvent } from "react";

interface TipState { x: number; y: number; html: string }
type Pt = { clientX: number; clientY: number };
const Ctx = createContext<{ show: (e: Pt, html: string) => void; hide: () => void }>({ show() {}, hide() {} });

export function TipProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<TipState | null>(null);
  const show = useCallback((e: Pt, html: string) => {
    const w = 260; let x = e.clientX + 14; const y = e.clientY + 14; if (x + w > innerWidth - 8) x = Math.max(8, e.clientX - w - 14); setT({ x, y, html });
  }, []);
  const hide = useCallback(() => setT(null), []);
  return (
    <Ctx.Provider value={{ show, hide }}>
      {children}
      {t && (
        <div role="tooltip" className="pointer-events-none fixed z-[100] max-w-[260px] rounded-lg border border-rule bg-panel px-2.5 py-1.5 text-xs leading-snug text-ink shadow-lg"
          style={{ left: t.x, top: t.y }} dangerouslySetInnerHTML={{ __html: t.html }} />
      )}
    </Ctx.Provider>
  );
}
/** Props para mostrar un tooltip al pasar el puntero sobre un elemento SVG. */
export function useTip() {
  const { show, hide } = useContext(Ctx);
  return (html: string) => ({ onPointerMove: (e: PointerEvent) => show(e, html), onPointerEnter: (e: PointerEvent) => show(e, html), onPointerLeave: hide });
}
export function useTipRaw() { return useContext(Ctx) }
