"use client";

import { useActionState, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui";
import { alterarStatusCliente, convidarUsuario, novaSenhaProvisoria, type ActionState } from "../../actions";

export function SuspenderCliente({ tenantId, nome, suspenso }: { tenantId: string; nome: string; suspenso: boolean }) {
  const [confirmar, setConfirmar] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={alterarStatusCliente}>
      <input type="hidden" name="tenantId" value={tenantId} />
      <input type="hidden" name="status" value={suspenso ? "ativo" : "suspenso"} />
      {suspenso ? (
        <button className="btn btn-secondary" type="submit">Reativar acesso</button>
      ) : (
        <button className="btn btn-danger" type="button" onClick={() => setConfirmar(true)}>Suspender acesso</button>
      )}
      <ConfirmDialog
        open={confirmar}
        title={`Suspender ${nome}?`}
        text="Todos os usuários deste cliente perderão o acesso ao painel imediatamente. O site público continua funcionando. Você pode reativar depois."
        confirmLabel="Suspender acesso"
        onCancel={() => setConfirmar(false)}
        onConfirm={() => { formRef.current?.requestSubmit(); setConfirmar(false); }}
      />
    </form>
  );
}

export function ConviteForm({ tenantId }: { tenantId: string }) {
  const [state, action, pending] = useActionState(convidarUsuario, undefined);
  return (
    <form className="toolbar" style={{ alignItems: "flex-end" }} action={action}>
      <input type="hidden" name="tenantId" value={tenantId} />
      <div className="field" style={{ flex: 1, minWidth: 200 }}>
        <label htmlFor="inv">Novo usuário (e-mail)</label>
        <input id="inv" name="email" type="email" className="input" style={{ maxWidth: "none" }} required maxLength={254} />
      </div>
      <div className="field">
        <label htmlFor="pap">Papel</label>
        <select id="pap" name="role" className="select"><option value="admin">Admin do cliente</option><option value="editor">Editor</option></select>
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Criando…" : "Criar acesso"}</button>
      {state?.erro && <div className="alert alert-error" role="alert" style={{ width: "100%" }}>{state.erro}</div>}
      <ResultadoAcesso state={state} />
    </form>
  );
}

/** Mostra o resultado; a senha aparece só nesta resposta (não fica salva em lugar nenhum). */
export function ResultadoAcesso({ state }: { state: ActionState }) {
  if (!state?.ok) return null;
  return (
    <div className="alert alert-info" role="status" style={{ width: "100%" }}>
      {state.ok}
      {state.senha && (
        <div style={{ marginTop: 8, lineHeight: 1.8 }}>
          Usuário: <strong>{state.email}</strong><br />
          Senha provisória: <strong className="mono" style={{ fontSize: 15, userSelect: "all" }}>{state.senha}</strong>
        </div>
      )}
    </div>
  );
}

export function NovaSenha({ tenantId, userId, email }: { tenantId: string; userId: string; email: string }) {
  const [state, action, pending] = useActionState(novaSenhaProvisoria, undefined);
  const [confirmar, setConfirmar] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <>
      <form ref={formRef} action={action} style={{ display: "inline" }}>
        <input type="hidden" name="tenantId" value={tenantId} />
        <input type="hidden" name="userId" value={userId} />
        <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => setConfirmar(true)}>
          {pending ? "Gerando…" : "Nova senha"}
        </button>
      </form>
      <ConfirmDialog
        open={confirmar}
        title="Gerar nova senha provisória?"
        text={`A senha atual de ${email} deixa de funcionar. A pessoa recebe uma senha provisória e cria a própria no próximo acesso.`}
        confirmLabel="Gerar nova senha"
        onCancel={() => setConfirmar(false)}
        onConfirm={() => { formRef.current?.requestSubmit(); setConfirmar(false); }}
      />
      {(state?.ok || state?.erro) && (
        <div style={{ textAlign: "left", whiteSpace: "normal", marginTop: 8 }}>
          {state?.erro ? <div className="alert alert-error" role="alert">{state.erro}</div> : <ResultadoAcesso state={state} />}
        </div>
      )}
    </>
  );
}
