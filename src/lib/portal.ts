import "server-only";
import { cache } from "react";
import { requireMember } from "@/lib/auth";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const BUCKET = "product-images";

/** URL pública da foto (o bucket é público; o caminho tem um id aleatório). */
export function urlImagem(path: string): string {
  return `${env.supabaseUrl}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export type SiteAtual = { id: string; dominio: string; status: string; siteKey: string; modulos: string[] };

/**
 * Sessão do membro + site da empresa dele. O tenant vem do vínculo no banco (nunca da URL);
 * a consulta passa pela RLS, então só o site do próprio cliente pode voltar.
 */
export const getContexto = cache(async () => {
  const sessao = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("sites")
    .select("id, dominio, status, site_key, modulos")
    .eq("tenant_id", sessao.membership.tenantId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  const site: SiteAtual | null = data
    ? { id: data.id, dominio: data.dominio, status: data.status, siteKey: data.site_key, modulos: data.modulos }
    : null;
  return { sessao, site, supabase };
});

/** "32,90" | "32.9" | "1.234,56" → 3290 centavos. null se inválido. */
export function precoParaCentavos(texto: string): number | null {
  let t = texto.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
