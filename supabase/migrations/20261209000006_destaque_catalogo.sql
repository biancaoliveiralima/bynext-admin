-- Fase 4: etiqueta de destaque do produto (ex.: "Mais pedido") e catálogo público com ela.
-- Não destrutiva: só acrescenta coluna (com padrão) e substitui a função pública.

alter table public.products
  add column destaque text not null default '' check (char_length(destaque) <= 30);

grant insert (destaque) on public.products to authenticated;
grant update (destaque) on public.products to authenticated;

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
               'destaque', p.destaque,
               'imagens', coalesce((
                  select jsonb_agg(jsonb_build_object('path', i.storage_path, 'alt', i.alt) order by i.ordem)
                    from public.product_images i where i.product_id = p.id), '[]'::jsonb)
             ) order by p.ordem, p.nome)
        from public.products p
       where p.site_id = s.id and p.publicado
         -- produto de categoria oculta não aparece
         and (p.category_id is null or exists (
               select 1 from public.categories c2 where c2.id = p.category_id and c2.publicado))), '[]'::jsonb),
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
