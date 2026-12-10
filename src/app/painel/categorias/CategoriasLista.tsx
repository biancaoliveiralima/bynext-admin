"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ConfirmDialog, EmptyState, useToast } from "@/components/ui";
import { alternarCategoria, criarCategoria, excluirCategoria, renomearCategoria } from "../actions";

type Cat = { id: string; nome: string; publicado: boolean; produtos: number };

export function CategoriasLista({ categorias, podeExcluir }: { categorias: Cat[]; podeExcluir: boolean }) {
  const toast = useToast();
  const [estado, acao, criando] = useActionState(criarCategoria, undefined);
  const [pendente, start] = useTransition();
  const [remover, setRemover] = useState<Cat | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.ok) { toast.show(estado.ok); formRef.current?.reset(); }
    else if (estado?.erro) toast.show(estado.erro, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const rodar = (fn: () => Promise<{ erro?: string; ok?: string } | undefined>, msg: string) =>
    start(async () => {
      const r = await fn();
      toast.show(r?.erro ?? msg, Boolean(r?.erro));
    });

  return (
    <section className="panel" style={{ maxWidth: 760 }}>
      <form ref={formRef} action={acao} className="toolbar">
        <input name="nome" className="input" placeholder="Nome da nova categoria (ex.: Lanches)" maxLength={60} required aria-label="Nome da nova categoria" />
        <button className="btn btn-primary" type="submit" disabled={criando}>{criando ? "Adicionando…" : "Adicionar"}</button>
      </form>
      {categorias.length === 0 ? (
        <EmptyState icon="tag" title="Nenhuma categoria ainda" text="Crie categorias como “Lanches” e “Bebidas” para organizar o cardápio." />
      ) : (
        <ul className="list">
          {categorias.map((c) => (
            <li key={c.id} className="cat-row">
              {editando === c.id ? (
                <form
                  style={{ display: "flex", gap: 8, flex: 1 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const nome = String(new FormData(e.currentTarget).get("nome") ?? "");
                    setEditando(null);
                    rodar(() => renomearCategoria(c.id, nome), "Categoria renomeada.");
                  }}
                >
                  <input name="nome" className="input" defaultValue={c.nome} maxLength={60} required autoFocus aria-label="Novo nome" />
                  <button className="btn btn-primary" type="submit">Salvar</button>
                  <button className="btn btn-secondary" type="button" onClick={() => setEditando(null)}>Cancelar</button>
                </form>
              ) : (
                <>
                  <div>
                    <div style={{ fontWeight: 560 }}>{c.nome}{!c.publicado && <span className="muted small"> · oculta no site</span>}</div>
                    <div className="muted small">{c.produtos} {c.produtos === 1 ? "produto" : "produtos"}</div>
                  </div>
                  <div className="btn-row">
                    <label className="switch small">
                      <input type="checkbox" checked={c.publicado} disabled={pendente}
                        onChange={() => rodar(() => alternarCategoria(c.id, !c.publicado), c.publicado ? "Categoria oculta no site." : "Categoria visível no site.")} />
                      Mostrar no site
                    </label>
                    <button type="button" className="btn btn-ghost" onClick={() => setEditando(c.id)}>Renomear</button>
                    {podeExcluir && <button type="button" className="btn btn-ghost" style={{ color: "var(--danger)" }} onClick={() => setRemover(c)}>Excluir</button>}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(remover)}
        title={`Excluir “${remover?.nome}”?`}
        text={remover && remover.produtos > 0
          ? `Os ${remover.produtos} produtos desta categoria continuam no site, mas ficam sem categoria.`
          : "A categoria será removida do site."}
        confirmLabel="Excluir categoria"
        onCancel={() => setRemover(null)}
        onConfirm={() => { const c = remover!; setRemover(null); rodar(() => excluirCategoria(c.id), "Categoria excluída."); }}
      />
      {toast.node}
    </section>
  );
}
