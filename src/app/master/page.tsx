import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataHora, descreverAuditoria } from "@/lib/formato";

export const metadata = { title: "Visão geral" };

export default async function MasterHome() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const [{ data: tenants }, { count: sites }, { data: atividades }] = await Promise.all([
    supabase.from("tenants").select("id, nome, status, sites(dominio)").order("created_at", { ascending: false }),
    supabase.from("sites").select("id", { count: "exact", head: true }),
    supabase.from("audit_log").select("id, acao, entidade, antes, depois, created_at, tenant_id, tenants(nome)")
      .order("created_at", { ascending: false }).limit(8),
  ]);
  const lista = tenants ?? [];
  const ativos = lista.filter((t) => t.status === "ativo").length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Visão geral</h1>
          <p className="muted">Clientes, sites e atividades recentes da Bynext.</p>
        </div>
        <Link href="/master/clientes/novo" className="btn btn-primary">Novo cliente</Link>
      </div>

      <div className="stats">
        <div className="stat"><div className="muted small">Clientes</div><div className="stat-value">{lista.length}</div></div>
        <div className="stat"><div className="muted small">Ativos</div><div className="stat-value">{ativos}</div></div>
        <div className="stat"><div className="muted small">Suspensos</div><div className="stat-value">{lista.length - ativos}</div></div>
        <div className="stat"><div className="muted small">Sites</div><div className="stat-value">{sites ?? 0}</div></div>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head"><h2>Atividades recentes</h2><Link href="/master/auditoria" className="btn btn-ghost">Ver auditoria</Link></div>
          {(atividades ?? []).length === 0 ? (
            <EmptyState icon="log" title="Nenhuma atividade ainda" text="As alterações feitas no painel aparecem aqui." />
          ) : (
            <ul className="list">
              {(atividades ?? []).map((a) => (
                <li key={a.id}>
                  <div>{descreverAuditoria(a.acao, a.entidade, a.depois, a.antes)}</div>
                  <div className="muted small">{(a.tenants as unknown as { nome: string } | null)?.nome ?? "—"} · {dataHora(a.created_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Clientes</h2></div>
          {lista.length === 0 ? (
            <EmptyState icon="users" title="Nenhum cliente" text="Cadastre o primeiro cliente para começar."
              action={<Link href="/master/clientes/novo" className="btn btn-primary">Novo cliente</Link>} />
          ) : (
            <ul className="list">
              {lista.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <Link href={`/master/clientes/${t.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                    <span>
                      <span style={{ fontWeight: 560 }}>{t.nome}</span>
                      <span className="muted small" style={{ display: "block" }}>{t.sites?.[0]?.dominio ?? "sem site"}</span>
                    </span>
                    <Badge tone={t.status === "ativo" ? "ok" : "danger"}>{t.status === "ativo" ? "Ativo" : "Suspenso"}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
