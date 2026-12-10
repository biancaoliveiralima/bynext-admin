# Fase 3 — Autenticação, papéis e isolamento multi-tenant

Status em 09/12/2026: banco aplicado no projeto de testes `bynext-admin-staging` (Supabase Free, São Paulo) e testes de isolamento executados.

## Evidências

| Teste | Comando | Ambiente | Data | Resultado |
|---|---|---|---|---|
| Migrations | `npx supabase db push --remote` | staging | 09/12/2026 | 4 migrations aplicadas sem erro |
| Isolamento multi-tenant (43 casos) | `npx supabase db query --remote --yes -f supabase/tests/remote/isolamento_remoto.sql` | staging | 09/12/2026 | **APROVADO — 43/43**, 0 reprovados |
| Reteste após correção (50 casos: + suspender cliente, alterar site, bloquear membro, efeitos imediatos) | mesmo comando | staging | 09/12/2026 | **APROVADO — 50/50**, 0 reprovados |
| Limpeza após testes | consulta de contagem | staging | 09/12/2026 | 0 tenants, 0 usuários de teste, 0 auditoria (rollback confirmado) |
| Verificador do Supabase (advisors) | `npx supabase db advisors --remote` | staging | 09/12/2026 | 3 avisos, todos intencionais: `get_public_catalog` (porta pública, testes 6–9) e `list_tenant_members` (checa permissão, testes 5/29/37) |
| Rotas internas sem login | navegador: `/master` | staging + local | 09/12/2026 | **APROVADO** — redireciona para `/login` |
| Login do cliente | navegador: admin@clientea.test | staging + local | 09/12/2026 | **APROVADO** — entra em `/painel` com a empresa correta |
| Cliente tentando abrir o Master | navegador: `/master/clientes` logado como Cliente A | staging + local | 09/12/2026 | **APROVADO** — volta para `/painel` |
| Cookie de sessão legível por JavaScript | `document.cookie` | staging + local | 09/12/2026 | **REPROVADO → corrigido** (cookies `HttpOnly` + `SameSite=Lax`) |
| Reteste do cookie | `document.cookie` após novo login | staging + local | 09/12/2026 | **APROVADO** — nenhum cookie visível ao JavaScript |
| Sair (logout) | botão Sair | staging + local | 09/12/2026 | **APROVADO** — volta para `/login`, cookie removido |
| Super Admin sem MFA tentando abrir o Master | navegador: `/master/clientes` | staging + local | 09/12/2026 | **APROVADO** — redireciona para a verificação |
| Cadastro de MFA (TOTP) e entrada no Master | navegador | staging + local | 09/12/2026 | **APROVADO** — entra em `/master` com dados reais e auditoria |
| Suspender/reativar cliente pela tela | navegador, cliente fictício B | staging + local | 09/12/2026 | **REPROVADO → corrigido → APROVADO** (ver bugs abaixo) |

O teste pgTAP original (`supabase/tests/database/01_isolamento.test.sql`) exige Docker e **não foi executado**; a versão remota cobre os mesmos 43 casos.

Configuração de login aplicada no projeto (`npx supabase config push`): cadastro aberto desligado, senha mínima de 10 caracteres com maiúsculas/minúsculas/números, troca de senha exige login recente, MFA TOTP ativo.

**Não aplicado:** modelos de e-mail em português — o plano gratuito só permite personalizar com SMTP próprio. Até configurar o SMTP, os convites e a recuperação de senha usam o e-mail padrão do Supabase, cujo link **não** passa pela rota `/auth/confirm`; o fluxo de convite ponta a ponta fica **NÃO TESTADO**.

## Bugs encontrados e corrigidos nesta fase

1. **Cookie de sessão acessível por JavaScript** (risco de roubo de sessão via XSS) → `src/lib/supabase/cookies.ts`.
2. **Nenhuma alteração de cliente funcionava** (erro 42703 no gatilho `immutable_ids`, que lia `tenant_id` na tabela `tenants`) → migration `20261209000005_fix_immutable_ids.sql`. Os testes originais não cobriam alteração bem-sucedida; 7 casos foram acrescentados.
3. **Janela de confirmação enviava o formulário duas vezes** (botões sem `type="button"`) → `src/components/ui.tsx`.
4. **Falhas do banco eram ignoradas em silêncio** nas ações de suspender/bloquear → agora mostram erro (`src/app/master/actions.ts`; verificado só por checagem de tipos).

Descoberta: em projetos Supabase novos, a chave `service_role` não tem acesso às tabelas. Mantivemos assim (menor privilégio): ela só é usada para a API de Auth (convites).

## Arquivos

| O quê | Onde |
|---|---|
| Tabelas | `supabase/migrations/20261209000001_core_schema.sql` |
| Funções de autorização, triggers de integridade e auditoria | `supabase/migrations/20261209000002_functions_triggers.sql` |
| Privilégios por coluna + políticas RLS | `supabase/migrations/20261209000003_rls_grants.sql` |
| RPCs (`list_tenant_members`, `get_public_catalog`) e Storage | `supabase/migrations/20261209000004_rpcs_storage.sql` |
| Testes de isolamento (43 verificações) | `supabase/tests/database/01_isolamento.test.sql` |
| Sessão, papéis e guardas no servidor | `src/lib/auth.ts`, `src/proxy.ts` |
| Login, MFA, recuperação e definição de senha | `src/app/login/actions.ts` e páginas em `src/app/login`, `src/app/definir-senha`, `src/app/auth/confirm` |
| Painel Master com banco real | `src/app/master/**` |

## Três barreiras

1. **Servidor (Next.js)** — cada página e Server Action chama `requirePlatformAdmin()` ou `requireMember()`. A empresa do cliente vem do vínculo no banco, nunca da URL.
2. **Privilégios por coluna** — o papel `authenticated` não pode enviar `tenant_id`, `id`, `updated_by` etc. Tentar dá “permission denied”.
3. **RLS** — toda tabela com RLS ativa e política explícita por operação; `anon` não acessa nenhuma tabela.

## Inventário RLS

| Tabela | Ler | Criar | Alterar | Excluir |
|---|---|---|---|---|
| tenants | membro ativo / Super Admin | Super Admin | Super Admin | ninguém |
| platform_admins | o próprio usuário | ninguém | ninguém | ninguém |
| tenant_members | o próprio, admin do tenant, Super Admin | Super Admin | Super Admin | Super Admin |
| sites | membro / Super Admin | Super Admin | Super Admin | ninguém |
| categories, products | membro / Super Admin | admin ou editor / Super Admin | admin ou editor / Super Admin | admin do tenant / Super Admin |
| product_images | membro / Super Admin | admin ou editor | admin ou editor | admin ou editor |
| business_info | membro / Super Admin | admin ou editor | admin ou editor | ninguém |
| audit_log | admin do tenant (só o seu) / Super Admin | só trigger | ninguém | ninguém |
| storage `product-images` | membro (pasta do tenant) | admin ou editor na pasta `{tenant_id}/` | idem | idem |

“Super Admin” = está em `platform_admins` **e** a sessão passou pelo MFA (`aal2`). “Membro” = vínculo `ativo` em um tenant `ativo`.

## Decisões e riscos conhecidos

- O primeiro cadastro de MFA do Super Admin acontece logo após o primeiro login com senha. Recomendação: cadastrar o MFA imediatamente após criar a conta.
- Fotos de produtos ficam em bucket público (URL acessível por quem tiver o link, inclusive de produtos em rascunho). Pendente de decisão da proprietária (item 7 do plano).
- Bloquear um usuário corta o acesso aos dados na hora (RLS), mas a sessão dele só expira com o token (até 1 h). Encerrar sessões na hora fica para a Fase 5.
- Convidar um e-mail que já tem conta ainda não é suportado (mensagem clara na tela).
- CSP, rate limiting na Cloudflare e Turnstile ficam para a Fase 5.
- O portal do cliente ainda mostra dados de exemplo; passa a usar o banco na Fase 4.

## Como executar (quando o ambiente estiver disponível)

```
npx supabase start          # banco local (requer Docker)
npx supabase test db        # roda os testes de isolamento
node --env-file=.env.local scripts/seed-dev.mjs   # dados fictícios para o navegador
```
