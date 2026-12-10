-- Row Level Security e privilégios.
-- Regra geral: negar por padrão. anon não acessa nenhuma tabela.
-- Privilégios por coluna impedem que tenant_id, id, updated_by etc. sejam enviados pelo cliente.

-- ---------------------------------------------------------------------------
-- Privilégios (primeira barreira)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

grant select on public.tenants, public.platform_admins, public.tenant_members,
                public.sites, public.categories, public.products,
                public.product_images, public.business_info, public.audit_log
  to authenticated;

grant insert (nome, slug, segmento, status) on public.tenants to authenticated;
grant update (nome, slug, segmento, status) on public.tenants to authenticated;

grant insert (tenant_id, user_id, role, status) on public.tenant_members to authenticated;
grant update (role, status) on public.tenant_members to authenticated;
grant delete on public.tenant_members to authenticated;

grant insert (tenant_id, dominio, modulos, status) on public.sites to authenticated;
grant update (dominio, modulos, status) on public.sites to authenticated;

grant insert (site_id, nome, ordem, publicado) on public.categories to authenticated;
grant update (nome, ordem, publicado) on public.categories to authenticated;
grant delete on public.categories to authenticated;

grant insert (site_id, category_id, nome, descricao, preco_centavos, disponivel, publicado, ordem) on public.products to authenticated;
grant update (category_id, nome, descricao, preco_centavos, disponivel, publicado, ordem) on public.products to authenticated;
grant delete on public.products to authenticated;

grant insert (product_id, storage_path, alt, ordem) on public.product_images to authenticated;
grant update (alt, ordem) on public.product_images to authenticated;
grant delete on public.product_images to authenticated;

grant insert (site_id, whatsapp, telefone, instagram, endereco, horarios, fechado_temporariamente) on public.business_info to authenticated;
grant update (whatsapp, telefone, instagram, endereco, horarios, fechado_temporariamente) on public.business_info to authenticated;

-- ---------------------------------------------------------------------------
-- RLS (segunda barreira)
-- ---------------------------------------------------------------------------
alter table public.tenants         enable row level security;
alter table public.platform_admins enable row level security;
alter table public.tenant_members  enable row level security;
alter table public.sites           enable row level security;
alter table public.categories      enable row level security;
alter table public.products        enable row level security;
alter table public.product_images  enable row level security;
alter table public.business_info   enable row level security;
alter table public.audit_log       enable row level security;

-- tenants
create policy tenants_select on public.tenants for select to authenticated
  using (private.is_platform_admin() or private.is_member(id));
create policy tenants_insert on public.tenants for insert to authenticated
  with check (private.is_platform_admin());
create policy tenants_update on public.tenants for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());
-- sem DELETE: clientes são suspensos, não apagados.

-- platform_admins: cada um só vê a si mesmo; nenhuma escrita pela API.
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- tenant_members
create policy members_select on public.tenant_members for select to authenticated
  using (private.is_platform_admin() or user_id = (select auth.uid()) or private.is_tenant_admin(tenant_id));
create policy members_insert on public.tenant_members for insert to authenticated
  with check (private.is_platform_admin());
create policy members_update on public.tenant_members for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());
create policy members_delete on public.tenant_members for delete to authenticated
  using (private.is_platform_admin());

-- sites
create policy sites_select on public.sites for select to authenticated
  using (private.is_platform_admin() or private.is_member(tenant_id));
create policy sites_insert on public.sites for insert to authenticated
  with check (private.is_platform_admin());
create policy sites_update on public.sites for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());

-- conteúdo: categories, products, product_images
create policy categories_select on public.categories for select to authenticated
  using (private.is_platform_admin() or private.is_member(tenant_id));
create policy categories_insert on public.categories for insert to authenticated
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy categories_update on public.categories for update to authenticated
  using (private.is_platform_admin() or private.can_edit(tenant_id))
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy categories_delete on public.categories for delete to authenticated
  using (private.is_platform_admin() or private.is_tenant_admin(tenant_id));

create policy products_select on public.products for select to authenticated
  using (private.is_platform_admin() or private.is_member(tenant_id));
create policy products_insert on public.products for insert to authenticated
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy products_update on public.products for update to authenticated
  using (private.is_platform_admin() or private.can_edit(tenant_id))
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy products_delete on public.products for delete to authenticated
  using (private.is_platform_admin() or private.is_tenant_admin(tenant_id));

create policy images_select on public.product_images for select to authenticated
  using (private.is_platform_admin() or private.is_member(tenant_id));
create policy images_insert on public.product_images for insert to authenticated
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy images_update on public.product_images for update to authenticated
  using (private.is_platform_admin() or private.can_edit(tenant_id))
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy images_delete on public.product_images for delete to authenticated
  using (private.is_platform_admin() or private.can_edit(tenant_id));

-- business_info
create policy business_select on public.business_info for select to authenticated
  using (private.is_platform_admin() or private.is_member(tenant_id));
create policy business_insert on public.business_info for insert to authenticated
  with check (private.is_platform_admin() or private.can_edit(tenant_id));
create policy business_update on public.business_info for update to authenticated
  using (private.is_platform_admin() or private.can_edit(tenant_id))
  with check (private.is_platform_admin() or private.can_edit(tenant_id));

-- audit_log: leitura para Super Admin e admin do próprio tenant; escrita só pelo trigger.
create policy audit_select on public.audit_log for select to authenticated
  using (private.is_platform_admin() or (tenant_id is not null and private.is_tenant_admin(tenant_id)));
