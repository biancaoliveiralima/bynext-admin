import Link from "next/link";
import { getContexto, urlImagem } from "@/lib/portal";
import { EmptyState } from "@/components/ui";
import { ProdutosLista, type LinhaProduto } from "./ProdutosLista";
import { SemSite } from "../SemSite";

export const metadata = { title: "Produtos" };

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ excluido?: string }> }) {
  const { excluido } = await searchParams;
  const { supabase, site } = await getContexto();
  if (!site) return <SemSite />;

  const [{ data: produtos }, { data: categorias }] = await Promise.all([
    supabase.from("products")
      .select("id, nome, preco_centavos, publicado, disponivel, destaque, category_id, product_images(storage_path, ordem)")
      .eq("site_id", site.id).order("ordem").order("nome"),
    supabase.from("categories").select("id, nome").eq("site_id", site.id).order("ordem").order("nome"),
  ]);

  const nomeCat = new Map((categorias ?? []).map((c) => [c.id, c.nome]));
  const linhas: LinhaProduto[] = (produtos ?? []).map((p) => {
    const foto = [...(p.product_images ?? [])].sort((a, b) => a.ordem - b.ordem)[0];
    return {
      id: p.id, nome: p.nome, preco: p.preco_centavos, publicado: p.publicado, disponivel: p.disponivel,
      destaque: p.destaque, categoria: p.category_id ? nomeCat.get(p.category_id) ?? "" : "",
      foto: foto ? urlImagem(foto.storage_path) : null,
    };
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Produtos</h1>
          <p className="muted">O que aparece no cardápio do seu site.</p>
        </div>
        <Link href="/painel/produtos/novo" className="btn btn-primary">Adicionar produto</Link>
      </div>
      {excluido && <div className="alert alert-ok" style={{ marginBottom: 16 }}>Produto excluído.</div>}
      <section className="panel">
        {linhas.length === 0 ? (
          <EmptyState icon="box" title="Seu cardápio ainda está vazio" text="Adicione o primeiro produto. Ele aparece no site assim que você salvar."
            action={<Link href="/painel/produtos/novo" className="btn btn-primary">Adicionar produto</Link>} />
        ) : (
          <ProdutosLista produtos={linhas} categorias={(categorias ?? []).map((c) => c.nome)} />
        )}
      </section>
    </>
  );
}
