import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ItemIcon, CitySelect, QualitySelect, EmptyState } from "@/components/shared";
import { PriceForm } from "@/features/forms";
import { PriceSyncButton } from "@/features/price-sync";
import { useMarketFast } from "@/lib/queries";
import { formatSilver, timeAgo, QUALITIES } from "@/lib/albion";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/precos")({
  head: () => pageHead("Preços", "Cotações de compra e venda por cidade e qualidade."),
  component: Prices,
});

const PAGE_SIZE = 40;

function Prices() {
  const { data: market } = useMarketFast();
  const prices = market.prices ?? [];
  const items = market.items ?? [];
  const cities = market.cities ?? [];
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [city, setCity] = useState<number | "all">("all");
  const [quality, setQuality] = useState<number | "all">("all");
  const [page, setPage] = useState(0);

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const cityById = useMemo(() => new Map(cities.map((entry) => [entry.id, entry])), [cities]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return prices
      .filter((price) => {
        if (city !== "all" && price.city_id !== city) return false;
        if (quality !== "all" && price.quality !== quality) return false;
        if (!term) return true;
        const item = itemById.get(price.item_id);
        return Boolean(
          item
          && (item.name_pt.toLowerCase().includes(term) || item.unique_name.toLowerCase().includes(term)),
        );
      })
      .sort((a, b) => Date.parse(b.source_updated_at ?? b.updated_at) - Date.parse(a.source_updated_at ?? a.updated_at));
  }, [prices, q, city, quality, itemById]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = list.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  return (
    <AppLayout
      title="Preços"
      subtitle="Cotações reais, cidade por cidade"
      actions={
        <>
          <PriceSyncButton />
          <Button onClick={() => setOpen(true)}>
            <Plus />
            Registrar preço
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          placeholder="Buscar por nome ou código…"
          value={q}
          onChange={(event) => { setQ(event.target.value); setPage(0); }}
        />
        <CitySelect cities={cities} value={city} onChange={(value) => { setCity(value); setPage(0); }} allowAll />
        <QualitySelect value={quality} onChange={(value) => { setQuality(value); setPage(0); }} allowAll />
      </div>

      {list.length ? (
        <>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>{list.length} cotações encontradas</span>
            <span>{prices.length} registros no total · página {current + 1} de {pages}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th>CIDADE</th>
                  <th>QUALIDADE</th>
                  <th>VENDA (ASK)</th>
                  <th>COMPRA (BID)</th>
                  <th>VOLUME</th>
                  <th>ATUALIZAÇÃO</th>
                  <th>POR</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((price) => {
                  const item = itemById.get(price.item_id);
                  return (
                    <tr key={price.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <ItemIcon uniqueName={item?.unique_name ?? ""} size={40} />
                          {item?.name_pt}
                        </div>
                      </td>
                      <td>{cityById.get(price.city_id)?.name_pt}</td>
                      <td>{QUALITIES[price.quality]}</td>
                      <td className="num text-primary">{formatSilver(price.sell_price)}</td>
                      <td className="num">{formatSilver(price.buy_price)}</td>
                      <td className="num">{formatSilver(price.volume)}</td>
                      <td title={new Date(price.source_updated_at ?? price.updated_at).toLocaleString("pt-BR")}>
                        {timeAgo(price.source_updated_at ?? price.updated_at)}
                        <div className="text-[10px] text-muted-foreground">
                          {price.source === "manual" ? "Cadastro manual" : "Cotação da API"}
                        </div>
                      </td>
                      <td className="text-xs">
                        {price.updated_by ?? <span className="text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-center gap-4">
            <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
              Anterior
            </Button>
            <span className="text-xs text-muted-foreground">{current + 1} / {pages}</span>
            <Button variant="outline" size="sm" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>
              Próxima
            </Button>
          </div>
        </>
      ) : (
        <EmptyState
          title="Nenhuma cotação registrada"
          description="Registre um preço manualmente ou sincronize as cotações reais da API pública."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <PriceSyncButton />
              <Button onClick={() => setOpen(true)}>Registrar preço</Button>
            </div>
          }
        />
      )}
      {open && <PriceForm open close={() => setOpen(false)} />}
    </AppLayout>
  );
}
