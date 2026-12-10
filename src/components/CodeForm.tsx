"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/login/actions";

export function CodeForm({ action, botao }: { action: (s: FormState, f: FormData) => Promise<FormState>; botao: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form className="form" action={formAction}>
      {state?.erro && <div className="alert alert-error" role="alert">{state.erro}</div>}
      <div className="field">
        <label htmlFor="codigo">Código de 6 números</label>
        <input id="codigo" name="codigo" className="input" inputMode="numeric" autoComplete="one-time-code"
          pattern="\d{6}" maxLength={6} required style={{ fontSize: 22, letterSpacing: "0.4em", textAlign: "center" }} />
      </div>
      <button className="btn btn-primary btn-block" type="submit" disabled={pending}>{pending ? "Verificando…" : botao}</button>
    </form>
  );
}

export function ReenviarCodigo({ action }: { action: (s: FormState) => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} style={{ marginTop: 14 }}>
      {state?.ok && <div className="alert alert-ok" role="status">{state.ok}</div>}
      {state?.erro && <div className="alert alert-error" role="alert">{state.erro}</div>}
      <button className="btn btn-ghost small" type="submit" disabled={pending} style={{ paddingLeft: 0 }}>
        {pending ? "Enviando…" : "Mandar outro código"}
      </button>
    </form>
  );
}
