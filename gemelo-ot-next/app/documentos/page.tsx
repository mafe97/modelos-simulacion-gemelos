import { q } from "@/lib/db";
import { Glosario } from "@/components/glosario";
export const dynamic = "force-dynamic";
export const metadata = { title: "Documentos · Plataforma Gemelo de OT" };
export default async function Page() {
  const docs = await q<{ slug: string; titulo: string; html: string }>(`SELECT slug, titulo, html FROM documentos ORDER BY orden`);
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Contenido" className="flex flex-wrap gap-1 self-start rounded-2xl border border-rule bg-panel p-2 shadow-sm lg:sticky lg:top-28 lg:flex-col">
        {docs.map(d => <a key={d.slug} href={"#" + d.slug} className="rounded-md px-2 py-1 text-sm text-ink2 hover:bg-band hover:text-ink">{d.titulo}</a>)}
      </nav>
      <article className="prose-doc min-w-0">
        {docs.map(d => (
          <section key={d.slug} id={d.slug} className="scroll-mt-28">
            <h2>{d.titulo}</h2>
            {d.slug === "d-glosario" ? <Glosario /> : <div dangerouslySetInnerHTML={{ __html: d.html }} />}
          </section>
        ))}
      </article>
    </div>
  );
}
