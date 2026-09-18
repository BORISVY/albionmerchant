create type public.transport_risk as enum ('baixo','medio','alto');
create type public.order_type as enum ('buy','sell');
create type public.order_status as enum ('open','partial','filled','cancelled');
create type public.price_source as enum ('manual','api');

create table public.cities (
  id serial primary key,
  code text not null unique,
  name_pt text not null,
  is_dangerous boolean not null default false,
  is_black_market boolean not null default false,
  refining_bonus text,
  crafting_bonus text[],
  market_tax_rate numeric not null default 0.04,
  transport_risk public.transport_risk not null default 'baixo',
  sort_order int not null default 0
);
grant select, insert, update, delete on public.cities to anon, authenticated;
grant all on public.cities to service_role;
grant usage, select on sequence public.cities_id_seq to anon, authenticated;
alter table public.cities enable row level security;
create policy "cities_all" on public.cities for all using (true) with check (true);

create table public.items (
  id serial primary key,
  unique_name text not null unique,
  name_pt text not null,
  category text not null default 'unclassified',
  tier int not null default 1 check (tier between 1 and 8),
  enchant int not null default 0 check (enchant between 0 and 3),
  icon_url text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.items to anon, authenticated;
grant all on public.items to service_role;
grant usage, select on sequence public.items_id_seq to anon, authenticated;
alter table public.items enable row level security;
create policy "items_all" on public.items for all using (true) with check (true);
create index items_category_idx on public.items(category, tier, enchant);

create table public.prices (
  id serial primary key,
  item_id int not null references public.items(id) on delete cascade,
  city_id int not null references public.cities(id) on delete cascade,
  quality int not null default 1 check (quality between 1 and 5),
  sell_price numeric check (sell_price is null or sell_price >= 0),
  buy_price numeric check (buy_price is null or buy_price >= 0),
  avg_price numeric,
  volume int,
  source public.price_source not null default 'manual',
  updated_at timestamptz not null default now(),
  unique (item_id, city_id, quality)
);
grant select, insert, update, delete on public.prices to anon, authenticated;
grant all on public.prices to service_role;
grant usage, select on sequence public.prices_id_seq to anon, authenticated;
alter table public.prices enable row level security;
create policy "prices_all" on public.prices for all using (true) with check (true);

create table public.price_history (
  id bigserial primary key,
  item_id int not null references public.items(id) on delete cascade,
  city_id int not null references public.cities(id) on delete cascade,
  quality int not null default 1,
  ts timestamptz not null default now(),
  sell_price numeric,
  buy_price numeric,
  volume int
);
grant select, insert, update, delete on public.price_history to anon, authenticated;
grant all on public.price_history to service_role;
grant usage, select on sequence public.price_history_id_seq to anon, authenticated;
alter table public.price_history enable row level security;
create policy "price_history_all" on public.price_history for all using (true) with check (true);
create index price_history_lookup_idx on public.price_history(item_id, city_id, quality, ts);

create or replace function public.log_price_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at = now();
  insert into public.price_history(item_id, city_id, quality, ts, sell_price, buy_price, volume)
  values (new.item_id, new.city_id, new.quality, new.updated_at, new.sell_price, new.buy_price, new.volume);
  return new;
end $$;
create trigger prices_log_history before insert or update on public.prices
for each row execute function public.log_price_history();

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  type public.order_type not null,
  item_id int not null references public.items(id) on delete cascade,
  city_id int not null references public.cities(id) on delete cascade,
  quality int not null default 1 check (quality between 1 and 5),
  qty int not null check (qty > 0),
  unit_price numeric not null check (unit_price >= 0),
  total numeric generated always as (qty * unit_price) stored,
  setup_fee numeric not null default 0,
  market_tax_percent numeric not null default 4,
  transport_cost numeric not null default 0,
  cost_basis numeric,
  status public.order_status not null default 'open',
  risk_level public.transport_risk not null default 'baixo',
  realized_profit numeric,
  notes text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
grant select, insert, update, delete on public.orders to anon, authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "orders_all" on public.orders for all using (true) with check (true);

create table public.settings (
  id int primary key default 1 check (id = 1),
  premium boolean not null default true,
  daily_focus int not null default 10000,
  capital_disponivel numeric not null default 0,
  tolerancia_risco numeric not null default 15,
  server text not null default 'west',
  api_sync_enabled boolean not null default false
);
grant select, insert, update, delete on public.settings to anon, authenticated;
grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "settings_all" on public.settings for all using (true) with check (true);
insert into public.settings (id) values (1);

insert into public.cities (code, name_pt, is_dangerous, is_black_market, refining_bonus, crafting_bonus, market_tax_rate, transport_risk, sort_order) values
('Fort Sterling','Fort Sterling',false,false,'WOOD',array['robe de pano','elmo de placa','martelo','lança','cajado sagrado'],0.04,'baixo',1),
('Lymhurst','Lymhurst',false,false,'FIBER',array['arcos','espadas','cajado arcano','elmo de couro','sapatos de couro'],0.04,'baixo',2),
('Bridgewatch','Bridgewatch',false,false,'ROCK',array['peitoral de placa','besta','adaga','cajado amaldiçoado','sapatos de pano'],0.04,'baixo',3),
('Martlock','Martlock',false,false,'HIDE',array['machado','quarterstaff','cajado de gelo','botas de placa','off-hands'],0.04,'medio',4),
('Thetford','Thetford',false,false,'ORE',array['maça','cajado de fogo','cajado da natureza','jaqueta de couro','capuz de pano'],0.04,'medio',5),
('Caerleon','Caerleon',true,false,null,array['comida cozida','gear de coleta','ferramentas de coleta','war gloves','cajados metamorfos'],0.04,'alto',6),
('Brecilien','Brecilien',false,false,null,array['capas','bolsas','poções'],0.04,'medio',7),
('Black Market','Black Market',true,true,null,null,0.04,'alto',8);

insert into public.items (unique_name, name_pt, category, tier, enchant)
select
  case when e = 0 then format('T%s_%s', t, r.code) else format('T%s_%s_LEVEL%s@%s', t, r.code, e, e) end,
  format('%s T%s%s', r.name_pt, t, case when e = 0 then '' else '.' || e end),
  r.category, t, e
from (values
  ('ORE','Minério','resource'),('WOOD','Madeira','resource'),('FIBER','Fibra','resource'),('HIDE','Couro cru','resource'),('ROCK','Pedra','resource'),
  ('METALBAR','Barra de metal','refined'),('PLANKS','Tábuas','refined'),('CLOTH','Tecido','refined'),('LEATHER','Couro curtido','refined'),('STONEBLOCK','Bloco de pedra','refined')
) r(code, name_pt, category)
cross join generate_series(4, 8) t
cross join generate_series(0, 3) e
where not (r.code in ('ROCK','STONEBLOCK') and e > 0);

insert into public.items (unique_name, name_pt, category, tier, enchant)
select format('T%s_BAG%s', t, case when e = 0 then '' else '@' || e end),
  format('Bolsa T%s%s', t, case when e = 0 then '' else '.' || e end), 'bag', t, e
from generate_series(4, 8) t cross join generate_series(0, 3) e;

-- Preços de exemplo (demonstração; substitua por cadastro manual ou API)
insert into public.prices (item_id, city_id, quality, sell_price, buy_price, volume, source)
select i.id, c.id, 1, v.sell, v.buy, v.vol, 'manual'
from (values
  ('T4_ORE','Thetford',180,165,4200),('T4_ORE','Fort Sterling',210,190,1800),('T4_ORE','Caerleon',240,200,900),
  ('T4_METALBAR','Thetford',520,480,2100),('T4_METALBAR','Lymhurst',610,540,700),('T4_METALBAR','Caerleon',690,600,500),
  ('T4_WOOD','Fort Sterling',150,135,5000),('T4_PLANKS','Fort Sterling',440,400,2600),('T4_PLANKS','Martlock',530,470,600),
  ('T4_BAG','Martlock',9800,8500,120),('T4_BAG','Caerleon',12500,10500,80),('T4_BAG','Black Market',null,13800,0),
  ('T5_BAG','Lymhurst',28000,24000,40),('T5_BAG','Black Market',null,36500,0)
) v(item, city, sell, buy, vol)
join public.items i on i.unique_name = v.item
join public.cities c on c.code = v.city;

insert into public.orders (type, item_id, city_id, quality, qty, unit_price, setup_fee, market_tax_percent, transport_cost, cost_basis, status, risk_level, realized_profit, notes, closed_at)
select 'buy', i.id, c.id, 1, 200, 165, 495, 4, 0, null, 'filled', 'medio', null, 'Compra de minério para refinar em Thetford', now() - interval '1 day'
from public.items i, public.cities c where i.unique_name = 'T4_ORE' and c.code = 'Thetford';
insert into public.orders (type, item_id, city_id, quality, qty, unit_price, setup_fee, market_tax_percent, transport_cost, cost_basis, status, risk_level, notes)
select 'sell', i.id, c.id, 1, 5, 12500, 937.5, 4, 0, 9800, 'open', 'alto', 'Revenda de bolsas em Caerleon'
from public.items i, public.cities c where i.unique_name = 'T4_BAG' and c.code = 'Caerleon';