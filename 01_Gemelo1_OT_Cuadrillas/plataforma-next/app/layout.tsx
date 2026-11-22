import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SimProvider } from "@/lib/store";
import { TipProvider } from "@/components/tip";
import { Shell } from "@/components/shell";

export const metadata: Metadata = { title: "Cuadriga · Gemelo digital de cuadrillas", description: "Gemelo digital de la programación de cuadrillas: demo, comparación estadística, tablero de decisión y guía." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

const themeInit = `try{var t=localStorage.getItem("gemelo-tema");if(t==="claro")document.documentElement.setAttribute("data-theme","light");if(t==="oscuro")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body className="font-ui antialiased">
        <TipProvider><SimProvider><Shell>{children}</Shell></SimProvider></TipProvider>
      </body>
    </html>
  );
}
