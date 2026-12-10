export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export const data = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

const ENTIDADES: Record<string, string> = {
  tenants: "cliente", tenant_members: "usuário", sites: "site", categories: "categoria",
  products: "produto", product_images: "imagem", business_info: "informações do negócio",
};
const ACOES: Record<string, string> = { INSERT: "Criou", UPDATE: "Alterou", DELETE: "Excluiu" };

export function descreverAuditoria(acao: string, entidade: string, depois: Record<string, unknown> | null, antes: Record<string, unknown> | null) {
  const reg = depois ?? antes ?? {};
  const nome = typeof reg.nome === "string" ? ` “${reg.nome}”` : typeof reg.dominio === "string" ? ` ${reg.dominio}` : "";
  if (entidade === "tenants" && acao === "UPDATE" && antes?.status !== depois?.status) {
    return depois?.status === "suspenso" ? `Suspendeu o cliente${nome}` : `Reativou o cliente${nome}`;
  }
  if (entidade === "tenant_members" && acao === "UPDATE" && antes?.status !== depois?.status) {
    return depois?.status === "bloqueado" ? "Bloqueou um usuário" : "Desbloqueou um usuário";
  }
  return `${ACOES[acao] ?? acao} ${ENTIDADES[entidade] ?? entidade}${nome}`;
}

export const brl = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** 3290 → "32,90" (para preencher o campo de preço). */
export const centavosParaTexto = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");
