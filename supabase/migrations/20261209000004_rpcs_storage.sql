-- RPCs expostas e Storage.

-- ---------------------------------------------------------------------------
-- Lista membros de um tenant com e-mail e situação do convite.
-- Precisa ler auth.users, por isso é SECURITY DEFINER — e verifica a autorização por conta própria.
-- ---------------------------------------------------------------------------
create or replace function public.list_tenant_members(p_tenant_id uuid)
returns table (user_id uuid, email text, role text, status text, convite_pendente boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_platform_admin() or private.is_tenant_admin(p_tenant_id)) then
    raise exception 'acesso negado' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, m.status, (u.last_sign_in_at is null), m.created_at
      from public.tenant_members m
      join auth.users u on u.id = m.user_id
     where m.tenant_id = p_tenant_id
     order by m.created_at;
end;
$$;
revoke all on function public.list_tenant_members(uuid) from public, anon;
grant execute on function public.list_tenant_members(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Catálogo público de um site: SOMENTE itens publicados e campos necessários.
-- Única porta de leitura pública. Chamada pela API pública do Bynext Admin.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_catalog(p_site_key text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
begin
  if p_site_key is null or p_site_key !~ '^[a-f0-9]{24}$' then
    return null;
  end if;

  select id, dominio into s from public.sites where site_key = p_site_key;
  if s.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'dominio', s.dominio,
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) order by c.ordem, c.nome)
        from public.categories c where c.site_id = s.id and c.publicado), '[]'::jsonb),
    'produtos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'categoria_id', p.category_id,
               'nome', p.nome,
               'descricao', p.descricao,
               'preco_centavos', p.preco_centavos,
               'disponivel', p.disponivel,
               'imagens', coalesce((
                  select jsonb_agg(jsonb_build_object('path', i.storage_path, 'alt', i.alt) order by i.ordem)
                    from public.product_images i where i.product_id = p.id), '[]'::jsonb)
             ) order by p.ordem, p.nome)
        from public.products p where p.site_id = s.id and p.publicado), '[]'::jsonb),
    'informacoes', (
      select jsonb_build_object(
               'whatsapp', b.whatsapp, 'telefone', b.telefone, 'instagram', b.instagram,
               'endereco', b.endereco, 'horarios', b.horarios,
               'fechado_temporariamente', b.fechado_temporariamente)
        from public.business_info b where b.site_id = s.id)
  );
end;
$$;
revoke all on function public.get_public_catalog(text) from public;
grant execute on function public.get_public_catalog(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: imagens de produtos
-- Caminho obrigatório: {tenant_id}/{arquivo}. Sem SVG. Até 5 MB.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy product_images_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'product-images'
         and (private.is_platform_admin() or private.is_member(private.try_uuid((storage.foldername(name))[1]))));

create policy product_images_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images'
              and (private.is_platform_admin() or private.can_edit(private.try_uuid((storage.foldername(name))[1]))));

create policy product_images_storage_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images'
         and (private.is_platform_admin() or private.can_edit(private.try_uuid((storage.foldername(name))[1]))))
  with check (bucket_id = 'product-images'
              and (private.is_platform_admin() or private.can_edit(private.try_uuid((storage.foldername(name))[1]))));

create policy product_images_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images'
         and (private.is_platform_admin() or private.can_edit(private.try_uuid((storage.foldername(name))[1]))));
