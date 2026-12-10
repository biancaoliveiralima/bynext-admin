# Fase 4 — Portal do cliente com dados reais

Status em 09/12/2026: portal do cliente ligado ao banco no projeto de testes `bynext-admin-staging`.
Nada publicado em produção. Nenhum site de cliente foi alterado.

## O que foi feito

- **Produtos:** listar, buscar, criar, editar, excluir (só admin do cliente), marcar esgotado, mostrar/ocultar no site,
  etiqueta de destaque (ex.: "Mais pedido") e posição no cardápio.
- **Fotos:** até 6 por produto, até 5 MB, JPG/PNG/WebP. O servidor confere o **conteúdo real** do arquivo (não o nome),
  gera o nome do arquivo e grava na pasta da empresa (`{tenant_id}/{produto}/{aleatório}`).
- **Categorias:** criar, renomear, mostrar/ocultar no site, excluir (só admin do cliente; os produtos ficam sem categoria).
- **Informações do negócio:** WhatsApp, telefone, Instagram, endereço, horários e aviso de "Fechado temporariamente".
- **Início do portal:** números reais, domínio do site e botão "Ver meu site".
- **Primeiro acesso com senha provisória** (escolha da proprietária): o Master cria usuário + senha provisória forte
  (14 caracteres, gerador criptográfico), válida por 48 h. No primeiro acesso o painel só permite criar a senha nova.
  A marca de "senha provisória" fica no `app_metadata`, que o usuário não consegue alterar.
  "Nova senha" no Master gera outra senha provisória para um membro do cliente.
- **E-mail:** envio pelo Brevo (gratuito) já programado, **ativado quando** `BREVO_API_KEY` e `EMAIL_REMETENTE`
  forem configurados. Até lá, a senha aparece **uma única vez** na tela do Master para ser repassada por canal seguro.
- **Catálogo público** `GET /api/public/catalogo/{chave-do-site}`: o que os sites dos clientes consultam.
  Só itens publicados; produto de categoria oculta não aparece; sem dados internos. Cache de ~30 s.
- Migration `20261209000006_destaque_catalogo.sql` (não destrutiva: só acrescenta a coluna `destaque` e atualiza a função pública).

## Evidências

| Teste | Comando / método | Ambiente | Data | Resultado |
|---|---|---|---|---|
| Isolamento + catálogo (58 casos) | `npx supabase db query --remote --yes -f supabase/tests/remote/isolamento_remoto.sql` | staging | 09/12/2026 | **APROVADO — 58/58** |
| Criar cliente pelo Master com senha provisória | navegador, cliente fictício "Brasa de Rua (TESTE)", e-mail `brasa@bynext.test` | staging + local | 09/12/2026 | **APROVADO** — senha exibida uma vez (e-mail não configurado) |
| Senha provisória obriga a criar senha nova | navegador: tentar abrir `/painel/produtos` | staging + local | 09/12/2026 | **APROVADO** — redireciona para `/definir-senha` |
| Senha provisória deixa de valer após a troca | navegador: login com a senha antiga | staging + local | 09/12/2026 | **APROVADO** — "E-mail ou senha incorretos" |
| Categorias, produto, preço, etiqueta, informações | navegador | staging + local | 09/12/2026 | **APROVADO** |
| Arquivo falso (texto com `<script>`) renomeado para `.jpg` | navegador | staging + local | 09/12/2026 | **APROVADO** — recusado: "Formato não aceito" |
| Foto real | navegador | staging + local | 09/12/2026 | **APROVADO** — gravada na pasta da empresa |
| Catálogo público | `curl /api/public/catalogo/{chave}` | local → staging | 09/12/2026 | **APROVADO** — preço novo, etiqueta, foto e contato; chave inexistente/malformada → 404 |
| Cliente abrindo produto de outro cliente pela URL | navegador, logado como Brasa, id de produto do Cliente A | staging + local | 09/12/2026 | **APROVADO** — 404 |

## Problemas encontrados nos testes

1. **E-mail apagado após senha errada no login** (o React limpa o formulário) → corrigido e **retestado**: o e-mail continua preenchido.
2. **Página de erro 404 em inglês** → criada página em português e **retestada**.
3. **Expectativa errada no teste 58**: a exclusão direta de arquivos pelo banco é bloqueada pelo Supabase (mais restrito do que o teste previa). Teste corrigido; não é falha de segurança.

## NÃO TESTADO / pendências

- **Envio real do e-mail** (falta criar a conta gratuita no Brevo e configurar as duas chaves).
- Editor (papel "Editor") no navegador — coberto só pelos testes de banco (35–37).
- Recuperação de senha por e-mail ("Esqueci minha senha"): depende do envio de e-mail.
- Fotos de produtos em **rascunho** ficam acessíveis a quem souber o endereço exato (nome aleatório, não listável).
  O endereço da foto contém o identificador interno da empresa (não dá acesso a nada sozinho). Risco baixo; reavaliar na Fase 5.
- Limite de requisições no catálogo público, CSP e proteção contra robôs: **Fase 5**.
