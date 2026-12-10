-- Funções auxiliares de autorização e triggers de integridade/auditoria.
-- Todas SECURITY DEFINER com search_path vazio, no esquema private (não exposto pela API).

-- ---------------------------------------------------------------------------
-- Autorização
-- ---------------------------------------------------------------------------

-- Super Admin = está em platform_admins E a sessão passou pelo MFA (aal2).
create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()));
$$;

-- Papel ativo do usuário no tenant (null se não for membro, estiver bloqueado ou o tenant estiver suspenso).
create or replace function private.member_role(tid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role
    from public.tenant_members m
    join public.tenants t on t.id = m.tenant_id
   where m.tenant_id = tid
     and m.user_id = (select auth.uid())
     and m.status = 'ativo'
     and t.status = 'ativo';
$$;

create or replace function private.is_member(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.member_role(tid) is not null;
$$;

create or replace function private.can_edit(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_role(tid) in ('admin', 'editor'), false);
$$;

create or replace function private.is_tenant_admin(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_role(tid) = 'admin', false);
$$;

-- Converte texto em uuid sem erro (usado nas políticas de Storage).
create or replace function private.try_uuid(v text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return v::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Integridade: tenant_id derivado do registro pai e imutável
-- ---------------------------------------------------------------------------

create or replace function private.set_tenant_from_site()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select s.tenant_id into new.tenant_id from public.sites s where s.id = new.site_id;
    if new.tenant_id is null then
      raise exception 'site inválido' using errcode = '23503';
    end if;
  elsif new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id é imutável' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.set_tenant_from_product()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select p.tenant_id into new.tenant_id from public.products p where p.id = new.product_id;
    if new.tenant_id is null then
      raise exception 'produto inválido' using errcode = '23503';
    end if;
  elsif new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id é imutável' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.immutable_ids()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id then
    raise exception 'id é imutável' using errcode = '42501';
  end if;
  if tg_table_name = 'sites' and new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id é imutável' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_table_name <> 'tenants' then
    new.updated_by := (select auth.uid());
  end if;
  return new;
end;
$$;

create trigger tenants_immutable before update on public.tenants for each row execute function private.immutable_ids();
create trigger sites_immutable   before update on public.sites   for each row execute function private.immutable_ids();
create trigger tenants_touch     before update on public.tenants for each row execute function private.touch();

create trigger categories_tenant before insert or update on public.categories     for each row execute function private.set_tenant_from_site();
create trigger products_tenant   before insert or update on public.products       for each row execute function private.set_tenant_from_site();
create trigger business_tenant   before insert or update on public.business_info  for each row execute function private.set_tenant_from_site();
create trigger images_tenant     before insert or update on public.product_images for each row execute function private.set_tenant_from_product();

create trigger categories_touch before insert or update on public.categories    for each row execute function private.touch();
create trigger products_touch   before insert or update on public.products      for each row execute function private.touch();
create trigger business_touch   before insert or update on public.business_info for each row execute function private.touch();

-- ---------------------------------------------------------------------------
-- Auditoria (somente inserção, feita pelo próprio banco)
-- ---------------------------------------------------------------------------

create or replace function private.audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  tid uuid;
begin
  tid := case when tg_table_name = 'tenants' then (rec ->> 'id')::uuid else (rec ->> 'tenant_id')::uuid end;
  -- registro de exclusão de tenant não pode apontar para a linha removida
  if tg_table_name = 'tenants' and tg_op = 'DELETE' then tid := null; end if;
  insert into public.audit_log (tenant_id, actor_id, acao, entidade, entidade_id, antes, depois)
  values (
    tid,
    (select auth.uid()),
    tg_op,
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'site_id', rec ->> 'user_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger audit_tenants        after insert or update or delete on public.tenants        for each row execute function private.audit();
create trigger audit_tenant_members after insert or update or delete on public.tenant_members for each row execute function private.audit();
create trigger audit_sites          after insert or update or delete on public.sites          for each row execute function private.audit();
create trigger audit_categories     after insert or update or delete on public.categories     for each row execute function private.audit();
create trigger audit_products       after insert or update or delete on public.products       for each row execute function private.audit();
create trigger audit_product_images after insert or update or delete on public.product_images for each row execute function private.audit();
create trigger audit_business_info  after insert or update or delete on public.business_info  for each row execute function private.audit();

-- ---------------------------------------------------------------------------
-- Permissões de execução das funções
-- ---------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.is_platform_admin(), private.member_role(uuid), private.is_member(uuid),
  private.can_edit(uuid), private.is_tenant_admin(uuid), private.try_uuid(text)
to authenticated;
