import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { urlImagem } from "@/lib/portal";

/**
 * Catálogo público de um site — o que os sites dos clientes consultam.
 * - Sem login: usa a chave pública (anon) e a função get_public_catalog, que só devolve itens publicados.
 * - Nenhum dado interno (tenant, usuários, rascunhos) sai daqui.
 * - CORS aberto para leitura: o conteúdo já é público no site do cliente.
 * Limite de requisições por IP: Fase 5 (Cloudflare).
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

type Catalogo = {
  dominio: string;
  categorias: { id: string; nome: string }[];
  produtos: {
    id: string; categoria_id: string | null; nome: string; descricao: string; preco_centavos: number;
    disponivel: boolean; destaque: string; imagens: { path: string; alt: string }[];
  }[];
  informacoes: Record<string, unknown> | null;
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(_: Request, { params }: { params: Promise<{ siteKey: string }> }) {
  const { siteKey } = await params;
  if (!/^[a-f0-9]{24}$/.test(siteKey)) {
    return Response.json({ erro: "não encontrado" }, { status: 404, headers: CORS });
  }

  const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("get_public_catalog", { p_site_key: siteKey });
  if (error) {
    console.error("catalogo", error.code);
    return Response.json({ erro: "indisponível" }, { status: 503, headers: { ...CORS, "Cache-Control": "no-store" } });
  }
  if (!data) return Response.json({ erro: "não encontrado" }, { status: 404, headers: CORS });

  const c = data as Catalogo;
  const nomeCat = new Map(c.categorias.map((x) => [x.id, x.nome]));
  const corpo = {
    atualizado_em: new Date().toISOString(),
    categorias: c.categorias,
    produtos: c.produtos.map((p) => ({
      id: p.id,
      categoria_id: p.categoria_id,
      categoria: p.categoria_id ? nomeCat.get(p.categoria_id) ?? null : null,
      nome: p.nome,
      descricao: p.descricao,
      preco: p.preco_centavos / 100,
      disponivel: p.disponivel,
      destaque: p.destaque || null,
      imagens: p.imagens.map((i) => ({ url: urlImagem(i.path), alt: i.alt })),
    })),
    informacoes: c.informacoes,
  };

  return Response.json(corpo, {
    headers: {
      ...CORS,
      // Mudanças aparecem no site em até ~30 s; a Cloudflare pode servir a cópia enquanto atualiza.
      "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=300",
    },
  });
}
