// Configuração do adaptador da Cloudflare.
// Sem cache incremental em R2: todas as páginas do painel são dinâmicas (dependem do login),
// e o R2 exigiria ativação com cartão na conta. Plano gratuito apenas.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
