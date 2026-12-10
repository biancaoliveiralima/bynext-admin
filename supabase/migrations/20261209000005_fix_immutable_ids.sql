-- Correção: a condição "tg_table_name = 'sites' and new.tenant_id ..." era avaliada também na tabela
-- tenants (que não tem tenant_id), gerando erro 42703 em QUALQUER update de tenants
-- (ex.: suspender cliente). Encontrado no teste manual pelo navegador em 09/12/2026.
create or replace function private.immutable_ids()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id then
    raise exception 'id é imutável' using errcode = '42501';
  end if;
  if tg_table_name = 'sites' then
    if new.tenant_id is distinct from old.tenant_id then
      raise exception 'tenant_id é imutável' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.immutable_ids() from public, anon, authenticated;
