-- Alertas de preço: notifica quando um item atinge um valor alvo
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  item_id integer not null references public.items(id),
  city_id integer not null references public.cities(id),
  quality integer not null default 1 check (quality between 1 and 5),
  alert_type text not null check (alert_type in ('buy_below', 'sell_above')),
  target_price numeric not null check (target_price > 0),
  is_active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  triggered_at timestamptz null
);

grant select, insert, update, delete on public.price_alerts to anon, authenticated;
grant all on public.price_alerts to service_role;
alter table public.price_alerts enable row level security;
drop policy if exists "price_alerts_all" on public.price_alerts;
create policy "price_alerts_all" on public.price_alerts for all using (true) with check (true);

create index if not exists price_alerts_active_idx on public.price_alerts(is_active) where is_active;
create index if not exists price_alerts_item_city_idx on public.price_alerts(item_id, city_id, quality);

-- Comando para disparar alertas (executar periodicamente):
-- select * from public.check_price_alerts();

create or replace function public.check_price_alerts()
returns void language plpgsql as $$
declare
  rec record;
begin
  for rec in
    select pa.id, pa.item_id, pa.city_id, pa.quality, pa.alert_type, pa.target_price,
           p.sell_price, p.buy_price
    from public.price_alerts pa
    left join public.prices p on p.item_id = pa.item_id
      and p.city_id = pa.city_id
      and p.quality = pa.quality
    where pa.is_active
  loop
    if rec.alert_type = 'buy_below' and rec.buy_price is not null and rec.buy_price <= rec.target_price then
      update public.price_alerts set is_active = false, triggered_at = now() where id = rec.id;
    elsif rec.alert_type = 'sell_above' and rec.sell_price is not null and rec.sell_price >= rec.target_price then
      update public.price_alerts set is_active = false, triggered_at = now() where id = rec.id;
    end if;
  end loop;
end;
$$;
