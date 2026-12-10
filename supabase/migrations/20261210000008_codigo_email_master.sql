-- Segunda etapa do acesso Master por CÓDIGO NO E-MAIL (no lugar do aplicativo autenticador).
-- Decisão da dona em 10/12/2026: aplicativo autenticador é complicado demais.
-- Clientes (padaria, confeitaria...) continuam só com e-mail e senha; isto vale só para o Master.
--
-- Como funciona:
--  1. Após a senha certa, o SERVIDOR (service_role) chama criar_codigo_master(): gera 6 dígitos,
--     guarda só o hash (sha256) e devolve o código para o servidor mandar por e-mail.
--     O navegador nunca recebe o código.
--  2. A pessoa digita o código. verificar_codigo_master() é chamada com a sessão dela: o id da
--     sessão vem do JWT (não dá para forjar). Código vale 10 min e aceita 5 tentativas.
--  3. Código certo marca ESTA sessão como verificada por 12 h. Outra sessão (outro navegador,
--     alguém com a senha roubada) não aproveita a verificação.
--  4. private.is_platform_admin() passa a aceitar: sessão verificada por e-mail OU aal2 (MFA antigo).
-- Aditiva: não apaga dados.

create table if not exists private.master_codigos (
  session_id  uuid primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  codigo_hash text not null,
  expira_em   timestamptz not null,
  tentativas  int not null default 0
);

create table if not exists private.master_sessoes (
  session_id   uuid primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  verificada_em timestamptz not null default now(),
  expira_em    timestamptz not null
);

alter table private.master_codigos enable row level security;
alter table private.master_sessoes enable row level security;
revoke all on private.master_codigos, private.master_sessoes from public, anon, authenticated;

-- Só o servidor chama. Devolve o código em texto UMA vez (para enviar por e-mail).
create or replace function public.criar_codigo_master(p_user uuid, p_session uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text;
begin
  if not exists (select 1 from public.platform_admins where user_id = p_user) then
    return null;  -- não é Master: não gera nada
  end if;
  v_codigo := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into private.master_codigos (session_id, user_id, codigo_hash, expira_em, tentativas)
  values (p_session, p_user, encode(extensions.digest(v_codigo, 'sha256'), 'hex'), now() + interval '10 minutes', 0)
  on conflict (session_id) do update
    set user_id = excluded.user_id, codigo_hash = excluded.codigo_hash,
        expira_em = excluded.expira_em, tentativas = 0;
  -- faxina
  delete from private.master_codigos where expira_em < now() - interval '1 day';
  delete from private.master_sessoes where expira_em < now();
  return v_codigo;
end;
$$;

-- Chamada pela própria pessoa logada. Sessão e usuário vêm do JWT.
create or replace function public.verificar_codigo_master(p_codigo text)
returns text   -- 'ok' | 'invalido' | 'expirado' | 'bloqueado'
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_user uuid := auth.uid();
  c private.master_codigos%rowtype;
begin
  if v_session is null or v_user is null then return 'invalido'; end if;
  select * into c from private.master_codigos where session_id = v_session and user_id = v_user for update;
  if not found then return 'expirado'; end if;
  if c.expira_em < now() then return 'expirado'; end if;
  if c.tentativas >= 5 then return 'bloqueado'; end if;
  if c.codigo_hash <> encode(extensions.digest(coalesce(p_codigo, ''), 'sha256'), 'hex') then
    update private.master_codigos set tentativas = tentativas + 1 where session_id = v_session;
    return case when c.tentativas + 1 >= 5 then 'bloqueado' else 'invalido' end;
  end if;
  delete from private.master_codigos where session_id = v_session;
  insert into private.master_sessoes (session_id, user_id, expira_em)
  values (v_session, v_user, now() + interval '12 hours')
  on conflict (session_id) do update set verificada_em = now(), expira_em = excluded.expira_em, user_id = excluded.user_id;
  return 'ok';
end;
$$;

-- Super Admin = está em platform_admins E (sessão verificada por e-mail OU MFA aal2).
create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()))
     and (
       coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
       or exists (
         select 1 from private.master_sessoes s
          where s.session_id = nullif((select auth.jwt() ->> 'session_id'), '')::uuid
            and s.user_id = (select auth.uid())
            and s.expira_em > now()
       )
     );
$$;

-- Para o painel saber se a sessão atual já passou pela segunda etapa.
create or replace function public.master_verificado()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin();
$$;

revoke all on function public.criar_codigo_master(uuid, uuid) from public, anon, authenticated;
grant execute on function public.criar_codigo_master(uuid, uuid) to service_role;
revoke all on function public.verificar_codigo_master(text) from public, anon;
grant execute on function public.verificar_codigo_master(text) to authenticated;
revoke all on function public.master_verificado() from public, anon;
grant execute on function public.master_verificado() to authenticated;
