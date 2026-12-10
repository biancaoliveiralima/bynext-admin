"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { definirSenha } from "../login/actions";

export default function DefinirSenhaPage() {
  const [state, action, pending] = useActionState(definirSenha, undefined);
  return (
    <AuthLayout>
      <h2>Crie sua senha</h2>
      <p className="muted" style={{ marginBottom: 24 }}>
        Mínimo de 10 caracteres, com letras maiúsculas, minúsculas e números.
      </p>
      {state?.erro && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{state.erro}</div>}
      <form className="form" action={action}>
        <div className="field">
          <label htmlFor="senha">Nova senha</label>
          <input id="senha" name="senha" className="input" type="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        </div>
        <div className="field">
          <label htmlFor="confirmacao">Repita a senha</label>
          <input id="confirmacao" name="confirmacao" className="input" type="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar senha"}</button>
      </form>
      <Link href="/" className="btn btn-ghost small" style={{ paddingLeft: 0, marginTop: 14 }}>← Voltar ao painel</Link>
    </AuthLayout>
  );
}
