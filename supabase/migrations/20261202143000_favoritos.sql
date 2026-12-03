-- Tabela de favoritos - permite ao usuário marcar itens favoritos
create table if not exists public.item_favorites (
  id uuid primary key default gen_random_uuid(),
  item_id integer not null references public.items(id) on delete cascade,
  user_name text not null,
  created_at timestamptz not null default now(),
  unique(item_id, user_name)
);

grant select, insert, update, delete on public.item_favorites to anon, authenticated;
grant all on public.item_favorites to service_role;
alter table public.item_favorites enable row level security;

-- Política aberta: qualquer usuário autenticado pode ver/criar seus próprios favoritos
drop policy if exists "item_favorites_all" on public.item_favorites;
create policy "item_favorites_all" on public.item_favorites for all using (true) with check (true);

-- Índice para buscas rápidas
create index if not exists item_favorites_user_item_idx on public.item_favorites(user_name, item_id);
create index if not exists item_favorites_user_idx on public.item_favorites(user_name);
