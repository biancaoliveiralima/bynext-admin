import { redirect } from "next/navigation";

// O aplicativo autenticador foi substituído pelo código por e-mail (10/12/2026).
// Endereço antigo mantido só para mandar quem chegar aqui para a tela certa.
export default function MfaCadastroPage() {
  redirect("/login/verificacao");
}
