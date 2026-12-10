// Cria dados FICTÍCIOS para testar o painel no navegador.
// 1) Cria/atualiza os usuários pela API de Auth (service_role, que NÃO tem acesso às tabelas).
// 2) Gera supabase/.temp/seed-dev.sql com clientes, sites e produtos fictícios.
// Uso:
//   SEED_ALLOW_PROJECT_REF=<ref> node --env-file=.env.local scripts/seed-dev.mjs
//   npx supabase db query --remote --yes -f supabase/.temp/seed-dev.sql
// As senhas geradas vão para .dev-credentials.local (ignorado pelo Git).
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (.env.local).");
// Só roda no Supabase local ou no projeto de TESTES informado explicitamente em SEED_ALLOW_PROJECT_REF.
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
const ref = process.env.SEED_ALLOW_PROJECT_REF;
const staging = ref && /^[a-z0-9]{20}$/.test(ref) && url === `https://${ref}.supabase.co`;
if (!local && !staging) throw new Error("Este script só roda no Supabase local ou no projeto de testes (SEED_ALLOW_PROJECT_REF).");

const auth = createClient(url, key, { auth: { persistSession: false } }).auth.admin;
const senha = () => `Dev-${randomBytes(9).toString("base64url")}9a`;

const usuarios = [
  { email: "superadmin@bynext.test", papel: "super" },
  { email: "admin@clientea.test", papel: "A" },
  { email: "admin@clienteb.test", papel: "B" },
];

const { data: lista, error: eList } = await auth.listUsers();
if (eList) throw eList;
const linhas = ["# Credenciais FICTÍCIAS do projeto de testes (não usar em produção)", ""];
const ids = {};
for (const u of usuarios) {
  const pass = senha();
  const existente = lista.users.find((x) => x.email === u.email);
  if (existente) {
    const { error } = await auth.updateUserById(existente.id, { password: pass, email_confirm: true });
    if (error) throw error;
    ids[u.papel] = existente.id;
  } else {
    const { data, error } = await auth.createUser({ email: u.email, password: pass, email_confirm: true });
    if (error) throw error;
    ids[u.papel] = data.user.id;
  }
  linhas.push(`${u.email}  ${pass}`);
}
writeFileSync(".dev-credentials.local", linhas.join("\n") + "\n");

const uuid = /^[0-9a-f-]{36}$/;
if (!Object.values(ids).every((i) => uuid.test(i))) throw new Error("id inesperado");

const sql = `-- Gerado por scripts/seed-dev.mjs — dados FICTÍCIOS
insert into public.platform_admins (user_id) values ('${ids.super}') on conflict do nothing;

with t as (
  insert into public.tenants (nome, slug, segmento) values
    ('Doceria Exemplo (Cliente A)', 'cliente-a', 'Confeitaria'),
    ('Pizzaria Modelo (Cliente B)', 'cliente-b', 'Restaurante')
  on conflict (slug) do update set nome = excluded.nome
  returning id, slug
)
insert into public.sites (tenant_id, dominio, status)
select id, case slug when 'cliente-a' then 'clientea.test' else 'clienteb.test' end, 'em_integracao' from t
on conflict (dominio) do nothing;

insert into public.tenant_members (tenant_id, user_id, role, status)
select id, case slug when 'cliente-a' then '${ids.A}'::uuid else '${ids.B}'::uuid end, 'admin', 'ativo'
from public.tenants where slug in ('cliente-a', 'cliente-b')
on conflict (tenant_id, user_id) do nothing;

insert into public.products (site_id, nome, preco_centavos, publicado)
select s.id, p.nome, p.preco, p.pub
from public.sites s
join (values
  ('clientea.test', 'Bolo de cenoura', 6500, true),
  ('clientea.test', 'Bolo de limão (rascunho)', 7000, false),
  ('clienteb.test', 'Pizza margherita', 5900, true),
  ('clienteb.test', 'Calzone (rascunho)', 4900, false)
) as p(dominio, nome, preco, pub) on p.dominio = s.dominio
where not exists (select 1 from public.products x where x.site_id = s.id);

select (select count(*) from public.tenants) as clientes, (select count(*) from public.products) as produtos;
`;
mkdirSync("supabase/.temp", { recursive: true });
writeFileSync("supabase/.temp/seed-dev.sql", sql);
console.log("Usuários fictícios prontos (credenciais em .dev-credentials.local). SQL em supabase/.temp/seed-dev.sql");
