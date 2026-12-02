-- Black Market sem bloqueios, autoria das alterações e builds salvas.

-- 1. Black Market: aceita qualquer categoria e apenas cotação de compra.
--    A API pública informa somente o preço de compra no Black Market, então
--    descartamos qualquer preço de venda em vez de rejeitar o registro inteiro.
create or replace function public.validate_market_entry()
returns trigger language plpgsql set search_path = public as $$
declare bm boolean;
begin
  select is_black_market into bm from public.cities where id = new.city_id;

  if bm then
    if tg_table_name = 'orders' then
      if new.type <> 'sell' then
        raise exception 'No Black Market apenas vendas são permitidas.';
      end if;
      new.setup_fee = 0;
    else
      new.sell_price = null;
    end if;
  end if;

  return new;
end $$;
revoke execute on function public.validate_market_entry() from public, anon, authenticated;

-- 2. Autoria: quem registrou/alterou cada dado.
alter table public.prices add column if not exists updated_by text;
alter table public.orders add column if not exists created_by text;
alter table public.orders add column if not exists updated_by text;
alter table public.items add column if not exists updated_by text;
alter table public.cities add column if not exists updated_by text;
alter table public.settings add column if not exists updated_by text;
alter table public.price_history add column if not exists changed_by text;

create index if not exists prices_updated_by_idx on public.prices(updated_by);
create index if not exists orders_created_by_idx on public.orders(created_by);

-- 3. Histórico também guarda quem registrou a cotação.
create or replace function public.log_price_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE'
     and new.sell_price is not distinct from old.sell_price
     and new.buy_price is not distinct from old.buy_price
     and new.volume is not distinct from old.volume
     and new.avg_price is not distinct from old.avg_price
  then
    new.updated_at = old.updated_at;
    return new;
  end if;

  new.updated_at = now();
  insert into public.price_history(item_id, city_id, quality, ts, sell_price, buy_price, volume, changed_by)
  values (new.item_id, new.city_id, new.quality, new.updated_at, new.sell_price, new.buy_price, new.volume, new.updated_by);
  return new;
end $$;
revoke execute on function public.log_price_history() from public, anon, authenticated;

-- 4. Builds: conjunto de itens escolhidos por slot, salvo para o grupo.
create table if not exists public.builds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text,
  owner_name text,
  created_by text,
  updated_by text,
  slots jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.builds to anon, authenticated;
grant all on public.builds to service_role;
alter table public.builds enable row level security;
drop policy if exists "builds_all" on public.builds;
create policy "builds_all" on public.builds for all using (true) with check (true);
create index if not exists builds_updated_idx on public.builds(updated_at desc);

create or replace function public.touch_build()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;
revoke execute on function public.touch_build() from public, anon, authenticated;
drop trigger if exists builds_touch on public.builds;
create trigger builds_touch before update on public.builds
for each row execute function public.touch_build();
