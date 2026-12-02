-- Catálogo completo, encantamento .4 e metadados da API de preços.

-- O jogo agora tem encantamento .4 (Pristine).
alter table public.items drop constraint if exists items_enchant_check;
alter table public.items
  add constraint items_enchant_check check (enchant between 0 and 4);

-- Características usadas pelo catálogo e pelos filtros/ordenação.
alter table public.items add column if not exists item_power int;
alter table public.items add column if not exists weight numeric(12, 3);
alter table public.items add column if not exists max_quality int;
alter table public.items add column if not exists shop_category text;
alter table public.items add column if not exists shop_subcategory text;
alter table public.items add column if not exists slot_type text;
alter table public.items add column if not exists crafting_category text;

alter table public.items drop constraint if exists items_item_power_check;
alter table public.items
  add constraint items_item_power_check check (item_power is null or item_power >= 0);
alter table public.items drop constraint if exists items_max_quality_check;
alter table public.items
  add constraint items_max_quality_check check (max_quality is null or max_quality between 1 and 5);
alter table public.items drop constraint if exists items_weight_check;
alter table public.items
  add constraint items_weight_check check (weight is null or weight >= 0);

create index if not exists items_shop_idx on public.items(shop_category, shop_subcategory);
create index if not exists items_tier_enchant_idx on public.items(tier, enchant);

-- Timestamp da cotação informado pela API (diferente do momento da sincronização).
alter table public.prices add column if not exists source_updated_at timestamptz;
create index if not exists prices_source_idx on public.prices(source, updated_at desc);
create index if not exists prices_updated_idx on public.prices(updated_at desc, id);

-- A API fica habilitada por padrão; o usuário pode desligar em Configurações.
alter table public.settings alter column api_sync_enabled set default true;
update public.settings set api_sync_enabled = true where id = 1;

-- Não criar histórico duplicado quando a sincronização retorna o mesmo preço.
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
  insert into public.price_history(item_id, city_id, quality, ts, sell_price, buy_price, volume)
  values (new.item_id, new.city_id, new.quality, new.updated_at, new.sell_price, new.buy_price, new.volume);
  return new;
end $$;
