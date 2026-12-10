-- Testes de isolamento para rodar em projeto HOSPEDADO sem Docker:
--   npx supabase db query --remote --yes -f supabase/tests/remote/isolamento_remoto.sql
-- Mesmo conteúdo do teste pgTAP (supabase/tests/database/01_isolamento.test.sql), em formato autocontido.
-- GARANTIA: o bloco termina SEMPRE com RAISE EXCEPTION, o que desfaz TUDO (dados fictícios não ficam no banco).
-- O resultado aparece na mensagem de erro, entre RESULTADO_INICIO e RESULTADO_FIM.
do $do$
declare
  t record;
  v text;
  estado text;
  passou boolean;
  saida text := '';
  total int := 0;
  falhas int := 0;
  claims jsonb := jsonb_build_object(
    'anon', '{"role":"anon"}',
    'sem',  '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}',
    'ana',  '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal1"}',
    'edu',  '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal1"}',
    'blk',  '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal1"}',
    'caio', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}',
    'bia',  '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal1"}',
    'sa1',  '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated","aal":"aal1"}',
    'sa2',  '{"sub":"00000000-0000-0000-0000-0000000000a0","role":"authenticated","aal":"aal2"}'
  );
begin
  -- ------------------------------------------------------------------ dados fictícios
  insert into auth.users (id, email) values
    ('00000000-0000-0000-0000-0000000000a0', 'superadmin@teste.local'),
    ('00000000-0000-0000-0000-0000000000a1', 'ana@clientea.local'),
    ('00000000-0000-0000-0000-0000000000a2', 'edu@clientea.local'),
    ('00000000-0000-0000-0000-0000000000a3', 'bloqueado@clientea.local'),
    ('00000000-0000-0000-0000-0000000000b1', 'bia@clienteb.local'),
    ('00000000-0000-0000-0000-0000000000c1', 'caio@clientec.local'),
    ('00000000-0000-0000-0000-0000000000d1', 'semvinculo@teste.local');
  insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000a0');
  insert into public.tenants (id, nome, slug, status) values
    ('aaaaaaaa-0000-0000-0000-000000000000', 'Cliente A', 'teste-cliente-a', 'ativo'),
    ('bbbbbbbb-0000-0000-0000-000000000000', 'Cliente B', 'teste-cliente-b', 'ativo'),
    ('cccccccc-0000-0000-0000-000000000000', 'Cliente C', 'teste-cliente-c', 'suspenso');
  insert into public.tenant_members (tenant_id, user_id, role, status) values
    ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'admin',  'ativo'),
    ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', 'editor', 'ativo'),
    ('aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3', 'admin',  'bloqueado'),
    ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b1', 'admin',  'ativo'),
    ('cccccccc-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000c1', 'admin',  'ativo');
  insert into public.sites (id, tenant_id, dominio, site_key) values
    ('aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000000', 'teste-clientea.local', 'aaaaaaaaaaaaaaaaaaaaaaaa'),
    ('bbbbbbbb-5100-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000', 'teste-clienteb.local', 'bbbbbbbbbbbbbbbbbbbbbbbb'),
    ('cccccccc-5100-0000-0000-000000000000', 'cccccccc-0000-0000-0000-000000000000', 'teste-clientec.local', 'cccccccccccccccccccccccc');
  insert into public.categories (id, site_id, nome) values
    ('aaaaaaaa-ca70-0000-0000-000000000000', 'aaaaaaaa-5100-0000-0000-000000000000', 'Bolos A'),
    ('bbbbbbbb-ca70-0000-0000-000000000000', 'bbbbbbbb-5100-0000-0000-000000000000', 'Pizzas B');
  insert into public.products (id, site_id, category_id, nome, preco_centavos, publicado) values
    ('aaaaaaaa-9900-0000-0000-000000000001', 'aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-ca70-0000-0000-000000000000', 'Bolo A publicado', 5000, true),
    ('aaaaaaaa-9900-0000-0000-000000000002', 'aaaaaaaa-5100-0000-0000-000000000000', 'aaaaaaaa-ca70-0000-0000-000000000000', 'Bolo A rascunho',  6000, false),
    ('bbbbbbbb-9900-0000-0000-000000000001', 'bbbbbbbb-5100-0000-0000-000000000000', 'bbbbbbbb-ca70-0000-0000-000000000000', 'Pizza B',          7000, true),
    ('cccccccc-9900-0000-0000-000000000001', 'cccccccc-5100-0000-0000-000000000000', null,                                   'Café C',           800,  true);

  -- ------------------------------------------------------------------ casos de teste
  -- espera: 'negado' (SQLSTATE 42501), 'fk' (23503), 'ok' (sem erro), ou o valor exato esperado do resultado (texto)
  for t in
    select * from (values
      (1,  'postgres', 'tenant_id do produto é derivado do site', $q$select tenant_id::text from public.products where id = 'bbbbbbbb-9900-0000-0000-000000000001'$q$, 'bbbbbbbb-0000-0000-0000-000000000000'),
      (2,  'anon', 'anon: não lê tenants',  $q$select count(*)::text from public.tenants$q$, 'negado'),
      (3,  'anon', 'anon: não lê products', $q$select count(*)::text from public.products$q$, 'negado'),
      (4,  'anon', 'anon: não lê membros',  $q$select count(*)::text from public.tenant_members$q$, 'negado'),
      (5,  'anon', 'anon: não executa list_tenant_members', $q$select count(*)::text from public.list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')$q$, 'negado'),
      (6,  'anon', 'anon: catálogo público mostra só o produto publicado', $q$select jsonb_array_length(public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa') -> 'produtos')::text$q$, '1'),
      (7,  'anon', 'anon: rascunho não vaza no catálogo', $q$select (public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa')::text not like '%rascunho%')::text$q$, 'true'),
      (8,  'anon', 'anon: catálogo não expõe tenant_id', $q$select (public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa')::text not like '%tenant_id%')::text$q$, 'true'),
      (9,  'anon', 'anon: chave inválida retorna nulo', $q$select coalesce(public.get_public_catalog('nao-existe')::text, 'NULO')$q$, 'NULO'),
      (10, 'sem', 'sem vínculo: não vê nenhum tenant', $q$select count(*)::text from public.tenants$q$, '0'),
      (11, 'sem', 'sem vínculo: não vê nenhum produto', $q$select count(*)::text from public.products$q$, '0'),
      (12, 'sem', 'sem vínculo: não cria produto no Cliente A', $q$insert into public.products (site_id, nome, preco_centavos) values ('aaaaaaaa-5100-0000-0000-000000000000', 'invasor', 1)$q$, 'negado'),
      (13, 'ana', 'A: vê somente o próprio tenant', $q$select string_agg(id::text, ',') from public.tenants$q$, 'aaaaaaaa-0000-0000-0000-000000000000'),
      (14, 'ana', 'A: vê somente os 2 produtos do próprio tenant', $q$select count(*)::text from public.products$q$, '2'),
      (15, 'ana', 'A: filtro direto por tenant B retorna vazio', $q$select count(*)::text from public.products where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000'$q$, '0'),
      (16, 'ana', 'A: não enumera site de B pelo id', $q$select count(*)::text from public.sites where id = 'bbbbbbbb-5100-0000-0000-000000000000'$q$, '0'),
      (17, 'ana', 'A: UPDATE em produto de B não afeta nada', $q$with u as (update public.products set preco_centavos = 1 where id = 'bbbbbbbb-9900-0000-0000-000000000001' returning 1) select count(*)::text from u$q$, '0'),
      (18, 'ana', 'A: DELETE em produto de B não afeta nada', $q$with d as (delete from public.products where id = 'bbbbbbbb-9900-0000-0000-000000000001' returning 1) select count(*)::text from d$q$, '0'),
      (19, 'ana', 'A: não cria produto no site de B', $q$insert into public.products (site_id, nome, preco_centavos) values ('bbbbbbbb-5100-0000-0000-000000000000', 'injetado', 1)$q$, 'negado'),
      (20, 'ana', 'A: não pode enviar tenant_id', $q$insert into public.products (tenant_id, site_id, nome, preco_centavos) values ('bbbbbbbb-0000-0000-0000-000000000000', 'aaaaaaaa-5100-0000-0000-000000000000', 'forjado', 1)$q$, 'negado'),
      (21, 'ana', 'A: não pode alterar tenant_id', $q$update public.products set tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = 'aaaaaaaa-9900-0000-0000-000000000001'$q$, 'negado'),
      (22, 'ana', 'A: não associa produto a categoria de B', $q$update public.products set category_id = 'bbbbbbbb-ca70-0000-0000-000000000000' where id = 'aaaaaaaa-9900-0000-0000-000000000001'$q$, 'fk'),
      (23, 'ana', 'A: não se associa ao tenant B', $q$insert into public.tenant_members (tenant_id, user_id, role) values ('bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'admin')$q$, 'negado'),
      (24, 'ana', 'A: não altera papéis (somente Bynext)', $q$with u as (update public.tenant_members set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000a2' returning 1) select count(*)::text from u$q$, '0'),
      (25, 'ana', 'A: não altera o status do próprio tenant', $q$with u as (update public.tenants set status = 'suspenso' where id = 'aaaaaaaa-0000-0000-0000-000000000000' returning 1) select count(*)::text from u$q$, '0'),
      (26, 'ana', 'A: não se promove a Super Admin', $q$insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000a1')$q$, 'negado'),
      (27, 'ana', 'A: id do tenant é imutável', $q$update public.tenants set id = gen_random_uuid()$q$, 'negado'),
      (28, 'ana', 'A: admin lista membros do próprio tenant', $q$select count(*)::text from public.list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')$q$, '3'),
      (29, 'ana', 'A: não lista membros de B', $q$select count(*)::text from public.list_tenant_members('bbbbbbbb-0000-0000-0000-000000000000')$q$, 'negado'),
      (30, 'ana', 'A: cria produto no próprio site', $q$insert into public.products (site_id, nome, preco_centavos) values ('aaaaaaaa-5100-0000-0000-000000000000', 'Novo bolo', 4500)$q$, 'ok'),
      (31, 'ana', 'A: auditoria mostra só o próprio tenant', $q$select count(*)::text from public.audit_log where tenant_id is distinct from 'aaaaaaaa-0000-0000-0000-000000000000'$q$, '0'),
      (32, 'ana', 'A: não escreve na auditoria', $q$insert into public.audit_log (acao, entidade) values ('X', 'Y')$q$, 'negado'),
      (33, 'ana', 'A: não envia arquivo para a pasta de B', $q$insert into storage.objects (bucket_id, name) values ('product-images', 'bbbbbbbb-0000-0000-0000-000000000000/x.webp')$q$, 'negado'),
      (34, 'ana', 'A: path traversal no Storage é negado', $q$insert into storage.objects (bucket_id, name) values ('product-images', '../bbbbbbbb-0000-0000-0000-000000000000/x.webp')$q$, 'negado'),
      (35, 'edu', 'Editor: edita produto do próprio tenant', $q$with u as (update public.products set preco_centavos = 5100 where id = 'aaaaaaaa-9900-0000-0000-000000000001' returning 1) select count(*)::text from u$q$, '1'),
      (36, 'edu', 'Editor: não exclui produtos', $q$with d as (delete from public.products where id = 'aaaaaaaa-9900-0000-0000-000000000001' returning 1) select count(*)::text from d$q$, '0'),
      (37, 'edu', 'Editor: não lista usuários', $q$select count(*)::text from public.list_tenant_members('aaaaaaaa-0000-0000-0000-000000000000')$q$, 'negado'),
      (38, 'blk', 'Bloqueado: não vê nada', $q$select count(*)::text from public.products$q$, '0'),
      (39, 'caio', 'Tenant suspenso: membro não vê nada', $q$select count(*)::text from public.products$q$, '0'),
      (40, 'sa1', 'Super Admin sem MFA: não vê tenants', $q$select count(*)::text from public.tenants where slug like 'teste-%'$q$, '0'),
      (41, 'sa1', 'Super Admin sem MFA: não cria tenant', $q$insert into public.tenants (nome, slug) values ('X', 'teste-x-sem-mfa')$q$, 'negado'),
      (42, 'sa2', 'Super Admin com MFA: vê todos os tenants de teste', $q$select count(*)::text from public.tenants where slug like 'teste-%'$q$, '3'),
      (43, 'sa2', 'Super Admin com MFA: cria tenant', $q$insert into public.tenants (nome, slug) values ('Cliente D', 'teste-cliente-d')$q$, 'ok'),
      (44, 'sa2', 'Super Admin com MFA: suspende cliente', $q$with u as (update public.tenants set status = 'suspenso' where id = 'bbbbbbbb-0000-0000-0000-000000000000' returning 1) select count(*)::text from u$q$, '1'),
      (45, 'sa2', 'Super Admin com MFA: altera site do cliente', $q$with u as (update public.sites set status = 'publicado' where id = 'aaaaaaaa-5100-0000-0000-000000000000' returning 1) select count(*)::text from u$q$, '1'),
      (46, 'sa2', 'Super Admin: tenant_id do site continua imutável', $q$update public.sites set tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = 'aaaaaaaa-5100-0000-0000-000000000000'$q$, 'negado'),
      (47, 'sa2', 'Super Admin com MFA: bloqueia membro', $q$with u as (update public.tenant_members set status = 'bloqueado' where user_id = '00000000-0000-0000-0000-0000000000a2' returning 1) select count(*)::text from u$q$, '1'),
      (48, 'edu', 'Editor bloqueado perde acesso na hora', $q$select count(*)::text from public.products$q$, '0'),
      (49, 'bia', 'B suspenso: admin de B não vê nada', $q$select count(*)::text from public.products$q$, '0'),
      (50, 'ana', 'A continua funcionando após suspensão de B', $q$select (count(*) > 0)::text from public.products$q$, 'true'),
      (51, 'ana', 'A: define etiqueta de destaque no próprio produto', $q$with u as (update public.products set destaque = 'Mais pedido' where id = 'aaaaaaaa-9900-0000-0000-000000000001' returning 1) select count(*)::text from u$q$, '1'),
      (52, 'anon', 'anon: catálogo mostra a etiqueta de destaque', $q$select public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa') -> 'produtos' -> 0 ->> 'destaque'$q$, 'Mais pedido'),
      (53, 'ana', 'A: não cria informações no site de B', $q$insert into public.business_info (site_id, whatsapp) values ('bbbbbbbb-5100-0000-0000-000000000000', '19000000000')$q$, 'negado'),
      (54, 'ana', 'A: cria informações do próprio site', $q$insert into public.business_info (site_id, whatsapp) values ('aaaaaaaa-5100-0000-0000-000000000000', '19999999999')$q$, 'ok'),
      (55, 'anon', 'anon: catálogo mostra o WhatsApp publicado', $q$select public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa') -> 'informacoes' ->> 'whatsapp'$q$, '19999999999'),
      (56, 'ana', 'A: oculta a própria categoria', $q$with u as (update public.categories set publicado = false where id = 'aaaaaaaa-ca70-0000-0000-000000000000' returning 1) select count(*)::text from u$q$, '1'),
      (57, 'anon', 'anon: produto de categoria oculta some do catálogo', $q$select jsonb_array_length(public.get_public_catalog('aaaaaaaaaaaaaaaaaaaaaaaa') -> 'produtos')::text$q$, '0'),
      (58, 'ana', 'A: exclusão direta de arquivos pelo banco é bloqueada', $q$delete from storage.objects where bucket_id = 'product-images' and name like 'bbbbbbbb-%'$q$, 'negado')
    ) as casos(n, quem, descricao, sql, espera)
    order by n
  loop
    total := total + 1;
    v := null; estado := null;

    if t.quem <> 'postgres' then
      perform set_config('request.jwt.claims', claims ->> t.quem, true);
      execute format('set local role %I', case when t.quem = 'anon' then 'anon' else 'authenticated' end);
    end if;

    begin
      if t.sql ~* '^\s*(select|with)' then
        execute t.sql into v;
      else
        execute t.sql;
      end if;
      estado := 'ok';
    exception when others then
      estado := sqlstate;
    end;

    execute 'reset role';
    perform set_config('request.jwt.claims', '', true);

    passou := case t.espera
      when 'negado' then estado = '42501'
      when 'fk'     then estado = '23503'
      when 'ok'     then estado = 'ok'
      else estado = 'ok' and v is not distinct from t.espera
    end;

    -- relatório compacto: só as falhas (a mensagem de erro do Supabase é truncada)
    if not passou then
      falhas := falhas + 1;
      saida := saida || format(E'REPROVADO %s - %s [esperado: %s | obtido: %s, valor: %s]\n', t.n, t.descricao, t.espera, estado, coalesce(v, 'nulo'));
    end if;
  end loop;

  saida := saida || format(E'# total: %s | aprovados: %s | reprovados: %s\n', total, total - falhas, falhas);
  -- Desfaz TUDO e devolve o relatório.
  raise exception E'RESULTADO_INICIO\n%RESULTADO_FIM', saida;
end
$do$;
