"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/auth";
import { enviarEmailDeAcesso, gerarSenhaProvisoria, marcaProvisoria, VALIDADE_HORAS } from "@/lib/acesso";
import { createAuthAdminClient, createClient } from "@/lib/supabase/server";

/** `senha` só volta quando o e-mail NÃO pôde ser enviado: a tela mostra uma única vez. */
export type ActionState = { erro?: string; ok?: string; senha?: string; email?: string; tenantId?: string } | undefined;

const uuid = z.string().uuid();
const MODULOS = ["produtos", "categorias", "informacoes"] as const;

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

type ResultadoAcesso = { erro: string } | { enviado: boolean; senha: string };

/**
 * Cria o usuário com senha provisória e vincula ao tenant.
 * - Usuário criado pela API de Auth (service_role, só servidor), e-mail já confirmado,
 *   marca "senha_provisoria" no app_metadata (o usuário não consegue alterar essa marca).
 * - Vínculo gravado com a sessão do Super Admin → passa pela RLS.
 * - Envia usuário e senha por e-mail; se o envio não estiver configurado, devolve a senha para a tela.
 */
async function criarAcessoEVincular(tenantId: string, email: string, role: "admin" | "editor"): Promise<ResultadoAcesso> {
  const supabase = await createClient();
  const { data: tenant } = await supabase.from("tenants").select("nome").eq("id", tenantId).maybeSingle();
  if (!tenant) return { erro: "Cliente não encontrado." };

  const senha = gerarSenhaProvisoria();
  const admin = createAuthAdminClient();
  const { data, error } = await admin.createUser({ email, password: senha, email_confirm: true, app_metadata: marcaProvisoria() });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) {
      return { erro: "Este e-mail já tem conta no Bynext Admin. Use outro e-mail." };
    }
    console.error("criarAcesso", error?.code);
    return { erro: "Não foi possível criar o acesso. Tente novamente." };
  }
  const { error: e2 } = await supabase.from("tenant_members").insert({ tenant_id: tenantId, user_id: data.user.id, role, status: "ativo" });
  if (e2) {
    // Não deixa conta solta sem vínculo.
    await admin.deleteUser(data.user.id);
    console.error("criarAcesso.vinculo", e2.code);
    return { erro: "Não foi possível vincular o usuário ao cliente. Nada foi criado." };
  }
  const enviado = await enviarEmailDeAcesso(email, tenant.nome, senha);
  return { enviado, senha };
}

function mensagemAcesso(r: { enviado: boolean; senha: string }, email: string, prefixo = ""): ActionState {
  if (r.enviado) return { ok: `${prefixo}Usuário e senha provisória enviados para ${email}.` };
  return {
    ok: `${prefixo}O envio de e-mail ainda não está configurado. Repasse estes dados ao cliente por um canal seguro (a senha vale ${VALIDADE_HORAS} horas e ele cria a própria no primeiro acesso):`,
    senha: r.senha,
    email,
  };
}

const novoClienteSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome da empresa.").max(120),
  segmento: z.string().trim().max(60).optional().default(""),
  dominio: z.string().trim().toLowerCase().max(253)
    .regex(/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/, "Domínio inválido. Ex.: seunegocio.com.br"),
  modulos: z.array(z.enum(MODULOS)).min(1, "Escolha ao menos um módulo."),
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(254),
});

export async function criarCliente(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = novoClienteSchema.safeParse({
    nome: form.get("nome"),
    segmento: form.get("segmento") ?? "",
    dominio: form.get("dominio"),
    modulos: form.getAll("modulos"),
    email: form.get("email"),
  });
  if (!parsed.success) return { erro: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const slugBase = slugify(d.nome) || "cliente";
  const slug = `${slugBase}-${crypto.randomUUID().slice(0, 6)}`;

  const { data: tenant, error } = await supabase.from("tenants")
    .insert({ nome: d.nome, slug, segmento: d.segmento || null }).select("id").single();
  if (error || !tenant) return { erro: "Não foi possível cadastrar o cliente." };

  const { error: eSite } = await supabase.from("sites").insert({ tenant_id: tenant.id, dominio: d.dominio, modulos: d.modulos });
  if (eSite) {
    return { erro: eSite.code === "23505" ? "Este domínio já está cadastrado em outro cliente. O cliente foi criado sem site." : "Cliente criado, mas não foi possível cadastrar o site." };
  }

  const r = await criarAcessoEVincular(tenant.id, d.email, "admin");
  revalidatePath("/master", "layout");
  if ("erro" in r) return { erro: `Cliente criado, mas o acesso não. ${r.erro}`, tenantId: tenant.id };
  if (r.enviado) redirect(`/master/clientes/${tenant.id}?criado=1`);
  return { ...mensagemAcesso(r, d.email, "Cliente cadastrado. "), tenantId: tenant.id };
}

export async function convidarUsuario(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({
    tenantId: uuid,
    email: z.string().trim().toLowerCase().email("E-mail inválido.").max(254),
    role: z.enum(["admin", "editor"]),
  }).safeParse({ tenantId: form.get("tenantId"), email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return { erro: parsed.error.issues[0].message };

  const r = await criarAcessoEVincular(parsed.data.tenantId, parsed.data.email, parsed.data.role);
  revalidatePath(`/master/clientes/${parsed.data.tenantId}`);
  return "erro" in r ? { erro: r.erro } : mensagemAcesso(r, parsed.data.email);
}

export async function alterarStatusCliente(form: FormData) {
  await requirePlatformAdmin();
  const parsed = z.object({ tenantId: uuid, status: z.enum(["ativo", "suspenso"]) })
    .safeParse({ tenantId: form.get("tenantId"), status: form.get("status") });
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("tenants").update({ status: parsed.data.status }).eq("id", parsed.data.tenantId);
  // Falha nunca passa em silêncio (mensagem genérica; detalhe fica no log do servidor).
  if (error) { console.error("alterarStatusCliente", error.code); throw new Error("Não foi possível alterar o status do cliente."); }
  revalidatePath("/master", "layout");
}

export async function alterarStatusMembro(form: FormData) {
  await requirePlatformAdmin();
  const parsed = z.object({ tenantId: uuid, userId: uuid, status: z.enum(["ativo", "bloqueado"]) })
    .safeParse({ tenantId: form.get("tenantId"), userId: form.get("userId"), status: form.get("status") });
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase.from("tenant_members").update({ status: parsed.data.status })
    .eq("tenant_id", parsed.data.tenantId).eq("user_id", parsed.data.userId);
  if (error) { console.error("alterarStatusMembro", error.code); throw new Error("Não foi possível alterar o usuário."); }
  revalidatePath(`/master/clientes/${parsed.data.tenantId}`);
}

/** Gera nova senha provisória para um membro DESTE cliente (primeiro acesso vencido ou senha esquecida). */
export async function novaSenhaProvisoria(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = z.object({ tenantId: uuid, userId: uuid })
    .safeParse({ tenantId: form.get("tenantId"), userId: form.get("userId") });
  if (!parsed.success) return { erro: "Dados inválidos." };
  // Confere, pela RPC autorizada, que o usuário é membro deste tenant.
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_tenant_members", { p_tenant_id: parsed.data.tenantId });
  const membro = (data ?? []).find((m: { user_id: string }) => m.user_id === parsed.data.userId) as { email: string } | undefined;
  const { data: tenant } = await supabase.from("tenants").select("nome").eq("id", parsed.data.tenantId).maybeSingle();
  if (!membro || !tenant) return { erro: "Usuário não encontrado neste cliente." };

  const senha = gerarSenhaProvisoria();
  const { error } = await createAuthAdminClient().updateUserById(parsed.data.userId, { password: senha, app_metadata: marcaProvisoria() });
  if (error) { console.error("novaSenhaProvisoria", error.code); return { erro: "Não foi possível gerar a nova senha." }; }
  const enviado = await enviarEmailDeAcesso(membro.email, tenant.nome, senha);
  return mensagemAcesso({ enviado, senha }, membro.email, "Nova senha gerada. ");
}
