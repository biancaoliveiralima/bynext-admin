# Bynext Admin

Painel **multi-cliente (multi-tenant)** onde pequenos negócios atualizam o conteúdo do próprio site —
produtos, preços, fotos, categorias e informações de contato — sem mexer em código.
A agência (Bynext Soluções Digitais) administra todos os clientes por um **painel Master**.

> Projeto desenvolvido por **Bynext Soluções Digitais**.

## Funcionalidades

**Portal do cliente**
- Cadastro de produtos com preço, descrição, destaque e até 6 fotos
- Categorias com ordem e visibilidade no site
- Marcar produto como esgotado/disponível com um clique
- Informações do negócio (WhatsApp, endereço, horário, aberto/fechado)

**Painel Master (agência)**
- Cadastro de clientes e envio automático de acesso por e-mail (senha provisória de 48 h)
- Suspender/reativar clientes e bloquear usuários
- Registro de auditoria de todas as alterações

**Site do cliente**
- API pública somente leitura (`GET /api/public/catalogo/{siteKey}`) que o site consome
- O site continua funcionando com um cardápio reserva se o painel estiver fora do ar

## Segurança

- **Isolamento entre clientes no banco** com Row Level Security (PostgreSQL): um cliente nunca
  enxerga dados de outro — 58 testes automatizados de invasão entre clientes
- Segunda etapa de acesso do Master por **código enviado por e-mail**, vinculado à sessão
  (19 testes automatizados)
- Limite de tentativas de login (por e-mail e por IP real do visitante)
- Content Security Policy com *nonce*, HSTS, cookies HttpOnly
- Nenhuma chave no navegador: todo acesso ao banco passa pelo servidor
- Upload de fotos conferindo o tipo real do arquivo (não só a extensão)

Relatórios com as evidências de cada fase estão em [`docs/`](docs).

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Interface e servidor | Next.js 16 (App Router, Server Actions), React 19, TypeScript |
| Banco, login e arquivos | Supabase (PostgreSQL, Auth, Storage) |
| Hospedagem | Cloudflare Workers (via OpenNext) |
| E-mails | Brevo (API transacional) |
| Validação | Zod |

## Estrutura

```
src/
  app/
    login/          entrada, código por e-mail, recuperação de senha
    master/         painel da agência (clientes, auditoria)
    painel/         portal do cliente (produtos, categorias, informações)
    api/public/     catálogo público lido pelos sites
  components/       componentes de interface
  lib/              autenticação, acesso ao banco, e-mails, limites
  proxy.ts          sessão, áreas protegidas e CSP
supabase/
  migrations/       estrutura do banco, regras de acesso (RLS) e funções
  tests/            testes de isolamento e de segurança
docs/               relatórios de cada fase
```

## Como rodar localmente

Pré-requisitos: Node.js 20+ e um projeto no [Supabase](https://supabase.com).

```bash
npm install
cp .env.example .env.local      # preencha com as chaves do SEU projeto Supabase
npx supabase db push            # cria tabelas, regras e funções
npm run dev
```

Publicação na Cloudflare: `npm run cf:deploy` (as chaves vão como *secrets* do Worker,
nunca no código).

## Licença

Todos os direitos reservados © Bynext Soluções Digitais.
