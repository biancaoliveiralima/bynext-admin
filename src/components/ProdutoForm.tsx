"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { centavosParaTexto } from "@/lib/formato";
import { enviarFoto, excluirFoto, excluirProduto, salvarProduto } from "@/app/painel/actions";
import { ConfirmDialog, useToast } from "./ui";

export type ProdutoEdicao = {
  id: string; nome: string; preco: number; categoriaId: string | null; descricao: string;
  destaque: string; ordem: number; publicado: boolean; disponivel: boolean;
  fotos: { id: string; url: string }[];
};

export function ProdutoForm({
  produto, categorias, podeExcluir, novo,
}: { produto?: ProdutoEdicao; categorias: { id: string; nome: string }[]; podeExcluir: boolean; novo?: boolean }) {
  const toast = useToast();
  const [estado, acao, salvando] = useActionState(salvarProduto, undefined);
  const [confirmar, setConfirmar] = useState(false);
  const [excluindo, startExcluir] = useTransition();
  const editando = Boolean(produto);

  useEffect(() => {
    if (estado?.ok) toast.show(estado.ok);
    else if (estado?.erro) toast.show(estado.erro, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  return (
    <>
      <Link href="/painel/produtos" className="crumb">← Produtos</Link>
      <div className="page-head">
        <div>
          <h1>{editando ? produto!.nome : "Novo produto"}</h1>
          <p className="muted">{editando ? "As alterações aparecem no site assim que você salvar." : "Preencha as informações que aparecem no site."}</p>
        </div>
        {editando && podeExcluir && <button type="button" className="btn btn-danger" onClick={() => setConfirmar(true)} disabled={excluindo}>Excluir produto</button>}
      </div>
      {novo && <div className="alert alert-ok" style={{ marginBottom: 16 }}>Produto criado. Agora adicione as fotos.</div>}
      {estado?.erro && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{estado.erro}</div>}

      <div className="grid-2">
        <div className="stack">
          <form id="form-produto" action={acao}>
            {produto && <input type="hidden" name="id" value={produto.id} />}
            <section className="panel">
              <div className="panel-head"><h2>Informações</h2></div>
              <div className="panel-body form">
                <div className="field">
                  <label htmlFor="nome">Nome</label>
                  <input id="nome" name="nome" className="input" defaultValue={produto?.nome} required maxLength={120} />
                </div>
                <div className="row-2">
                  <div className="field">
                    <label htmlFor="preco">Preço (R$)</label>
                    <input id="preco" name="preco" className="input" inputMode="decimal" placeholder="0,00" required
                      defaultValue={produto ? centavosParaTexto(produto.preco) : ""} />
                  </div>
                  <div className="field">
                    <label htmlFor="categoria">Categoria</label>
                    <select id="categoria" name="categoria" className="select" defaultValue={produto?.categoriaId ?? ""}>
                      <option value="">Sem categoria</option>
                      {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="descricao">Descrição</label>
                  <textarea id="descricao" name="descricao" className="textarea" defaultValue={produto?.descricao} maxLength={600} />
                  <span className="hint">Até 600 caracteres.</span>
                </div>
                <div className="row-2">
                  <div className="field">
                    <label htmlFor="destaque">Etiqueta de destaque</label>
                    <input id="destaque" name="destaque" className="input" placeholder="Ex.: Mais pedido" defaultValue={produto?.destaque} maxLength={30} />
                    <span className="hint">Opcional. Aparece em cima da foto.</span>
                  </div>
                  <div className="field">
                    <label htmlFor="ordem">Posição no cardápio</label>
                    <input id="ordem" name="ordem" className="input" type="number" min={0} max={9999} defaultValue={produto?.ordem ?? 0} />
                    <span className="hint">Números menores aparecem primeiro.</span>
                  </div>
                </div>
              </div>
            </section>
          </form>

          <section className="panel">
            <div className="panel-head"><h2>Fotos</h2></div>
            <div className="panel-body">
              {produto ? <Fotos produtoId={produto.id} fotos={produto.fotos} toast={toast.show} /> : (
                <p className="muted small">Salve o produto para adicionar fotos.</p>
              )}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel-head"><h2>Visibilidade</h2></div>
            <div className="panel-body form">
              <label className="switch"><input type="checkbox" name="publicado" form="form-produto" defaultChecked={produto?.publicado ?? true} />Mostrar no site</label>
              <label className="switch"><input type="checkbox" name="disponivel" form="form-produto" defaultChecked={produto?.disponivel ?? true} />Disponível para pedido</label>
              <p className="hint">Produtos ocultos ficam salvos como rascunho e não aparecem para os visitantes.</p>
            </div>
          </section>
          <div className="btn-row">
            <button className="btn btn-primary" type="submit" form="form-produto" disabled={salvando}>
              {salvando ? "Salvando…" : editando ? "Salvar alterações" : "Adicionar produto"}
            </button>
            <Link href="/painel/produtos" className="btn btn-secondary">Voltar</Link>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmar}
        title="Excluir este produto?"
        text={`“${produto?.nome}” e as fotos dele serão removidos do site. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        onCancel={() => setConfirmar(false)}
        onConfirm={() => {
          setConfirmar(false);
          startExcluir(async () => {
            const r = await excluirProduto(produto!.id);
            if (r?.erro) toast.show(r.erro, true);
          });
        }}
      />
      {toast.node}
    </>
  );
}

function Fotos({ produtoId, fotos, toast }: { produtoId: string; fotos: { id: string; url: string }[]; toast: (m: string, e?: boolean) => void }) {
  const [estado, acao, enviando] = useActionState(enviarFoto, undefined);
  const [removendo, startRemover] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.ok) { toast(estado.ok); formRef.current?.reset(); }
    else if (estado?.erro) toast(estado.erro, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  return (
    <>
      <form ref={formRef} action={acao} className="dropzone">
        <input type="hidden" name="produtoId" value={produtoId} />
        <label htmlFor="foto" style={{ cursor: "pointer" }}>
          {enviando ? "Enviando foto…" : <>Clique para <strong style={{ color: "var(--brand)" }}>escolher uma foto</strong> no computador ou celular</>}
        </label>
        <input id="foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp" disabled={enviando}
          style={{ display: "block", margin: "10px auto 0", maxWidth: "100%" }}
          onChange={(e) => { if (e.currentTarget.files?.length) formRef.current?.requestSubmit(); }} />
        <div className="small" style={{ marginTop: 6 }}>JPG, PNG ou WebP · até 5 MB · até 6 fotos</div>
      </form>
      {estado?.erro && <div className="alert alert-error" role="alert" style={{ marginTop: 10 }}>{estado.erro}</div>}
      {fotos.length > 0 && (
        <div className="thumbs" style={{ marginTop: 14 }}>
          {fotos.map((f, i) => (
            <div key={f.id} className="foto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="thumb"><img src={f.url} alt={`Foto ${i + 1}`} /></div>
              <button type="button" className="remover" aria-label={`Remover foto ${i + 1}`} disabled={removendo}
                onClick={() => startRemover(async () => {
                  const r = await excluirFoto(f.id);
                  toast(r?.erro ?? "Foto removida.", Boolean(r?.erro));
                })}>×</button>
            </div>
          ))}
        </div>
      )}
      {fotos.length > 0 && <p className="hint" style={{ marginTop: 8 }}>A primeira foto é a principal no site.</p>}
    </>
  );
}
