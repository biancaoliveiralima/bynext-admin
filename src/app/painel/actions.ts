"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BUCKET, getContexto, precoParaCentavos } from "@/lib/portal";

/**
 * Ações do portal do cliente.
 * - Empresa e site vêm SEMPRE do servidor (vínculo no banco), nunca do formulário.
 * - Toda escrita usa a sessão do usuário → passa pela RLS (barreira final).
 * - Mensagens genéricas; o detalhe técnico fica só no log do servidor.
 */
export type Estado = { erro?: string; ok?: string } | undefined;

const uuid = z.string().uuid();
const MAX_FOTOS = 6;
const MAX_BYTES = 5 * 1024 * 1024;

async function contextoComSite() {
  const ctx = await getContexto();
  if (!ctx.site) throw new Error("Nenhum site cadastrado para esta empresa.");
  return ctx as typeof ctx & { site: NonNullable<typeof ctx.site> };
}

function falha(onde: string, code?: string): Estado {
  console.error(onde, code);
  if (code === "42501") return { erro: "Você não tem permissão para fazer isso. Peça ao administrador da sua empresa." };
  return { erro: "Não foi possível salvar. Tente novamente." };
}

/* ------------------------------- Produtos ------------------------------- */

const produtoSchema = z.object({
  id: uuid.optional(),
  nome: z.string().trim().min(1, "Informe o nome do produto.").max(120, "Nome muito longo (máx. 120)."),
  preco: z.string(),
  categoria: z.union([uuid, z.literal("")]),
  descricao: z.string().trim().max(600, "Descrição muito longa (máx. 600)."),
  destaque: z.string().trim().max(30, "Etiqueta muito longa (máx. 30)."),
  ordem: z.coerce.number().int().min(0).max(9999),
  publicado: z.boolean(),
  disponivel: z.boolean(),
});

export async function salvarProduto(_: Estado, form: FormData): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  const parsed = produtoSchema.safeParse({
    id: form.get("id") || undefined,
    nome: form.get("nome") ?? "",
    preco: String(form.get("preco") ?? ""),
    categoria: form.get("categoria") ?? "",
    descricao: form.get("descricao") ?? "",
    destaque: form.get("destaque") ?? "",
    ordem: form.get("ordem") || 0,
    publicado: form.get("publicado") === "on",
    disponivel: form.get("disponivel") === "on",
  });
  if (!parsed.success) return { erro: parsed.error.issues[0].message };
  const d = parsed.data;
  const preco = precoParaCentavos(d.preco);
  if (preco === null) return { erro: "Preço inválido. Use apenas números, por exemplo 32,90." };

  const valores = {
    nome: d.nome, descricao: d.descricao, destaque: d.destaque, ordem: d.ordem,
    preco_centavos: preco, category_id: d.categoria || null, publicado: d.publicado, disponivel: d.disponivel,
  };

  if (d.id) {
    const { data, error } = await supabase.from("products").update(valores)
      .eq("id", d.id).eq("site_id", site.id).select("id");
    if (error) return falha("salvarProduto.update", error.code);
    if (!data?.length) return { erro: "Produto não encontrado." };
    revalidatePath("/painel", "layout");
    return { ok: "Alterações salvas." };
  }

  const { data, error } = await supabase.from("products").insert({ ...valores, site_id: site.id }).select("id").single();
  if (error || !data) return falha("salvarProduto.insert", error?.code);
  revalidatePath("/painel", "layout");
  redirect(`/painel/produtos/${data.id}?novo=1`);
}

export async function alternarDisponivel(id: string, disponivel: boolean): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  if (!uuid.safeParse(id).success) return { erro: "Produto inválido." };
  const { data, error } = await supabase.from("products").update({ disponivel: Boolean(disponivel) })
    .eq("id", id).eq("site_id", site.id).select("id");
  if (error) return falha("alternarDisponivel", error.code);
  if (!data?.length) return { erro: "Produto não encontrado." };
  revalidatePath("/painel", "layout");
  return { ok: "ok" };
}

export async function excluirProduto(id: string): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  if (!uuid.safeParse(id).success) return { erro: "Produto inválido." };
  const { data: fotos } = await supabase.from("product_images").select("storage_path").eq("product_id", id);
  const { data, error } = await supabase.from("products").delete().eq("id", id).eq("site_id", site.id).select("id");
  if (error) return falha("excluirProduto", error.code);
  if (!data?.length) return { erro: "Só o administrador da empresa pode excluir produtos." };
  if (fotos?.length) await supabase.storage.from(BUCKET).remove(fotos.map((f) => f.storage_path));
  revalidatePath("/painel", "layout");
  redirect("/painel/produtos?excluido=1");
}

/* -------------------------------- Fotos -------------------------------- */

/** Confere o conteúdo real do arquivo (não confia no nome nem no tipo informado pelo navegador). */
function tipoReal(b: Uint8Array): "jpg" | "png" | "webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  const txt = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (txt(0, 4) === "RIFF" && txt(8, 4) === "WEBP") return "webp";
  return null;
}
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function enviarFoto(_: Estado, form: FormData): Promise<Estado> {
  const { supabase, site, sessao } = await contextoComSite();
  const produtoId = String(form.get("produtoId") ?? "");
  const arquivo = form.get("foto");
  if (!uuid.safeParse(produtoId).success) return { erro: "Produto inválido." };
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha uma foto." };
  if (arquivo.size > MAX_BYTES) return { erro: "A foto passa de 5 MB. Reduza o tamanho e tente de novo." };

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = tipoReal(bytes);
  if (!tipo) return { erro: "Formato não aceito. Envie uma foto JPG, PNG ou WebP." };

  // O produto precisa ser deste site (RLS + filtro explícito).
  const { data: produto } = await supabase.from("products").select("id").eq("id", produtoId).eq("site_id", site.id).maybeSingle();
  if (!produto) return { erro: "Produto não encontrado." };
  const { count } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", produtoId);
  if ((count ?? 0) >= MAX_FOTOS) return { erro: `Cada produto pode ter até ${MAX_FOTOS} fotos.` };

  // Caminho gerado no servidor: pasta da empresa + nome aleatório (nada vem do nome do arquivo).
  const path = `${sessao.membership.tenantId}/${produtoId}/${crypto.randomUUID()}.${tipo}`;
  const { error: eUp } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: MIME[tipo], upsert: false });
  if (eUp) return falha("enviarFoto.upload", (eUp as { statusCode?: string }).statusCode);

  const { error } = await supabase.from("product_images").insert({ product_id: produtoId, storage_path: path, alt: "", ordem: count ?? 0 });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return falha("enviarFoto.insert", error.code);
  }
  revalidatePath("/painel", "layout");
  return { ok: "Foto adicionada." };
}

export async function excluirFoto(fotoId: string): Promise<Estado> {
  const { supabase } = await contextoComSite();
  if (!uuid.safeParse(fotoId).success) return { erro: "Foto inválida." };
  const { data: foto } = await supabase.from("product_images").select("id, storage_path").eq("id", fotoId).maybeSingle();
  if (!foto) return { erro: "Foto não encontrada." };
  const { data, error } = await supabase.from("product_images").delete().eq("id", fotoId).select("id");
  if (error) return falha("excluirFoto", error.code);
  if (!data?.length) return { erro: "Foto não encontrada." };
  await supabase.storage.from(BUCKET).remove([foto.storage_path]);
  revalidatePath("/painel", "layout");
  return { ok: "Foto removida." };
}

/* ------------------------------ Categorias ------------------------------ */

export async function criarCategoria(_: Estado, form: FormData): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  const nome = z.string().trim().min(1, "Informe o nome.").max(60, "Nome muito longo (máx. 60).").safeParse(form.get("nome") ?? "");
  if (!nome.success) return { erro: nome.error.issues[0].message };
  const { count } = await supabase.from("categories").select("id", { count: "exact", head: true }).eq("site_id", site.id);
  const { error } = await supabase.from("categories").insert({ site_id: site.id, nome: nome.data, ordem: count ?? 0 });
  if (error) return falha("criarCategoria", error.code);
  revalidatePath("/painel", "layout");
  return { ok: "Categoria criada." };
}

export async function renomearCategoria(id: string, nome: string): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  const p = z.object({ id: uuid, nome: z.string().trim().min(1).max(60) }).safeParse({ id, nome });
  if (!p.success) return { erro: "Nome inválido (1 a 60 caracteres)." };
  const { data, error } = await supabase.from("categories").update({ nome: p.data.nome }).eq("id", p.data.id).eq("site_id", site.id).select("id");
  if (error) return falha("renomearCategoria", error.code);
  if (!data?.length) return { erro: "Categoria não encontrada." };
  revalidatePath("/painel", "layout");
  return { ok: "Categoria renomeada." };
}

export async function alternarCategoria(id: string, publicado: boolean): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  if (!uuid.safeParse(id).success) return { erro: "Categoria inválida." };
  const { data, error } = await supabase.from("categories").update({ publicado: Boolean(publicado) }).eq("id", id).eq("site_id", site.id).select("id");
  if (error) return falha("alternarCategoria", error.code);
  if (!data?.length) return { erro: "Categoria não encontrada." };
  revalidatePath("/painel", "layout");
  return { ok: "ok" };
}

export async function excluirCategoria(id: string): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  if (!uuid.safeParse(id).success) return { erro: "Categoria inválida." };
  const { data, error } = await supabase.from("categories").delete().eq("id", id).eq("site_id", site.id).select("id");
  if (error) return falha("excluirCategoria", error.code);
  if (!data?.length) return { erro: "Só o administrador da empresa pode excluir categorias." };
  revalidatePath("/painel", "layout");
  return { ok: "Categoria excluída." };
}

/* ------------------------- Informações do negócio ------------------------- */

const opcional = (max: number) => z.string().trim().max(max).transform((v) => v || null);

export async function salvarInformacoes(_: Estado, form: FormData): Promise<Estado> {
  const { supabase, site } = await contextoComSite();
  const parsed = z.object({
    whatsapp: opcional(30).refine((v) => !v || /^[\d\s()+-]{8,30}$/.test(v), "WhatsApp inválido. Ex.: (19) 98459-6836"),
    telefone: opcional(30).refine((v) => !v || /^[\d\s()+-]{8,30}$/.test(v), "Telefone inválido."),
    instagram: opcional(60).refine((v) => !v || /^@?[A-Za-z0-9._]{1,30}$/.test(v), "Instagram inválido. Ex.: @seunegocio"),
    endereco: opcional(200),
    horarios: opcional(500),
    fechado_temporariamente: z.boolean(),
  }).safeParse({
    whatsapp: form.get("whatsapp") ?? "",
    telefone: form.get("telefone") ?? "",
    instagram: form.get("instagram") ?? "",
    endereco: form.get("endereco") ?? "",
    horarios: form.get("horarios") ?? "",
    fechado_temporariamente: form.get("fechado") === "on",
  });
  if (!parsed.success) return { erro: parsed.error.issues[0].message };

  const { data: existe } = await supabase.from("business_info").select("site_id").eq("site_id", site.id).maybeSingle();
  const { error } = existe
    ? await supabase.from("business_info").update(parsed.data).eq("site_id", site.id)
    : await supabase.from("business_info").insert({ ...parsed.data, site_id: site.id });
  if (error) return falha("salvarInformacoes", error.code);
  revalidatePath("/painel", "layout");
  return { ok: "Informações salvas. O site já mostra os dados novos." };
}
