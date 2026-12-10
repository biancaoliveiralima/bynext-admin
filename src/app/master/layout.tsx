import { Shell } from "@/components/Shell";
import { requirePlatformAdmin } from "@/lib/auth";
import { sair } from "../login/actions";

export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const s = await requirePlatformAdmin();
  return (
    <Shell
      area="master"
      sairAction={sair}
      user={{ nome: s.email, detalhe: "Super Admin Bynext" }}
      nav={[
        { href: "/master", label: "Visão geral", icon: "home" },
        { href: "/master/clientes", label: "Clientes", icon: "users" },
        { href: "/master/auditoria", label: "Auditoria", icon: "log" },
      ]}
    >
      {children}
    </Shell>
  );
}
