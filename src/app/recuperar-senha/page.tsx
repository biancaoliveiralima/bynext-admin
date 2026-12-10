"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { recuperarSenha } from "../login/actions";

export default function RecuperarSenhaPage() {
  const [state, action, pending] = useActionState(recuperarSenha, undefined);
  return (
    <AuthLayout>
      <h2>Recuperar senha</h2>
      {state?.ok ? (
        <div className="alert alert-info" role="status" style={{ marginTop: 16 }}>{state.ok}</div>
      ) : (
        <>
          <p className="muted" style={{ marginBottom: 24 }}>Enviaremos um link para você criar uma nova senha.</p>
          <form className="form" action={action}>
            <div className="field">
              <label htmlFor="email">E-mail</label>
              <input id="email" name="email" className="input" type="email" autoComplete="email" required maxLength={254} />
            </div>
            <button className="btn btn-primary btn-block" type="submit" disabled={pending}>{pending ? "Enviando…" : "Enviar link"}</button>
          </form>
        </>
      )}
      <Link href="/login" className="small muted" style={{ display: "inline-block", marginTop: 18 }}>← Voltar ao login</Link>
    </AuthLayout>
  );
}
