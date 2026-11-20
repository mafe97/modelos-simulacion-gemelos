import { cifrasPortada } from "@/lib/landing";
import { Landing } from "@/components/landing";
export const dynamic = "force-dynamic";
export default async function Page() { return <Landing c={await cifrasPortada()} /> }
