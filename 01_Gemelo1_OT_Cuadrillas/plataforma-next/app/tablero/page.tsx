import { stats } from "@/lib/stats";
import { Tablero } from "@/components/tablero";
export const dynamic = "force-dynamic";
export const metadata = { title: "Tablero de decisión · Plataforma Gemelo de OT" };
export default async function Page() { return <Tablero S={await stats()} /> }
