begin;
create temp table r(caso text, ok boolean) on commit drop;
grant all on r to anon, authenticated, service_role;
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001','master.teste@teste.invalid'),
  ('aaaaaaaa-0000-4000-8000-000000000002','cliente.teste@teste.invalid');
insert into public.platform_admins (user_id) values ('aaaaaaaa-0000-4000-8000-000000000001');

create temp table cod(v text) on commit drop;
grant all on cod to service_role, authenticated, anon;

-- 1) anon/logado não conseguem gerar código (só o servidor)
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000a"}',true);
do $$ begin perform public.criar_codigo_master('aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-00000000000a'); insert into r values ('logado gera código sozinho -> negado', false);
exception when insufficient_privilege then insert into r values ('logado gera código sozinho -> negado', true); end $$;
-- 2) senha certa mas sem código: NÃO é master
insert into r select 'só com senha (sem código) -> não é Master', not public.master_verificado();
reset role;

-- 3) servidor gera código para cliente comum -> nada
set local role service_role;
insert into r select 'código para quem não é Master -> não gera', public.criar_codigo_master('aaaaaaaa-0000-4000-8000-000000000002','bbbbbbbb-0000-4000-8000-00000000000c') is null;
insert into cod select public.criar_codigo_master('aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-00000000000a');
insert into r select 'código tem 6 números', (select v ~ '^\d{6}$' from cod);
reset role;
insert into r select 'código não fica guardado em texto', not exists(select 1 from private.master_codigos where codigo_hash = (select v from cod));

-- 4) OUTRA sessão (senha roubada em outro navegador) não usa o código
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000b"}',true);
insert into r select 'código em outra sessão -> não vale', public.verificar_codigo_master((select v from cod)) <> 'ok';
insert into r select 'outra sessão continua sem Master', not public.master_verificado();
-- 5) sessão certa: código errado, depois certo
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000a"}',true);
insert into r select 'código errado -> invalido', public.verificar_codigo_master(case when (select v from cod)='000000' then '111111' else '000000' end) = 'invalido';
insert into r select 'ainda não é Master', not public.master_verificado();
insert into r select 'código certo -> ok', public.verificar_codigo_master((select v from cod)) = 'ok';
insert into r select 'agora é Master', public.master_verificado();
insert into r select 'Master vê a lista de clientes (RLS)', (select count(*) from public.tenants) >= 0 and private.is_platform_admin();
insert into r select 'código não pode ser reusado', public.verificar_codigo_master((select v from cod)) = 'expirado';
-- 6) a outra sessão continua sem Master mesmo depois
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000b"}',true);
insert into r select 'outra sessão segue sem Master', not public.master_verificado();
-- 7) cliente comum não vira Master mesmo com sessão
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000a"}',true);
insert into r select 'cliente com id de sessão do Master -> não é Master', not public.master_verificado();
reset role;

-- 8) 5 erros bloqueiam o código
set local role service_role;
delete from cod; insert into cod select public.criar_codigo_master('aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-00000000000d');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","session_id":"bbbbbbbb-0000-4000-8000-00000000000d"}',true);
select public.verificar_codigo_master('x') from generate_series(1,5);
insert into r select 'após 5 erros, nem o código certo entra', public.verificar_codigo_master((select v from cod)) = 'bloqueado';
insert into r select 'e não virou Master', not public.master_verificado();
reset role;
-- 9) código vencido
update private.master_codigos set expira_em = now() - interval '1 minute', tentativas = 0 where session_id = 'bbbbbbbb-0000-4000-8000-00000000000d';
set local role authenticated;
insert into r select 'código vencido não entra', public.verificar_codigo_master((select v from cod)) = 'expirado';
reset role;
set local role anon;
do $$ begin perform public.verificar_codigo_master('123456'); insert into r values ('anônimo chama verificar -> negado', false);
exception when insufficient_privilege then insert into r values ('anônimo chama verificar -> negado', true); end $$;
reset role;
select caso, case when ok then 'PASSOU' else 'FALHOU' end as resultado from r;
rollback;
