import { getContexto } from "@/lib/portal";
import { ProdutoForm } from "@/components/ProdutoForm";
import { SemSite } from "../../SemSite";

export const metadata = { title: "Novo produto" };

export default async function NovoProdutoPage() {
  const { supabase, site, sessao } = await getContexto();
  if (!site) return <SemSite />;
  const { data: categorias } = await supabase.from("categories").select("id, nome").eq("site_id", site.id).order("ordem").order("nome");
  return <ProdutoForm categorias={categorias ?? []} podeExcluir={sessao.membership.role === "admin"} />;
}
