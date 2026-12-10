import "server-only";
import { headers } from "next/headers";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Limite de tentativas de login (Fase 5).
 * Usa service_role SOMENTE para as 3 funções de contador (sem acesso a dados de clientes).
 * Se o contador falhar, o login segue (o Supabase Auth ainda tem seu próprio limite),
 * para que um problema no contador não tranque todos os clientes para fora.
 */
function rpc() {
  return createPlainClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** IP real do visitante. Na Cloudflare, cf-connecting-ip é definido por ela e não pode ser forjado. */
export async function ipDoVisitante(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? "local";
}

export async function loginBloqueado(email: string, ip: string): Promise<boolean> {
  const { data, error } = await rpc().rpc("login_bloqueado", { p_email: email, p_ip: ip });
  if (error) { console.error("limite.bloqueado", error.code); return false; }
  return data === true;
}

export async function registrarFalha(email: string, ip: string): Promise<void> {
  const { error } = await rpc().rpc("registrar_falha_login", { p_email: email, p_ip: ip });
  if (error) console.error("limite.falha", error.code);
}

export async function limparFalhas(email: string): Promise<void> {
  const { error } = await rpc().rpc("limpar_falhas_login", { p_email: email });
  if (error) console.error("limite.limpar", error.code);
}
