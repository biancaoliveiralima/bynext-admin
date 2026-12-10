import Link from "next/link";
import { getContexto } from "@/lib/portal";
import { dataHora } from "@/lib/formato";
import { Badge, Icon } from "@/components/ui";
import { SemSite } from "./SemSite";

export const metadata = { title: "Início" };

export default async function PainelHome() {
  const { supabase, site, sessao } = await getContexto();
  if (!site) return <SemSite />;

  const [{ data: produtos }, { count: categorias }] = await Promise.all([
    supabase.from("products").select("publicado, disponivel, updated_at").eq("site_id", site.id),
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("site_id", site.id),
  ]);
  const lista = produtos ?? [];
  const ultima = lista.map((p) => p.updated_at).sort().at(-1);
  const publicado = site.status === "publicado";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Olá!</h1>
          <p className="muted">{sessao.membership.tenantNome} · tudo o que você alterar aqui aparece no seu site em instantes.</p>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-body site-card">
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div className="empty-icon" style={{ margin: 0, width: 44, height: 44 }}><span style={{ width: 22, height: 22, display: "block" }}><Icon name="globe" /></span></div>
            <div>
              <div style={{ fontWeight: 600 }}>{site.dominio}</div>
              <div className="muted small">{ultima ? `Última alteração em ${dataHora(ultima)}` : "Nenhuma alteração ainda"}</div>
            </div>
          </div>
          <div className="btn-row">
            {publicado ? <Badge tone="ok">Site ligado ao painel</Badge> : <Badge tone="warn">Em integração</Badge>}
            <a className="btn btn-secondary small" href={`https://${site.dominio}`} target="_blank" rel="noopener noreferrer">Ver meu site</a>
          </div>
        </div>
      </section>

      <div className="stats">
        <div className="stat"><div className="muted small">Produtos</div><div className="stat-value">{lista.length}</div></div>
        <div className="stat"><div className="muted small">Visíveis no site</div><div className="stat-value">{lista.filter((p) => p.publicado).length}</div></div>
        <div className="stat"><div className="muted small">Esgotados</div><div className="stat-value">{lista.filter((p) => !p.disponivel).length}</div></div>
        <div className="stat"><div className="muted small">Categorias</div><div className="stat-value">{categorias ?? 0}</div></div>
      </div>

      <h2 style={{ margin: "28px 0 12px" }}>Atalhos</h2>
      <div className="shortcuts">
        <Link href="/painel/produtos/novo" className="shortcut"><strong>Adicionar produto</strong><span className="muted small">Nome, preço, fotos e descrição</span></Link>
        <Link href="/painel/produtos" className="shortcut"><strong>Atualizar preços</strong><span className="muted small">Veja e edite todos os produtos</span></Link>
        <Link href="/painel/informacoes" className="shortcut"><strong>Horários e contato</strong><span className="muted small">WhatsApp, endereço e horários</span></Link>
      </div>
    </>
  );
}
