-- Testes de isolamento multi-tenant e RLS (dados 100% fictícios).
-- Executar: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(43);

-- ---------------------------------------------------------------------------
-- Dados de teste (como postgres)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a0', 'superadmin@teste.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'ana@clientea.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'edu@clientea.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'bloqueado@clientea.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'bia@clienteb.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'caio@clientec.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'semvinculo@teste.local');

insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000a0');

insert into tenants (id, nome, slug, status) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Cliente A', 'cliente-a', 'ativo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Cliente B', 'cliente-b', 'ativo'),
  ('cccccccc-0000-0000-0000-000000000000', 'Cliente C', 'cliente-c', 'suspenso');

insert into tenant_members (tenant_id, user_id, role, status) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'admin',  'ativo'),
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', 'editor', 'ativo'),
  ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3', 'admin',  'bloqueado'),
  ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b1', 'admin',  'ativo'),
  ('cccccccc-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000c1', 'admin',  'ativo');

insert into sites (id, tenant_id, dominio, site_key) values
  ('aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000000', 'clientea.local', 'aaaaaaaaaaaaaaaaaaaaaaaa'),
  ('bbbbbbbb-5100-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000', 'clienteb.local', 'bbbbbbbbbbbbbbbbbbbbbbbb'),
  ('cccccccc-5100-0000-0000-000000000000', 'cccccccc-0000-0000-0000-000000000000', 'clientec.local', 'cccccccccccccccccccccccc');

insert into categories (id, site_id, nome) values
  ('aaaaaaaa-ca70-0000-0000-000000000000', 'aaaaaaaa-5100-0000-0000-000000000000', 'Bolos A'),
  ('bbbbbbbb-ca70-0000-0000-000000000000', 'bbbbbbbb-5100-0000-0000-000000000000', 'Pizzas B');

insert into products (id, site_id, category_id, nome, preco_centavos, publicado) values
  ('aaaaaaaa-9900-0000-0000-000000000001', 'aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-ca70-0000-0000-000000000000', 'Bolo A publicado', 5000, true),
  ('aaaaaaaa-9900-0000-0000-000000000002', 'aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-ca70-0000-0000-000000000000', 'Bolo A rascunho',  6000, false),
  ('bbbbbbbb-9900-0000-0000-000000000001', 'bbbbbbbb-5100-0000-0000-000000000000', 'bbbbbbbb-ca70-0000-0000-000000000000', 'Pizza B',          7000, true),
  ('cccccccc-9900-0000-0000-000000000001', 'cccccccc-5100-0000-0000-000000000000', null,                                   'Café C',           800,  true);

-- tenant_id foi derivado do site, não informado
select is((select tenant_id from products where id = 'bbbbbbbb-9900-0000-0000-000000000001'),
          'bbbbbbbb-0000-0000-0000-000000000000'::uuid, 'tenant_id do produto é derivado do site');

-- ---------------------------------------------------------------------------
-- Visitante anônimo
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok('select * from tenants',  '42501', null, 'anon: não lê tenants');
select throws_ok('select * from products', '42501', null, 'anon: não lê products');
select throws_ok('select * from tenant_members', '42501', null, 'anon: não lê membros');
select throws_ok($$select list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')$$, '42501', null, 'anon: não executa list_tenant_members');
select is(jsonb_array_length(get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa') -> 'produtos'), 1, 'anon: catálogo público mostra só o produto publicado');
select ok(get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa')::text not like '%rascunho%', 'anon: rascunho não vaza no catálogo');
select ok(get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa')::text not like '%tenant_id%', 'anon: catálogo não expõe tenant_id');
select is(get_public_catalog('nao-existe'), null, 'anon: chave inválida retorna nulo');

-- ---------------------------------------------------------------------------
-- Usuário autenticado sem vínculo
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}', true);

select is((select count(*)::int from tenants), 0, 'sem vínculo: não vê nenhum tenant');
select is((select count(*)::int from products), 0, 'sem vínculo: não vê nenhum produto');
select throws_ok($$insert into products (site_id, nome, preco_centavos) values ('aaaaaaaa-5100-0000-0000-000000000000', 'invasor', 1)$$,
                 '42501', null, 'sem vínculo: não cria produto no Cliente A');

-- ---------------------------------------------------------------------------
-- Ana — admin do Cliente A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal1"}', true);

select results_eq('select id from tenants', $$values ('aaaaaaaa-0000-0000-0000-000000000000'::uuid)$$, 'A: vê somente o próprio tenant');
select is((select count(*)::int from products), 2, 'A: vê somente os 2 produtos do próprio tenant');
select is((select count(*)::int from products where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 0, 'A: filtro direto por tenant B retorna vazio');
select is((select count(*)::int from sites where id = 'bbbbbbbb-5100-0000-0000-000000000000'), 0, 'A: não enumera site de B pelo id');

with u as (update products set preco_centavos = 1 where id = 'bbbbbbbb-9900-0000-0000-000000000001' returning 1)
select is(count(*)::int, 0, 'A: UPDATE em produto de B não afeta nada') from u;
with d as (delete from products where id = 'bbbbbbbb-9900-0000-0000-000000000001' returning 1)
select is(count(*)::int, 0, 'A: DELETE em produto de B não afeta nada') from d;

select throws_ok($$insert into products (site_id, nome, preco_centavos) values ('bbbbbbbb-5100-0000-0000-000000000000', 'injetado', 1)$$,
                 '42501', null, 'A: não cria produto no site de B');
select throws_ok($$insert into products (tenant_id, site_id, nome, preco_centavos) values ('bbbbbbbb-0000-0000-0000-000000000000', 'aaaaaaaa-5100-0000-0000-000000000000', 'forjado', 1)$$,
                 '42501', null, 'A: não pode enviar tenant_id');
select throws_ok($$update products set tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = 'aaaaaaaa-9900-0000-0000-000000000001'$$,
                 '42501', null, 'A: não pode alterar tenant_id');
select throws_ok($$update products set category_id = 'bbbbbbbb-ca70-0000-0000-000000000000' where id = 'aaaaaaaa-9900-0000-0000-000000000001'$$,
                 '23503', null, 'A: não associa produto a categoria de B');
select throws_ok($$insert into tenant_members (tenant_id, user_id, role) values ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'admin')$$,
                 '42501', null, 'A: não se associa ao tenant B');

with u as (update tenant_members set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000a2' returning 1)
select is(count(*)::int, 0, 'A: não altera papéis (somente Bynext)') from u;
with u as (update tenants set status = 'suspenso' where id = 'aaaaaaaa-0000-0000-0000-000000000000' returning 1)
select is(count(*)::int, 0, 'A: não altera o status do próprio tenant') from u;

select throws_ok($$insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
                 '42501', null, 'A: não se promove a Super Admin');
select throws_ok($$update tenants set id = gen_random_uuid()$$, '42501', null, 'A: id do tenant é imutável');

select is((select count(*)::int from list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')), 3, 'A: admin lista membros do próprio tenant');
select throws_ok($$select list_tenant_members('bbbbbbbb-0000-0000-0000-000000000000')$$, '42501', null, 'A: não lista membros de B');

select lives_ok($$insert into products (site_id, nome, preco_centavos) values ('aaaaaaaa-5100-0000-0000-000000000000', 'Novo bolo', 4500)$$,
                'A: cria produto no próprio site');
select is((select count(*)::int from audit_log where tenant_id is distinct from 'aaaaaaaa-0000-0000-0000-000000000000'), 0, 'A: auditoria mostra só o próprio tenant');
select throws_ok($$insert into audit_log (acao, entidade) values ('X', 'Y')$$, '42501', null, 'A: não escreve na auditoria');

select throws_ok($$insert into storage.objects (bucket_id, name) values ('product-images', 'bbbbbbbb-0000-0000-0000-000000000000/x.webp')$$,
                 '42501', null, 'A: não envia arquivo para a pasta de B');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('product-images', '../bbbbbbbb-0000-0000-0000-000000000000/x.webp')$$,
                 '42501', null, 'A: path traversal no Storage é negado');

-- ---------------------------------------------------------------------------
-- Edu — editor do Cliente A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal1"}', true);
with u as (update products set preco_centavos = 5100 where id = 'aaaaaaaa-9900-0000-0000-000000000001' returning 1)
select is(count(*)::int, 1, 'Editor: edita produto do próprio tenant') from u;
with d as (delete from products where id = 'aaaaaaaa-9900-0000-0000-000000000001' returning 1)
select is(count(*)::int, 0, 'Editor: não exclui produtos') from d;
select throws_ok($$select list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')$$, '42501', null, 'Editor: não lista usuários');

-- ---------------------------------------------------------------------------
-- Usuário bloqueado e tenant suspenso
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from products), 0, 'Bloqueado: não vê nada');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from products), 0, 'Tenant suspenso: membro não vê nada');

-- ---------------------------------------------------------------------------
-- Super Admin: exige MFA (aal2)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from tenants), 0, 'Super Admin sem MFA: não vê tenants');
select throws_ok($$insert into tenants (nome, slug) values ('X', 'x-sem-mfa')$$, '42501', null, 'Super Admin sem MFA: não cria tenant');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from tenants), 3, 'Super Admin com MFA: vê todos os tenants');
select lives_ok($$insert into tenants (nome, slug) values ('Cliente D', 'cliente-d')$$, 'Super Admin com MFA: cria tenant');

reset role;
select * from finish();
rollback;
