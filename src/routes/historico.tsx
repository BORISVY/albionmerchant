import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AppLayout } from '@/components/app-layout';
import { Field } from '@/features/forms';
import { ItemSelect, CitySelect, QualitySelect, EmptyState, StatCard, ProfitText } from '@/components/shared';
import { useMarketFast, useMarketHistory, usePriceHistory } from '@/lib/queries';
import { formatSilver } from '@/lib/albion';
import { pageHead } from '@/lib/meta';

export const Route = createFileRoute('/historico')({
  head: () => pageHead('Histórico', 'Preços médios diários reais por item, cidade e qualidade.'),
  component: History,
});

function historyDate(timestamp: string) {
  const [year, month, day] = timestamp.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

function compactSilver(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

function History() {
  const { data: market } = useMarketFast();
  const items = market.items ?? [];
  const cities = market.cities ?? [];
  const settings = market.settings;
  const [item, setItem] = useState<number>();
  const [city, setCity] = useState<number | 'all'>(cities[0]?.id ?? 'all');
  const [quality, setQuality] = useState<number | 'all'>(1);
  const [days, setDays] = useState(30);

  const selectedItem = items.find((entry) => entry.id === item);
  const selectedCity = cities.find((entry) => entry.id === city);
  const remote = useMarketHistory({
    uniqueName: selectedItem?.unique_name,
    location: selectedCity?.code,
    quality: typeof quality === 'number' ? quality : undefined,
    days,
    server: settings?.server,
  });
  const local = usePriceHistory(item, typeof city === 'number' ? city : undefined, typeof quality === 'number' ? quality : undefined);

  const points = remote.data?.points ?? [];
  const chartData = useMemo(
    () => points.map((point) => ({
      date: point.timestamp.slice(0, 10).split('-').reverse().join('/'),
      price: point.avg_price,
      count: point.item_count,
    })),
    [points],
  );

  const latest = points.at(-1);
  const min = points.length ? Math.min(...points.map((point) => point.avg_price)) : null;
  const max = points.length ? Math.max(...points.map((point) => point.avg_price)) : null;
  const average = points.length ? points.reduce((total, point) => total + point.avg_price, 0) / points.length : null;
  const first = points[0];
  const variation = first && latest ? ((latest.avg_price - first.avg_price) / first.avg_price) * 100 : null;

  return (
    <AppLayout title="Histórico" subtitle={`Preços médios diários da API pública · últimos ${days} dias`}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Item"><ItemSelect items={items} value={item} onChange={setItem} /></Field>
        <Field label="Cidade"><CitySelect cities={cities} value={city} onChange={setCity} /></Field>
        <Field label="Qualidade"><QualitySelect value={quality} onChange={setQuality} /></Field>
        <Field label="Período">
          <select
            aria-label="Período"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
            <option value={365}>Último ano</option>
          </select>
        </Field>
        <div className="flex items-end">
          <p className="pb-2 text-xs text-muted-foreground">
            Fonte: {remote.data?.source ?? 'Albion Online Data Project'}. Valores médios reais; sem preço, sem gráfico.
          </p>
        </div>
      </div>

      {!item ? (
        <EmptyState title="Selecione um item" description="Escolha item, cidade e qualidade para carregar o histórico real da API pública." />
      ) : remote.isFetching ? (
        <p className="loading">Carregando histórico da API…</p>
      ) : remote.isError ? (
        <p role="alert" className="text-loss">{remote.error instanceof Error ? remote.error.message : 'Não foi possível carregar o histórico.'}</p>
      ) : points.length ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Último preço médio" value={`${formatSilver(latest?.avg_price)} prata`} hint={`${latest?.item_count ?? 0} itens negociados`} tone="gold" />
            <StatCard label="Mínimo do período" value={`${formatSilver(min)} prata`} hint="Preço médio diário" />
            <StatCard label="Máximo do período" value={`${formatSilver(max)} prata`} hint="Preço médio diário" />
            <StatCard label="Variação no período" value={<ProfitText value={variation} suffix="%" />} hint="Comparação com o primeiro dia" tone={(variation ?? 0) >= 0 ? 'profit' : 'loss'} />
          </section>

          <section className="card-ornate p-4">
            <div className="section-title">
              <h3 className="text-lg">{selectedItem?.name_pt} · {selectedCity?.name_pt}</h3>
              <span className="text-xs text-muted-foreground">{points.length} dias com negociação · média diária</span>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={24} />
                  <YAxis tickFormatter={compactSilver} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                  <Tooltip
                    formatter={(value, key) => [key === 'price' ? `${formatSilver(Number(value))} prata` : value, key === 'price' ? 'Preço médio' : 'Itens']}
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
                    labelStyle={{ color: 'var(--muted-foreground)' }}
                  />
                  <Line type="monotone" dataKey="price" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="table-wrap">
            <table>
              <thead><tr><th>DATA</th><th>PREÇO MÉDIO</th><th>ITENS NEGOCIADOS</th></tr></thead>
              <tbody>
                {[...points].reverse().map((point) => (
                  <tr key={point.timestamp}>
                    <td>{historyDate(point.timestamp)}</td>
                    <td className="num text-primary">{formatSilver(point.avg_price)}</td>
                    <td className="num">{formatSilver(point.item_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <EmptyState
          title="Sem histórico para esta seleção"
          description="A API não tem preços médios diários para este item, cidade e qualidade no período. Nenhum valor foi inventado."
        />
      )}

      {local.data?.length ? (
        <section className="space-y-3">
          <div className="section-title">
            <h3 className="text-lg">Registros salvos pelo app</h3>
            <span className="text-xs text-muted-foreground">{local.data.length} atualizações</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>DATA E HORA</th><th>VENDA</th><th>COMPRA</th><th>VOLUME</th></tr></thead>
              <tbody>
                {[...local.data].reverse().map((record) => (
                  <tr key={record.id}>
                    <td>{new Date(record.ts).toLocaleString('pt-BR')}</td>
                    <td className="num text-primary">{formatSilver(record.sell_price)}</td>
                    <td className="num">{formatSilver(record.buy_price)}</td>
                    <td className="num">{formatSilver(record.volume)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </AppLayout>
  );
}
