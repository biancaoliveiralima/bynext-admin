import { Shell } from "@/components/Shell";
import { requireMember } from "@/lib/auth";
import { sair } from "../login/actions";

// A empresa vem da identidade autenticada + vínculo no banco, nunca da URL.
export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireMember();
  return (
    <Shell
      area="cliente"
      sairAction={sair}
      user={{ nome: s.email, detalhe: s.membership.tenantNome }}
      nav={[
        { href: "/painel", label: "Início", icon: "home" },
        { href: "/painel/produtos", label: "Produtos", icon: "box" },
        { href: "/painel/categorias", label: "Categorias", icon: "tag" },
        { href: "/painel/informacoes", label: "Informações do negócio", icon: "store" },
      ]}
    >
      {children}
    </Shell>
  );
}
