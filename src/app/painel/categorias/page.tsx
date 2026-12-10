import { getContexto } from "@/lib/portal";
import { CategoriasLista } from "./CategoriasLista";
import { SemSite } from "../SemSite";

export const metadata = { title: "Categorias" };

export default async function CategoriasPage() {
  const { supabase, site, sessao } = await getContexto();
  if (!site) return <SemSite />;
  const [{ data: cats }, { data: prods }] = await Promise.all([
    supabase.from("categories").select("id, nome, publicado").eq("site_id", site.id).order("ordem").order("nome"),
    supabase.from("products").select("category_id").eq("site_id", site.id),
  ]);
  const contagem = new Map<string, number>();
  (prods ?? []).forEach((p) => p.category_id && contagem.set(p.category_id, (contagem.get(p.category_id) ?? 0) + 1));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Categorias</h1>
          <p className="muted">Organize como os produtos aparecem no site.</p>
        </div>
      </div>
      <CategoriasLista
        podeExcluir={sessao.membership.role === "admin"}
        categorias={(cats ?? []).map((c) => ({ id: c.id, nome: c.nome, publicado: c.publicado, produtos: contagem.get(c.id) ?? 0 }))}
      />
    </>
  );
}
