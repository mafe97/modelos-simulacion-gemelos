import { stats } from "@/lib/stats";
import { Comparacion } from "@/components/comparacion";
export const dynamic = "force-dynamic";
export const metadata = { title: "Comparación · Cuadriga" };
export default async function Page() { return <Comparacion S={await stats()} /> }
