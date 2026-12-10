import { AuthLayout } from "@/components/AuthLayout";
import { sair } from "../login/actions";

export const metadata = { title: "Sem acesso" };

export default function SemAcessoPage() {
  return (
    <AuthLayout>
      <h2>Acesso indisponível</h2>
      <p className="muted" style={{ margin: "8px 0 24px" }}>
        Sua conta não está vinculada a nenhum site ativo no momento. Se acha que é um engano, fale com a equipe Bynext.
      </p>
      <form action={sair}><button className="btn btn-secondary">Sair</button></form>
    </AuthLayout>
  );
}
