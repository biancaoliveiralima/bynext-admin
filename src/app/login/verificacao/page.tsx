import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/AuthLayout";
import { CodeForm, ReenviarCodigo } from "@/components/CodeForm";
import { getSessao } from "@/lib/auth";
import { reenviarCodigo, sair, verificarCodigo } from "../actions";

export const metadata = { title: "Código de acesso" };

export default async function VerificacaoPage({ searchParams }: { searchParams: Promise<{ falha?: string }> }) {
  const s = await getSessao();
  if (!s) redirect("/login");
  if (!s.isPlatformAdmin) redirect("/");
  if (s.masterVerificado) redirect("/master");
  const { falha } = await searchParams;

  return (
    <AuthLayout>
      <h2>Código de acesso</h2>
      <p className="muted" style={{ marginBottom: 24 }}>
        Mandamos um código de 6 números para <strong>{s.email}</strong>. Ele vale por 10 minutos.
        Se não aparecer, olhe também no Spam e em Promoções.
      </p>
      {falha && <div className="alert alert-error" role="alert">Não conseguimos enviar o e-mail. Clique em &quot;Mandar outro código&quot;.</div>}
      <CodeForm action={verificarCodigo} botao="Entrar" />
      <ReenviarCodigo action={reenviarCodigo} />
      <form action={sair}><button className="btn btn-ghost small" style={{ paddingLeft: 0, marginTop: 6 }}>← Sair e voltar ao login</button></form>
    </AuthLayout>
  );
}
