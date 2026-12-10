"use client";

import Link from "next/link";
import { useActionState } from "react";
import { criarCliente } from "../../actions";
import { ResultadoAcesso } from "../[id]/ClienteAcoes";

const MODULOS = [
  { valor: "produtos", label: "Produtos" },
  { valor: "categorias", label: "Categorias" },
  { valor: "informacoes", label: "Informações comerciais" },
];

export default function NovoClientePage() {
  const [state, action, pending] = useActionState(criarCliente, undefined);

  if (state?.ok) {
    return (
      <>
        <Link href="/master/clientes" className="crumb">← Clientes</Link>
        <div className="page-head"><div><h1>Cliente cadastrado</h1></div></div>
        <div className="stack" style={{ maxWidth: 720 }}>
          <ResultadoAcesso state={state} />
          {state.tenantId && <div className="btn-row"><Link href={`/master/clientes/${state.tenantId}`} className="btn btn-primary">Abrir cliente</Link></div>}
        </div>
      </>
    );
  }

  return (
    <>
      <Link href="/master/clientes" className="crumb">← Clientes</Link>
      <div className="page-head">
        <div>
          <h1>Novo cliente</h1>
          <p className="muted">Cadastre a empresa, o site e quem vai administrá-lo.</p>
        </div>
      </div>

      <form className="stack" style={{ maxWidth: 720 }} action={action}>
        {state?.erro && (
          <div className="alert alert-error" role="alert">
            {state.erro}
            {state.tenantId && <> <Link href={`/master/clientes/${state.tenantId}`} style={{ textDecoration: "underline" }}>Abrir o cliente e criar o acesso por lá</Link>.</>}
          </div>
        )}

        <section className="panel">
          <div className="panel-head"><h2>Empresa</h2></div>
          <div className="panel-body form">
            <div className="row-2">
              <div className="field"><label htmlFor="nome">Nome da empresa</label><input id="nome" name="nome" className="input" required maxLength={120} /></div>
              <div className="field"><label htmlFor="seg">Segmento</label><input id="seg" name="segmento" className="input" placeholder="Ex.: Confeitaria" maxLength={60} /></div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Site</h2></div>
          <div className="panel-body form">
            <div className="field">
              <label htmlFor="dom">Domínio</label>
              <input id="dom" name="dominio" className="input" placeholder="seunegocio.com.br" required maxLength={253} />
              <span className="hint">Somente este domínio poderá ler o conteúdo publicado deste cliente.</span>
            </div>
            <div className="field">
              <label>Módulos habilitados</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
                {MODULOS.map((m) => (
                  <label key={m.valor} className="switch"><input type="checkbox" name="modulos" value={m.valor} defaultChecked />{m.label}</label>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Primeiro acesso</h2></div>
          <div className="panel-body form">
            <div className="field"><label htmlFor="mail">E-mail do administrador do cliente</label><input id="mail" name="email" type="email" className="input" required maxLength={254} /></div>
            <div className="alert alert-info">
              A pessoa recebe por e-mail o usuário e uma senha provisória (válida por 48 horas) e cria a própria senha no primeiro acesso. Pode ser qualquer e-mail.
            </div>
          </div>
        </section>

        <div className="btn-row">
          <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Cadastrando…" : "Cadastrar e criar acesso"}</button>
          <Link href="/master/clientes" className="btn btn-secondary">Cancelar</Link>
        </div>
      </form>
    </>
  );
}
