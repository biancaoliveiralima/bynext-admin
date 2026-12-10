-- Fase 5: limite de tentativas de login (contra adivinhação de senha).
--
-- Por que no banco e não só no limite do Supabase Auth: o login é feito pelo servidor
-- (Cloudflare Worker), então o Supabase vê o IP do Worker, não o do visitante. O limite
-- por e-mail e por IP real do visitante precisa ficar na aplicação.
--
-- Só o servidor (service_role) chama estas funções. anon/authenticated não podem:
-- assim ninguém consegue zerar o próprio contador pelo navegador.
-- Aditiva: cria uma tabela e três funções; não altera nem apaga dados existentes.

create table if not exists private.login_tentativas (
  id bigint generated always as identity primary key,
  chave text not null,              -- 'e:' + md5(e-mail) ou 'i:' + md5(ip): não guarda e-mail/IP em texto
  criado_em timestamptz not null default now()
);
create index if not exists login_tentativas_chave_idx on private.login_tentativas (chave, criado_em);
alter table private.login_tentativas enable row level security;  -- sem políticas: ninguém acessa direto
revoke all on private.login_tentativas from public, anon, authenticated;

-- true = bloqueado agora (5 falhas do e-mail ou 20 do IP nos últimos 15 minutos)
create or replace function public.login_bloqueado(p_email text, p_ip text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from private.login_tentativas
      where chave = 'e:' || md5(lower(trim(p_email))) and criado_em > now() - interval '15 minutes') >= 5
    or
    (select count(*) from private.login_tentativas
      where chave = 'i:' || md5(coalesce(p_ip, '')) and criado_em > now() - interval '15 minutes') >= 20;
$$;

create or replace function public.registrar_falha_login(p_email text, p_ip text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.login_tentativas (chave) values
    ('e:' || md5(lower(trim(p_email)))),
    ('i:' || md5(coalesce(p_ip, '')));
  -- faxina: registros com mais de 1 dia não servem para nada
  delete from private.login_tentativas where criado_em < now() - interval '1 day';
end;
$$;

-- Após login certo, zera só o contador do e-mail (o do IP continua valendo).
create or replace function public.limpar_falhas_login(p_email text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.login_tentativas where chave = 'e:' || md5(lower(trim(p_email)));
$$;

revoke all on function public.login_bloqueado(text, text) from public, anon, authenticated;
revoke all on function public.registrar_falha_login(text, text) from public, anon, authenticated;
revoke all on function public.limpar_falhas_login(text) from public, anon, authenticated;
grant execute on function public.login_bloqueado(text, text) to service_role;
grant execute on function public.registrar_falha_login(text, text) to service_role;
grant execute on function public.limpar_falhas_login(text) to service_role;
