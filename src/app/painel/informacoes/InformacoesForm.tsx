"use client";

import { useActionState, useEffect } from "react";
import { useToast } from "@/components/ui";
import { salvarInformacoes } from "../actions";

type Info = { whatsapp: string; telefone: string; instagram: string; endereco: string; horarios: string; fechado: boolean };

export function InformacoesForm({ info }: { info: Info }) {
  const toast = useToast();
  const [estado, acao, salvando] = useActionState(salvarInformacoes, undefined);
  useEffect(() => {
    if (estado?.ok) toast.show(estado.ok);
    else if (estado?.erro) toast.show(estado.erro, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  return (
    <form action={acao} className="stack" style={{ maxWidth: 720 }}>
      {estado?.erro && <div className="alert alert-error" role="alert">{estado.erro}</div>}
      <section className="panel">
        <div className="panel-head"><h2>Contato</h2></div>
        <div className="panel-body form">
          <div className="row-2">
            <div className="field"><label htmlFor="whatsapp">WhatsApp</label><input id="whatsapp" name="whatsapp" className="input" inputMode="tel" placeholder="(19) 90000-0000" defaultValue={info.whatsapp} maxLength={30} /></div>
            <div className="field"><label htmlFor="telefone">Telefone</label><input id="telefone" name="telefone" className="input" inputMode="tel" defaultValue={info.telefone} maxLength={30} /></div>
          </div>
          <div className="field"><label htmlFor="instagram">Instagram</label><input id="instagram" name="instagram" className="input" placeholder="@seunegocio" defaultValue={info.instagram} maxLength={60} /></div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Endereço e horários</h2></div>
        <div className="panel-body form">
          <div className="field"><label htmlFor="endereco">Endereço</label><input id="endereco" name="endereco" className="input" defaultValue={info.endereco} maxLength={200} /></div>
          <div className="field">
            <label htmlFor="horarios">Horário de funcionamento</label>
            <textarea id="horarios" name="horarios" className="textarea" placeholder={"Terça a domingo: 18h às 23h"} defaultValue={info.horarios} maxLength={500} />
          </div>
          <label className="switch"><input type="checkbox" name="fechado" defaultChecked={info.fechado} />Aviso de “Fechado temporariamente” no site</label>
        </div>
      </section>

      <div className="btn-row"><button className="btn btn-primary" type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar informações"}</button></div>
      {toast.node}
    </form>
  );
}
