import { EmptyState } from "@/components/ui";

export function SemSite() {
  return (
    <section className="panel">
      <EmptyState icon="globe" title="Seu site ainda não foi cadastrado" text="A equipe Bynext está finalizando a configuração. Assim que terminar, você poderá editar o conteúdo por aqui." />
    </section>
  );
}
