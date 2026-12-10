# Fase 5 — Segurança antes de clientes reais

Data: 09/12/2026 · Ambiente testado: banco de **testes** (bynext-admin-staging) e painel publicado em
`https://bynext-admin.bynextsolucoesdigitais.workers.dev`. Nenhum dado real de cliente foi usado.

## O que foi feito

| Proteção | Como funciona |
|---|---|
| Limite de tentativas de senha | 5 erros no mesmo e-mail **ou** 20 erros do mesmo IP em 15 min → login pausado por 15 min. Vale também para o código do celular (Master) e para "Esqueci minha senha". O contador fica no banco, guarda e-mail/IP só como código (md5), e só o servidor consegue usá-lo. Migração `20261209000007_limite_login.sql`. |
| CSP com nonce | O navegador só executa scripts do próprio painel (código sorteado a cada página). Bloqueia código injetado no HTML, embutir o painel em outro site, envio de formulários para fora e plugins. |
| HSTS | O navegador passa a usar sempre HTTPS. |
| Permissions-Policy | Câmera, microfone, localização e pagamento desligados. |

## Evidências (testes executados)

| # | Teste | Resultado |
|---|---|---|
| 1–4 | Visitante anônimo / usuário logado tentam usar ou ler o contador de tentativas | Negado (4/4) |
| 5–8 | 4 erros = livre; 5º erro (com maiúsculas/espaços) = bloqueado; outro e-mail livre; login certo zera | Passou (4/4) |
| 9 | 20 erros de e-mails diferentes no mesmo IP bloqueiam o IP | Passou |
| 10 | E-mail não é guardado em texto | Passou |
| 11 | No ar: 5 senhas erradas com e-mail inventado → 6ª tentativa mostra "Muitas tentativas…" | Passou |
| 12 | No ar: código injetado no HTML (`<img onerror>`) não executa | Bloqueado |
| 13 | No ar: os 13 scripts do painel carregam com nonce, sem erros no console | Passou |
| 14 | Cabeçalhos no ar: CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy | Presentes |
| 15 | Chave `service_role` ou `anon` nos arquivos enviados ao navegador | Nenhuma (0 arquivos) |
| 16 | Anônimo lista fotos / lista pastas de fotos / lê tabela de produtos | Vazio / vazio / negado |
| 17 | Revisão das 16 ações do servidor | Todas exigem login e permissão antes de agir |
| 18 | Isolamento entre clientes (bateria das fases 3–4) | **58/58** |
| 19 | Auditoria de bibliotecas (`npm audit`) | 4 alertas "moderados" em ferramenta de montagem (terser, mapas de código); nenhum mapa é publicado (0 arquivos) → não afeta o painel |

## Riscos que continuam (aceitos ou para depois)

1. **Fotos de produto em rascunho** podem ser abertas por quem tiver o endereço exato. O endereço tem
   dois códigos aleatórios (impossíveis de adivinhar) e ninguém consegue listar as fotos (teste 16).
   Risco baixo; aceito.
2. **Limite do próprio Supabase Auth** é por IP, e ele enxerga o IP da Cloudflare, não do visitante.
   Por isso o limite foi feito no painel (tabela acima). Com muitos clientes entrando ao mesmo tempo,
   acompanhar se aparece "Muitas tentativas" indevido.
3. **Proteção anti-robô (Turnstile)** não foi ligada: o limite de tentativas já cobre adivinhação de
   senha. Pode ser ligada depois, junto com o domínio próprio.
4. **Telas internas (logado) com a CSP nova**: testadas pela dona no endereço publicado (09/12/2026),
   com o usuário de teste do Brasa. Login, lista de produtos e foto do produto (vinda do Storage)
   apareceram normalmente. **Verificado.**
5. **OpenNext no Windows**: a etapa de cache local falha no Windows e foi pulada na publicação
   (`OPEN_NEXT_DEPLOY=true`). O painel não usa esse cache.
6. **E-mail (Brevo)** ainda não configurado: "Esqueci minha senha" e envio de acesso não funcionam.

## Conclusão

Os testes acima passaram. Isso **não** prova ausência total de falhas; prova que os ataques testados
foram barrados. Antes do primeiro cliente real: item 4 (teste logado) e criação do banco de produção.

## Atualização 10/12/2026 — segunda etapa do Master por código no e-mail

Decisão da dona: o aplicativo autenticador (Google/Microsoft Authenticator) é complicado demais.
Trocado por **código de 6 números enviado ao e-mail** (migração `20261210000008_codigo_email_master.sql`).
Clientes continuam entrando só com e-mail e senha (nunca tiveram segunda etapa).

Como funciona: senha certa → o servidor gera o código no banco (só o hash sha256 fica guardado),
manda pelo Brevo → a pessoa digita → o banco marca **aquela sessão** como Master por 12 h.

| Teste (`supabase/tests/remote/codigo_email_master.sql`) | Testes | Produção |
|---|---|---|
| Usuário logado não consegue gerar código sozinho | Passou | Passou |
| Só com a senha (sem código) não é Master | Passou | Passou |
| Não gera código para quem não é Master | Passou | Passou |
| Código tem 6 números e não fica guardado em texto | Passou | Passou |
| Código pedido num navegador não vale em outro (senha roubada) | Passou | Passou |
| Código errado recusado; código certo libera; não pode ser reusado | Passou | Passou |
| Cliente comum não vira Master nem com o id da sessão do Master | Passou | Passou |
| 5 erros bloqueiam o código (nem o certo entra depois) | Passou | Passou |
| Código vencido (10 min) não entra; anônimo não chama | Passou | Passou |
| **Total** | **19/19** | **19/19** |
| Isolamento entre clientes (bateria anterior) | 58/58 | 58/58 |

Limites extras no painel: tentativas de código e pedidos de reenvio passam pelo mesmo contador da
Fase 5 (bloqueio de 15 min). A tela antiga de cadastro do aplicativo só redireciona para a nova.
