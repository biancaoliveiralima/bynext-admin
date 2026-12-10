import { Badge, EmptyState } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataHora, descreverAuditoria } from "@/lib/formato";

export const metadata = { title: "Auditoria" };

const tom = (acao: string) => (acao === "DELETE" ? "danger" : acao === "INSERT" ? "ok" : "neutral");

export default async function AuditoriaPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data: registros } = await supabase
    .from("audit_log")
    .select("id, acao, entidade, antes, depois, actor_id, created_at, tenants(nome)")
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Auditoria</h1>
          <p className="muted">Histórico de alterações (últimos 200 registros). Os registros não podem ser editados nem apagados.</p>
        </div>
      </div>
      <section className="panel">
        {!registros || registros.length === 0 ? (
          <EmptyState icon="log" title="Nenhum registro" text="As alterações feitas no painel aparecem aqui." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Quando</th><th>Cliente</th><th>Ação</th><th>Descrição</th><th>Autor (id)</th></tr></thead>
              <tbody>
                {registros.map((a) => (
                  <tr key={a.id}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{dataHora(a.created_at)}</td>
                    <td>{(a.tenants as unknown as { nome: string } | null)?.nome ?? "—"}</td>
                    <td><Badge tone={tom(a.acao)}>{a.acao}</Badge></td>
                    <td>{descreverAuditoria(a.acao, a.entidade, a.depois, a.antes)}</td>
                    <td className="mono">{a.actor_id ? a.actor_id.slice(0, 8) : "sistema"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
