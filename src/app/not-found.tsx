import Link from "next/link";
import { EmptyState } from "@/components/ui";

export default function NaoEncontrado() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <EmptyState icon="box" title="Página não encontrada" text="O endereço não existe ou você não tem acesso a ele."
        action={<Link href="/" className="btn btn-primary">Voltar ao início</Link>} />
    </main>
  );
}
