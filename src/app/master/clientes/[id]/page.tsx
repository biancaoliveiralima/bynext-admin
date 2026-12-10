import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { data } from "@/lib/formato";
import { alterarStatusMembro } from "../../actions";
import { ConviteForm, NovaSenha, SuspenderCliente } from "./ClienteAcoes";

type Membro = { user_id: string; email: string; role: "admin" | "editor"; status: "ativo" | "bloqueado"; convite_pendente: boolean };

export default async function ClientePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ criado?: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;
  const { criado } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: tenant }, { data: membros }] = await Promise.all([
    supabase.from("tenants").select("id, nome, segmento, status, created_at, sites(id, dominio, modulos, status, site_key)").eq("id", id).maybeSingle(),
    supabase.rpc("list_tenant_members", { p_tenant_id: id }),
  ]);
  if (!tenant) notFound();
  const suspenso = tenant.status === "suspenso";
  const lista = (membros ?? []) as Membro[];

  return (
    <>
      <Link href="/master/clientes" className="crumb">← Clientes</Link>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h1>{tenant.nome}</h1>
            <Badge tone={suspenso ? "danger" : "ok"}>{suspenso ? "Suspenso" : "Ativo"}</Badge>
          </div>
          <p className="muted">{tenant.segmento ?? "Sem segmento"} · cliente desde {data(tenant.created_at)}</p>
        </div>
        <SuspenderCliente tenantId={tenant.id} nome={tenant.nome} suspenso={suspenso} />
      </div>

      {criado && <div className="alert alert-info" role="status" style={{ marginBottom: 20 }}>Cliente cadastrado. Usuário e senha provisória enviados por e-mail.</div>}
      {suspenso && (
        <div className="alert alert-error" style={{ marginBottom: 20 }}>
          Os usuários deste cliente não conseguem acessar o painel. O site público continua no ar com o último conteúdo publicado.
        </div>
      )}

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head"><h2>Usuários</h2></div>
          <ConviteForm tenantId={tenant.id} />
          {lista.length === 0 ? (
            <p className="panel-body muted">Nenhum usuário vinculado.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>E-mail</th><th>Papel</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {lista.map((u) => (
                    <tr key={u.user_id}>
                      <td>{u.email}</td>
                      <td>{u.role === "admin" ? "Admin do cliente" : "Editor"}</td>
                      <td>
                        {u.status === "bloqueado" ? <Badge tone="danger">Bloqueado</Badge>
                          : u.convite_pendente ? <Badge tone="warn">Aguardando 1º acesso</Badge>
                          : <Badge tone="ok">Ativo</Badge>}
                      </td>
                      <td className="num" style={{ whiteSpace: "nowrap" }}>
                        {u.status === "ativo" && <NovaSenha tenantId={tenant.id} userId={u.user_id} email={u.email} />}
                        <form action={alterarStatusMembro} style={{ display: "inline" }}>
                          <input type="hidden" name="tenantId" value={tenant.id} />
                          <input type="hidden" name="userId" value={u.user_id} />
                          <input type="hidden" name="status" value={u.status === "bloqueado" ? "ativo" : "bloqueado"} />
                          <button className="btn btn-ghost" style={u.status === "bloqueado" ? undefined : { color: "var(--danger)" }}>
                            {u.status === "bloqueado" ? "Desbloquear" : "Bloquear"}
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Sites</h2></div>
          <ul className="list">
            {tenant.sites.length === 0 && <li className="muted">Nenhum site cadastrado.</li>}
            {tenant.sites.map((s) => (
              <li key={s.id}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <span style={{ fontWeight: 560 }}>{s.dominio}</span>
                  <Badge tone={s.status === "publicado" ? "ok" : "warn"}>{s.status === "publicado" ? "Publicado" : "Em integração"}</Badge>
                </div>
                <div className="muted small" style={{ margin: "6px 0 4px" }}>Módulos</div>
                <div>{s.modulos.map((m: string) => <span key={m} className="tag">{m}</span>)}</div>
                <div className="muted small" style={{ marginTop: 8 }}>Chave pública do site: <span className="mono">{s.site_key}</span></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
