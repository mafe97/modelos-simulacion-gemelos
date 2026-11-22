/** Logo de Cuadriga: un rombo dividido en cuatro cuadrantes (las cuatro cuadrillas / los cuatro pasos del ciclo). */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Cuadriga" className="shrink-0">
      <path d="M16 2 L16 15 L3 15 Z" fill="var(--accent)" />
      <path d="M16 2 L29 15 L17 15 L17 2 Z" fill="var(--blue)" />
      <path d="M3 17 L15 17 L15 30 Z" fill="var(--blue)" opacity=".75" />
      <path d="M17 17 L29 17 L17 30 Z" fill="var(--accent)" opacity=".75" />
    </svg>
  );
}
export function Logo({ size = 28 }: { size?: number }) {
  return <span className="inline-flex items-center gap-2"><LogoMark size={size} /><span className="font-head font-extrabold tracking-tight text-ink" style={{ fontSize: size * 0.72 }}>Cuadriga</span></span>;
}
