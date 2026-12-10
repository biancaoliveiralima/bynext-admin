import { getContexto } from "@/lib/portal";
import { InformacoesForm } from "./InformacoesForm";
import { SemSite } from "../SemSite";

export const metadata = { title: "Informações do negócio" };

export default async function InformacoesPage() {
  const { supabase, site } = await getContexto();
  if (!site) return <SemSite />;
  const { data } = await supabase.from("business_info")
    .select("whatsapp, telefone, instagram, endereco, horarios, fechado_temporariamente")
    .eq("site_id", site.id).maybeSingle();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Informações do negócio</h1>
          <p className="muted">Contato, endereço e horários exibidos no site.</p>
        </div>
      </div>
      <InformacoesForm
        info={{
          whatsapp: data?.whatsapp ?? "", telefone: data?.telefone ?? "", instagram: data?.instagram ?? "",
          endereco: data?.endereco ?? "", horarios: data?.horarios ?? "", fechado: data?.fechado_temporariamente ?? false,
        }}
      />
    </>
  );
}
