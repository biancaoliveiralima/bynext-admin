"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { entrar } from "./actions";

function Aviso() {
  const params = useSearchParams();
  if (params.get("senha") === "ok") {
    return <div className="alert alert-info" role="status" style={{ marginBottom: 16 }}>Senha salva. Entre com a nova senha.</div>;
  }
  if (params.get("erro") === "link") {
    return <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>Este link expirou ou já foi usado. Peça um novo.</div>;
  }
  return null;
}

export default function LoginPage() {
  const [state, action, pending] = useActionState(entrar, undefined);

  return (
    <AuthLayout>
      <h2>Entrar</h2>
      <p className="muted" style={{ marginBottom: 24 }}>Use o e-mail e a senha que você recebeu da Bynext.</p>

      <Suspense><Aviso /></Suspense>
      {state?.erro && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{state.erro}</div>}

      <form className="form" action={action}>
        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input id="email" name="email" className="input" type="email" autoComplete="email" placeholder="voce@seunegocio.com.br" required maxLength={254} defaultValue={state?.email} key={state?.email ?? ""} />
        </div>
        <div className="field">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <label htmlFor="senha">Senha</label>
            <Link href="/recuperar-senha" className="small" style={{ color: "var(--brand)" }}>Esqueci minha senha</Link>
          </div>
          <input id="senha" name="senha" className="input" type="password" autoComplete="current-password" required maxLength={200} />
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      </form>

      <p className="small muted" style={{ marginTop: 20 }}>
        O acesso é criado pela equipe Bynext. Não tem acesso? Fale com a equipe Bynext.
      </p>
    </AuthLayout>
  );
}
