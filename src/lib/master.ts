import "server-only";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { enviarCodigoMaster } from "@/lib/acesso";

/**
 * Segunda etapa do Master: gera um código de 6 dígitos para a SESSÃO atual e manda por e-mail.
 * O código é gerado no banco (só o hash fica guardado) e nunca vai para o navegador.
 * Retorna false se não conseguiu enviar.
 */
export async function enviarCodigoDaSessao(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; session_id?: string; email?: string } | undefined;
  if (!claims?.sub || !claims.session_id || !claims.email) return false;

  const servidor = createPlainClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: codigo, error } = await servidor.rpc("criar_codigo_master", {
    p_user: claims.sub,
    p_session: claims.session_id,
  });
  if (error || typeof codigo !== "string") {
    if (error) console.error("master.codigo", error.code);
    return false;
  }
  return enviarCodigoMaster(claims.email, codigo);
}

/** A sessão atual já passou pela segunda etapa? (pergunta ao banco; não confia no navegador) */
export async function sessaoMasterVerificada(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("master_verificado");
  if (error) { console.error("master.verificado", error.code); return false; }
  return data === true;
}
