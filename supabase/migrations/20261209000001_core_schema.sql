-- Bynext Admin — esquema principal multi-tenant
-- Princípios: tenant_id imutável e derivado no banco; nunca aceito do navegador.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (char_length(nome) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?$'),
  segmento    text check (char_length(segmento) <= 60),
  status      text not null default 'ativo' check (status in ('ativo', 'suspenso')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Super Admins da Bynext. Só alterável por migration/SQL administrativo.
create table public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.tenant_members (
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('admin', 'editor')),
  status      text not null default 'ativo' check (status in ('ativo', 'bloqueado')),
  created_at  timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index tenant_members_user_idx on public.tenant_members (user_id);

create table public.sites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete restrict,
  site_key    text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  dominio     text not null unique check (dominio ~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$'),
  modulos     text[] not null default array['produtos', 'categorias', 'informacoes'],
  status      text not null default 'em_integracao' check (status in ('em_integracao', 'publicado')),
  created_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
create index sites_tenant_idx on public.sites (tenant_id);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  site_id     uuid not null,
  nome        text not null check (char_length(nome) between 1 and 60),
  ordem       int not null default 0,
  publicado   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (id, tenant_id),
  -- garante que o site pertence ao MESMO tenant
  foreign key (site_id, tenant_id) references public.sites (id, tenant_id) on delete cascade
);
create index categories_tenant_idx on public.categories (tenant_id, site_id);

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  site_id         uuid not null,
  category_id     uuid,
  nome            text not null check (char_length(nome) between 1 and 120),
  descricao       text not null default '' check (char_length(descricao) <= 600),
  preco_centavos  int not null check (preco_centavos between 0 and 100000000),
  disponivel      boolean not null default true,
  publicado       boolean not null default false,
  ordem           int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (id, tenant_id),
  foreign key (site_id, tenant_id) references public.sites (id, tenant_id) on delete cascade,
  foreign key (category_id, tenant_id) references public.categories (id, tenant_id) on delete set null (category_id)
);
create index products_tenant_idx on public.products (tenant_id, site_id);

create table public.product_images (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null,
  product_id    uuid not null,
  storage_path  text not null unique,
  alt           text not null default '' check (char_length(alt) <= 160),
  ordem         int not null default 0,
  created_at    timestamptz not null default now(),
  foreign key (product_id, tenant_id) references public.products (id, tenant_id) on delete cascade,
  -- a imagem precisa estar na pasta do próprio tenant
  check (storage_path like tenant_id::text || '/%')
);

create table public.business_info (
  site_id                  uuid primary key,
  tenant_id                uuid not null,
  whatsapp                 text check (char_length(whatsapp) <= 30),
  telefone                 text check (char_length(telefone) <= 30),
  instagram                text check (char_length(instagram) <= 60),
  endereco                 text check (char_length(endereco) <= 200),
  horarios                 text check (char_length(horarios) <= 500),
  fechado_temporariamente  boolean not null default false,
  updated_at               timestamptz not null default now(),
  updated_by               uuid,
  foreign key (site_id, tenant_id) references public.sites (id, tenant_id) on delete cascade
);

create table public.audit_log (
  id           bigint generated always as identity primary key,
  tenant_id    uuid references public.tenants (id) on delete set null,
  actor_id     uuid,
  acao         text not null,
  entidade     text not null,
  entidade_id  text,
  antes        jsonb,
  depois       jsonb,
  created_at   timestamptz not null default now()
);
create index audit_log_tenant_idx on public.audit_log (tenant_id, created_at desc);
