import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { cookieSeguro } from "./cookies";

/** Cliente com a sessão do usuário (cookies HttpOnly). Todas as consultas passam pela RLS. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, cookieSeguro(options)));
        } catch {
          // Chamado a partir de um Server Component: o proxy renova os cookies.
        }
      },
    },
  });
}

/**
 * Cliente com service_role. IGNORA a RLS — usar apenas para a API administrativa do Auth
 * (convidar, bloquear sessão). Nunca para ler/escrever dados de clientes.
 */
export function createAuthAdminClient() {
  return createPlainClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;
}
