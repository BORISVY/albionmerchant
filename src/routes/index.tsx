import { createFileRoute, Link } from '@tanstack/react-router';
import { Coins, ArrowUpRight, BookOpen, Shield, ArrowRight, ScrollText, CircleDot, Target } from 'lucide-react';
import { AppLayout } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { ItemIcon, ProfitText, EmptyState } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { useItems, useCities, usePrices, useOrders, useSettings } from '@/lib/queries';
import { investedCapital, orderProfit } from '@/lib/formulas';
import { formatSilver, timeAgo } from '@/lib/albion';
import { scanTopOpportunity, type Opportunity } from '@/lib/recommender';
import { useQuery } from '@tanstack/react-query';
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
  const opportunity = useQuery({
    queryKey: ['topOpportunity'],
    queryFn: async () => scanTopOpportunity({ data: {} }),
  });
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

      {/* Oportunidade do Dia */}
      {opportunity.data ? (
        <section className="rounded-lg border border-gold-500/30 bg-gold-50/50 p-4 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-gold" />
              <h3 className="text-lg font-bold text-gold">Oportunidade do Dia</h3>
            </div>
            <Badge variant="outline" className="bg-gold-100 text-gold-700">
              {opportunity.data.sellIsBlackMarket ? 'BM' : ''}
              {opportunity.data.sellIsDangerous ? 'PERIGOSA' : ''}
            </Badge>
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Item</div>
              <div className="text-lg font-bold truncate">{opportunity.data.itemNamePt}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                T{opportunity.data.itemTier}{opportunity.data.itemEnchant ? '.' + opportunity.data.itemEnchant : ''} · Q{opportunity.data.quality}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Comprar em</div>
              <div className="text-lg font-bold">{opportunity.data.buyCityName}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{formatSilver(opportunity.data.buyPrice)} prata</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Vender em</div>
              <div className="text-lg font-bold">{opportunity.data.sellCityName}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{formatSilver(opportunity.data.sellPrice)} prata</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Lucro / Margem</div>
              <div className="text-lg font-bold text-green-600">
                <ProfitText value={opportunity.data.profit} />
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                {opportunity.data.margin.toFixed(0)}% · {opportunity.data.qty} unid.
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span>Capital necessário: {formatSilver(opportunity.data.totalCost)} prata</span>
            <span>· Risco: {opportunity.data.transportRisk}</span>
            <Link to="/recomendador">
              <Button size="sm" variant="outline">
                Ver mais oportunidades
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <section className="rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold">Oportunidade do Dia</h3>
          </div>
          <EmptyState title="Sem oportunidades" description="Sincronize preços para ver oportunidades de arbitragem." />
        </section>
      )}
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