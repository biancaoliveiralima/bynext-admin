import { notFound } from "next/navigation";
import { z } from "zod";
import { getContexto, urlImagem } from "@/lib/portal";
import { ProdutoForm } from "@/components/ProdutoForm";
import { SemSite } from "../../SemSite";

export const metadata = { title: "Editar produto" };

export default async function EditarProdutoPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const [{ id }, { novo }] = await Promise.all([params, searchParams]);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { supabase, site, sessao } = await getContexto();
  if (!site) return <SemSite />;

  const [{ data: p }, { data: categorias }] = await Promise.all([
    supabase.from("products")
      .select("id, nome, preco_centavos, category_id, descricao, destaque, ordem, publicado, disponivel, product_images(id, storage_path, ordem)")
      .eq("id", id).eq("site_id", site.id).maybeSingle(),
    supabase.from("categories").select("id, nome").eq("site_id", site.id).order("ordem").order("nome"),
  ]);
  if (!p) notFound(); // produto de outra empresa: a RLS não devolve nada → 404

  return (
    <ProdutoForm
      novo={Boolean(novo)}
      podeExcluir={sessao.membership.role === "admin"}
      categorias={categorias ?? []}
      produto={{
        id: p.id, nome: p.nome, preco: p.preco_centavos, categoriaId: p.category_id, descricao: p.descricao,
        destaque: p.destaque, ordem: p.ordem, publicado: p.publicado, disponivel: p.disponivel,
        fotos: [...(p.product_images ?? [])].sort((a, b) => a.ordem - b.ordem).map((f) => ({ id: f.id, url: urlImagem(f.storage_path) })),
      }}
    />
  );
}
