"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, EmptyState, useToast } from "@/components/ui";
import { brl } from "@/lib/formato";
import { alternarDisponivel } from "../actions";

export type LinhaProduto = {
  id: string; nome: string; preco: number; publicado: boolean; disponivel: boolean;
  destaque: string; categoria: string; foto: string | null;
};

export function ProdutosLista({ produtos, categorias }: { produtos: LinhaProduto[]; categorias: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("todas");
  const [pendente, startTransition] = useTransition();

  const lista = produtos.filter(
    (p) => p.nome.toLowerCase().includes(busca.toLowerCase()) && (cat === "todas" || p.categoria === cat),
  );

  const alternar = (p: LinhaProduto) =>
    startTransition(async () => {
      const r = await alternarDisponivel(p.id, !p.disponivel);
      if (r?.erro) toast.show(r.erro, true);
      else toast.show(p.disponivel ? `“${p.nome}” marcado como esgotado` : `“${p.nome}” disponível de novo`);
    });

  return (
    <>
      <div className="toolbar">
        <input className="input" placeholder="Buscar produto…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar produto" />
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoria">
          <option value="todas">Todas as categorias</option>
          {categorias.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {lista.length === 0 ? (
        <EmptyState icon="box" title="Nada encontrado" text="Nenhum produto corresponde à busca." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Produto</th><th>Categoria</th><th className="num">Preço</th><th>No site</th><th>Disponível</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className="link" onClick={() => router.push(`/painel/produtos/${p.id}`)}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div className="thumb" style={{ width: 40, height: 40 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.foto ? <img src={p.foto} alt="" /> : "foto"}
                      </div>
                      <div>
                        <Link href={`/painel/produtos/${p.id}`} style={{ fontWeight: 560 }}>{p.nome}</Link>
                        {p.destaque && <div className="small muted">{p.destaque}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="muted">{p.categoria || "—"}</td>
                  <td className="num">{brl(p.preco)}</td>
                  <td>{p.publicado ? <Badge tone="ok">Visível</Badge> : <Badge tone="neutral">Rascunho</Badge>}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <label className="switch">
                      <input type="checkbox" checked={p.disponivel} disabled={pendente} onChange={() => alternar(p)} aria-label={`Disponibilidade de ${p.nome}`} />
                      <span className="small muted">{p.disponivel ? "Sim" : "Esgotado"}</span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {toast.node}
    </>
  );
}
