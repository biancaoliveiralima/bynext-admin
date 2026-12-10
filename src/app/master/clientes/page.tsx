import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { data } from "@/lib/formato";

export const metadata = { title: "Clientes" };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requirePlatformAdmin();
  const { q = "", status = "todos" } = await searchParams;
  const busca = q.slice(0, 80);

  const supabase = await createClient();
  let query = supabase.from("tenants")
    .select("id, nome, segmento, status, created_at, sites(dominio), tenant_members(count)")
    .order("nome");
  if (busca) query = query.ilike("nome", `%${busca.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (status === "ativo" || status === "suspenso") query = query.eq("status", status);
  const { data: lista } = await query;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Clientes</h1>
          <p className="muted">Empresas atendidas pela Bynext e seus sites.</p>
        </div>
        <Link href="/master/clientes/novo" className="btn btn-primary">Novo cliente</Link>
      </div>

      <section className="panel">
        <form className="toolbar" method="get">
          <input className="input" name="q" placeholder="Buscar cliente…" defaultValue={busca} aria-label="Buscar cliente" maxLength={80} />
          <select className="select" name="status" defaultValue={status} aria-label="Filtrar por status">
            <option value="todos">Todos os status</option>
            <option value="ativo">Ativos</option>
            <option value="suspenso">Suspensos</option>
          </select>
          <button className="btn btn-secondary" type="submit">Filtrar</button>
        </form>
        {!lista || lista.length === 0 ? (
          <EmptyState icon="users" title={busca || status !== "todos" ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
            text={busca || status !== "todos" ? "Ajuste a busca ou os filtros." : "Cadastre o primeiro cliente para começar."} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Cliente</th><th>Segmento</th><th>Site</th><th className="num">Usuários</th><th>Status</th><th>Desde</th></tr>
              </thead>
              <tbody>
                {lista.map((t) => (
                  <tr key={t.id}>
                    <td><Link href={`/master/clientes/${t.id}`} style={{ fontWeight: 560, color: "var(--brand)" }}>{t.nome}</Link></td>
                    <td className="muted">{t.segmento ?? "—"}</td>
                    <td>{t.sites.map((s) => s.dominio).join(", ") || "—"}</td>
                    <td className="num">{(t.tenant_members as unknown as { count: number }[])[0]?.count ?? 0}</td>
                    <td><Badge tone={t.status === "ativo" ? "ok" : "danger"}>{t.status === "ativo" ? "Ativo" : "Suspenso"}</Badge></td>
                    <td className="muted">{data(t.created_at)}</td>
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
