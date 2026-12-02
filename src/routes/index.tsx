import { createFileRoute, Link } from '@tanstack/react-router';
import { Coins, ArrowUpRight, BookOpen, Shield, ArrowRight, ScrollText, CircleDot } from 'lucide-react';
import { AppLayout } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { ItemIcon, ProfitText, EmptyState } from '@/components/shared';
import { useItems, useCities, usePrices, useOrders, useSettings } from '@/lib/queries';
import { investedCapital, orderProfit } from '@/lib/formulas';
import { formatSilver, timeAgo } from '@/lib/albion';
import { pageHead } from '@/lib/meta';
export const Route = createFileRoute('/')({ head: () => pageHead('Dashboard', 'Seu capital, pedidos e cotações do mercado de Albion Online.'), component: Dashboard });
function Dashboard() {
  const { data: itemsData } = useItems();
  const { data: citiesData } = useCities();
  const { data: pricesData } = usePrices();
  const { data: ordersData } = useOrders();
  const { data: settingsData } = useSettings();
  const items = itemsData ?? [];
  const cities = citiesData ?? [];
  const prices = pricesData ?? [];
  const orders = ordersData ?? [];
  const settings = settingsData;
  const open = orders.filter(o => ['open','partial'].includes(o.status));
  const invested = open.reduce((n,o) => n + investedCapital(o), 0);
  const projected = open.filter(o => o.type === 'sell').reduce((n,o) => n + (orderProfit(o) ?? 0),0);
  const realized = orders.filter(o => o.status === 'filled').reduce((n,o) => n + (o.realized_profit ?? 0),0);
  const itemMap = new Map(items.map(i => [i.id, i]));
  const cityMap = new Map(cities.map(c => [c.id, c]));
  const priceDate = (p: { source_updated_at: string | null; updated_at: string }) => p.source_updated_at ?? p.updated_at;
  const latest = [...prices].sort((a,b) => Date.parse(priceDate(b)) - Date.parse(priceDate(a))).slice(0,6);
  const fresh = new Set(prices.filter(p => Date.now() - Date.parse(priceDate(p)) < 86400000).map(p => p.item_id));
  const stale = items.filter(i => !fresh.has(i.id)).length;
  return (
    <AppLayout title="Dashboard" subtitle="SEU IMPÉRIO COMERCIAL" actions={<Button asChild><Link to="/pedidos"><ScrollText />Meus pedidos</Link></Button>}>
      <section className="merchant-banner">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs text-primary"><CircleDot size={13} /> LIVRO DO MERCADOR · {settings?.server === 'east' ? 'ÁSIA' : settings?.server === 'europe' ? 'EUROPA' : 'AMÉRICAS'}</div>
          <h2 className="text-3xl md:text-4xl">Albion Merchant</h2>
          <p className="mt-3 text-sm text-muted-foreground">Toda boa jornada começa com um bom negócio.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button variant="outline" asChild><Link to="/catalogo"><BookOpen />Explorar catálogo</Link></Button>
            <Button variant="ghost" asChild><Link to="/calculadora">Calcular lucro <ArrowRight /></Link></Button>
          </div>
        </div>
        <div className="merchant-mark hidden sm:grid"><Shield size={56} strokeWidth={1} /></div>
      </section>
      <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {label:'CAPITAL INVESTIDO',value:invested,hint:`${open.length} pedidos em aberto`,profit:false},
          {label:'LUCRO REALIZADO',value:realized,hint:'Pedidos preenchidos · todo o período',profit:true},
          {label:'LUCRO PROJETADO',value:projected,hint:'Vendas abertas com custo registrado',profit:true},
          {label:'CAPITAL DISPONÍVEL',value:settings?.capital_disponivel ?? 0,hint:settings?.premium ? 'Premium ativo · taxa base 4%' : 'Sem Premium · taxa base 8%',profit:false}
        ].map(s=> (
          <div key={s.label} className="metric">
            <div className="mb-3 flex items-center justify-between text-[10px] tracking-widest text-muted-foreground">{s.label}<Coins size={15} /></div>
            <div className="num text-2xl">{s.profit ? <ProfitText value={s.value} /> : formatSilver(s.value)} <span className="text-xs font-normal text-muted-foreground">prata</span></div>
            <p className="mt-3 text-xs text-muted-foreground">{s.hint}</p>
          </div>
        ))}
      </section>
      <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <section>
          <div className="section-title"><h3 className="text-lg">Últimas cotações</h3><Button variant="ghost" size="sm" asChild><Link to="/precos">Ver todas <ArrowUpRight /></Link></Button></div>
          {prices.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>ITEM</th><th>CIDADE</th><th>VENDA / COMPRA</th></tr></thead>
                <tbody>
                  {latest.map(p=> (
                    <tr key={p.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <ItemIcon uniqueName={itemMap.get(p.item_id)?.unique_name ?? ''} size={36} />
                          <div>
                            {itemMap.get(p.item_id)?.name_pt}
                            <div className="text-[10px] text-muted-foreground">{timeAgo(priceDate(p))} · {p.source === 'manual' ? 'Manual' : 'API'} · por {p.updated_by ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>{cityMap.get(p.city_id)?.name_pt}</td>
                      <td className="num">{formatSilver(p.sell_price)} / {formatSilver(p.buy_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="Seu mercado começa aqui" description="Nenhum preço registrado." action={<Button asChild><Link to="/precos">Registrar primeira cotação <ArrowRight /></Link></Button>} />
          )}
        </section>
        <section>
          <div className="section-title"><h3 className="text-lg">Na sua próxima jornada</h3><span className="text-xs text-muted-foreground">TIER IV</span></div>
          <div className="space-y-3">
            {items.filter(i=>i.tier===4 && i.enchant===0).slice(0,4).map(i=> (
              <Link to="/catalogo" key={i.id} className="item-tile">
                <ItemIcon uniqueName={i.unique_name} size={50} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm">{i.name_pt}</div>
                  <div className="mt-1 num text-[10px] text-muted-foreground">{i.unique_name}</div>
                </div>
                <ArrowUpRight size={16} className="text-primary" />
              </Link>
            ))}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs text-muted-foreground">
        <span>{items.length} itens no catálogo · {cities.length} mercados</span>
        <span>{stale} itens sem cotação nas últimas 24 h</span>
      </div>
    </AppLayout>
  );
}