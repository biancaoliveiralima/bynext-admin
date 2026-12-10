import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sessaoMasterVerificada } from "@/lib/master";

export type Sessao = {
  userId: string;
  email: string;
  /** Master: a sessão atual já passou pelo código enviado por e-mail. */
  masterVerificado: boolean;
  isPlatformAdmin: boolean;
  membership: { tenantId: string; tenantNome: string; role: "admin" | "editor" } | null;
  /** Entrou com senha provisória: precisa criar a própria antes de usar o painel. */
  senhaProvisoria: boolean;
  /** Senha provisória vencida (mais de 48 h): não pode entrar. */
  senhaExpirada: boolean;
};

/**
 * Identidade autenticada, validada no servidor de Auth (getUser detecta sessão revogada)
 * e segunda etapa do Master conferida no banco. Nunca usa dados enviados pelo navegador.
 */
export const getSessao = cache(async (): Promise<Sessao | null> => {
  const supabase = await createClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return null;
  const [{ data: admin }, { data: membros }] = await Promise.all([
    supabase.from("platform_admins").select("user_id").eq("user_id", userData.user.id).maybeSingle(),
    supabase
      .from("tenant_members")
      .select("tenant_id, role, status, tenants!inner(nome, status)")
      .eq("user_id", userData.user.id)
      .eq("status", "ativo")
      .eq("tenants.status", "ativo")
      .limit(1),
  ]);

  // app_metadata só pode ser alterado pelo servidor (service_role), nunca pelo próprio usuário.
  const meta = (userData.user.app_metadata ?? {}) as { senha_provisoria?: boolean; senha_expira?: string };
  const senhaProvisoria = meta.senha_provisoria === true;
  const senhaExpirada = senhaProvisoria && (!meta.senha_expira || Date.parse(meta.senha_expira) < Date.now());

  const masterVerificado = admin ? await sessaoMasterVerificada() : false;

  const m = membros?.[0] as unknown as { tenant_id: string; role: "admin" | "editor"; tenants: { nome: string } } | undefined;
  return {
    userId: userData.user.id,
    email: userData.user.email ?? "",
    masterVerificado,
    isPlatformAdmin: Boolean(admin),
    membership: m ? { tenantId: m.tenant_id, tenantNome: m.tenants.nome, role: m.role } : null,
    senhaProvisoria,
    senhaExpirada,
  };
});

/** Exige Super Admin Bynext com a segunda etapa (código por e-mail) concluída. */
export async function requirePlatformAdmin(): Promise<Sessao> {
  const s = await getSessao();
  if (!s) redirect("/login");
  if (!s.isPlatformAdmin) redirect("/");
  if (s.senhaProvisoria) redirect("/definir-senha");
  if (!s.masterVerificado) redirect("/login/verificacao");
  return s;
}

/** Exige membro ativo de um cliente ativo. O tenant vem do banco, nunca da URL. */
export async function requireMember(): Promise<Sessao & { membership: NonNullable<Sessao["membership"]> }> {
  const s = await getSessao();
  if (!s) redirect("/login");
  if (s.senhaProvisoria) redirect("/definir-senha");
  if (!s.membership) redirect(s.isPlatformAdmin ? "/master" : "/sem-acesso");
  return s as Sessao & { membership: NonNullable<Sessao["membership"]> };
}

/** Destino após o login, conforme o papel. */
export function destinoPara(s: Sessao): string {
  if (s.senhaProvisoria) return "/definir-senha";
  if (s.isPlatformAdmin) return s.masterVerificado ? "/master" : "/login/verificacao";
  if (s.membership) return "/painel";
  return "/sem-acesso";
}

/** Só aceita caminhos internos (evita open redirect). */
export function caminhoSeguro(next: string | null | undefined, padrao = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return padrao;
  return next;
}
