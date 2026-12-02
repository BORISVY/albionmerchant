create table public.qualities (id integer primary key check (id between 1 and 5), name_pt text not null);
grant select on public.qualities to anon, authenticated;
grant all on public.qualities to service_role;
alter table public.qualities enable row level security;
create policy qualities_read on public.qualities for select to anon, authenticated using (true);
insert into public.qualities(id,name_pt) values (1,'Normal'),(2,'Boa'),(3,'Excepcional'),(4,'Excelente'),(5,'Obra-prima');
alter table public.prices add constraint prices_positive check ((sell_price is null or sell_price > 0) and (buy_price is null or buy_price > 0) and (sell_price is not null or buy_price is not null));
alter table public.prices add constraint prices_volume_nonnegative check (volume is null or volume >= 0);
alter table public.orders add constraint orders_positive check (unit_price > 0 and setup_fee >= 0 and transport_cost >= 0 and (cost_basis is null or cost_basis >= 0) and market_tax_percent between 0 and 100);
alter table public.settings add constraint settings_bounds check (daily_focus between 0 and 10000 and capital_disponivel >= 0 and tolerancia_risco >= 0);
alter table public.cities add constraint cities_tax_bounds check (market_tax_rate between 0 and 0.5);
create index orders_city_idx on public.orders(city_id);
create index orders_item_idx on public.orders(item_id);
create index prices_city_idx on public.prices(city_id);
create index history_city_idx on public.price_history(city_id);
create or replace function public.validate_market_entry() returns trigger language plpgsql set search_path = public as $$
declare bm boolean; cat text;
begin
 select is_black_market into bm from public.cities where id=new.city_id;
 if bm then
  select category into cat from public.items where id=new.item_id;
  if cat not in ('weapon','armor','offhand','cape','bag','potion','food','tool','gathering_gear') then raise exception 'O Black Market não compra essa categoria.'; end if;
  if tg_table_name='orders' then
   if new.type <> 'sell' then raise exception 'No Black Market apenas vendas são permitidas.'; end if;
   new.setup_fee=0;
  else
   if new.sell_price is not null then raise exception 'O Black Market só possui preços de compra.'; end if;
  end if;
 end if;
 return new;
end $$;
revoke execute on function public.validate_market_entry() from public, anon, authenticated;
create trigger prices_validate_market before insert or update on public.prices for each row execute function public.validate_market_entry();
create trigger orders_validate_market before insert or update on public.orders for each row execute function public.validate_market_entry();
create or replace function public.calculate_order_result() returns trigger language plpgsql set search_path = public as $$
begin
 if new.status='filled' then
  new.closed_at=coalesce(new.closed_at,now());
  if new.type='sell' and new.cost_basis is not null then
   new.realized_profit=new.unit_price*new.qty*(1-new.market_tax_percent/100)-new.setup_fee-new.cost_basis*new.qty-new.transport_cost;
  else new.realized_profit=null; end if;
 elsif new.status='cancelled' then new.realized_profit=null; new.closed_at=coalesce(new.closed_at,now());
 else new.realized_profit=null; new.closed_at=null; end if;
 return new;
end $$;
revoke execute on function public.calculate_order_result() from public, anon, authenticated;
create trigger orders_result before insert or update on public.orders for each row execute function public.calculate_order_result();