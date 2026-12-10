import "server-only";

// Todas as chaves ficam SOMENTE no servidor. Nenhuma variável NEXT_PUBLIC_ é usada:
// o navegador nunca fala direto com o Supabase.
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const env = {
  get supabaseUrl() { return required("SUPABASE_URL"); },
  get supabaseAnonKey() { return required("SUPABASE_ANON_KEY"); },
  get serviceRoleKey() { return required("SUPABASE_SERVICE_ROLE_KEY"); },
  get siteUrl() { return required("SITE_URL"); },
};
