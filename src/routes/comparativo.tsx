import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Search,
  Coins,
  Filter,
  Loader2,
  RefreshCw,
  ArrowRight,
  Bell,
} from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ProfitText } from "@/components/shared";
import {
  useItems,
  useCities,
  usePrices,
} from "@/lib/queries";
import { formatSilver, timeAgo, QUALITIES } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/comparativo")({
  head: () => pageHead("Comparativo de Cidades", "Onde comprar e vender cada item."),
  component: Comparativo,
});

type CityPrice = {
  itemId: number;
  cityId: number;
  quality: number;
  buyPrice: number | null;
  sellPrice: number | null;
};

function Comparativo() {
  const { data: items } = useItems();
  const { data: cities } = useCities();
  const { data: prices } = usePrices();

  const [search, setSearch] = useState("");
  const [qualityFilter, setQualityFilter] = useState<number | "all">("all");
  const [cityFilter, setCityFilter] = useState<number | "all">("all");
  const [sortBy, setSortBy] = useState<"profit" | "buyPrice" | "sellPrice" | "itemName">("profit");
  const setSortByStr = (v: string) => setSortBy(v as "profit" | "buyPrice" | "sellPrice" | "itemName");

  const allItems = items ?? [];
  const allCities = cities ?? [];
  const allPrices = prices ?? [];

  // Agrupar preços por item e qualidade, pegando melhor compra e melhor venda
  const comparisons = useMemo(() => {
    // Para cada item + qualidade, encontrar melhor compra (menor buy_price) e melhor venda (maior sell_price)
    const results: {
      itemId: number;
      itemName: string;
      itemTier: number;
      itemEnchant: number;
      quality: number;
      buyCityId: number;
      buyCityName: string;
      buyPrice: number | null;
      sellCityId: number;
      sellCityName: string;
      sellPrice: number | null;
      profit: number | null;
    }[] = [];

    const itemById = new Map(allItems.map((i) => [i.id, i]));
    const cityById = new Map(allCities.map((c) => [c.id, c]));

    // Agrupar preços por item + qualidade, encontrando melhor compra e venda
    const itemQualityMap = new Map<string, {
      itemId: number;
      quality: number;
      bestBuy: { cityId: number; price: number } | null;
      bestSell: { cityId: number; price: number } | null;
    }>();

    for (const p of allPrices) {
      const gKey = `${p.item_id}-${p.quality}`;
      const existing = itemQualityMap.get(gKey);

      if (!existing) {
        itemQualityMap.set(gKey, {
          itemId: p.item_id,
          quality: p.quality,
          bestBuy: p.buy_price != null ? { cityId: p.city_id, price: p.buy_price } : null,
          bestSell: p.sell_price != null ? { cityId: p.city_id, price: p.sell_price } : null,
        });
      } else {
        // Melhor compra = menor preço
        if (p.buy_price != null && (existing.bestBuy === null || p.buy_price < existing.bestBuy.price)) {
          existing.bestBuy = { cityId: p.city_id, price: p.buy_price };
        }
        // Melhor venda = maior preço
        if (p.sell_price != null && (existing.bestSell === null || p.sell_price > existing.bestSell.price)) {
          existing.bestSell = { cityId: p.city_id, price: p.sell_price };
        }
      }
    }

    for (const [gKey, group] of itemQualityMap) {
      const item = itemById.get(group.itemId);
      if (!item) continue;

      const profit = group.bestBuy?.price != null && group.bestSell?.price != null
        ? group.bestSell.price - group.bestBuy.price
        : null;

      results.push({
        itemId: group.itemId,
        itemName: item.name_pt,
        itemTier: item.tier,
        itemEnchant: item.enchant ?? 0,
        quality: group.quality,
        buyCityId: group.bestBuy?.cityId ?? 0,
        buyCityName: group.bestBuy?.cityId ? (cityById.get(group.bestBuy.cityId)?.name_pt ?? "") : "",
        buyPrice: group.bestBuy?.price ?? null,
        sellCityId: group.bestSell?.cityId ?? 0,
        sellCityName: group.bestSell?.cityId ? (cityById.get(group.bestSell.cityId)?.name_pt ?? "") : "",
        sellPrice: group.bestSell?.price ?? null,
        profit,
      });
    }

    return results;
  }, [allPrices, allItems, allCities]);

  // Aplicar filtros
  const filtered = useMemo(() => {
    return comparisons.filter((c) => {
      if (search && !c.itemName.toLowerCase().includes(search.toLowerCase())) return false;
      if (qualityFilter !== "all" && c.quality !== qualityFilter) return false;
      if (cityFilter !== "all" && c.buyCityId !== cityFilter && c.sellCityId !== cityFilter) return false;
      return true;
    });
  }, [comparisons, search, qualityFilter, cityFilter]);

  // Ordenar
  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === "profit") {
        const pa = a.profit ?? -Infinity;
        const pb = b.profit ?? -Infinity;
        return pb - pa;
      }
      if (sortBy === "buyPrice") {
        const pa = a.buyPrice ?? Infinity;
        const pb = b.buyPrice ?? Infinity;
        return pa - pb;
      }
      if (sortBy === "sellPrice") {
        const pa = a.sellPrice ?? -Infinity;
        const pb = b.sellPrice ?? -Infinity;
        return pb - pa;
      }
      return a.itemName.localeCompare(b.itemName);
    });
  }, [filtered, sortBy]);

  const cityMap = useMemo(() => new Map(allCities.map((c) => [c.id, c])), [allCities]);

  return (
    <AppLayout title="Comparativo de Cidades" subtitle="Onde comprar mais barato e vender mais caro" actions={
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw className={`h-4 w-4 ${false ? "animate-spin" : ""}`} />
        </Button>
      </div>
    }>
      <div className="grid gap-4">
        {/* Filtros */}
        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Filtros</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Buscar item..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 text-sm"
              />
            </div>
            <Select value={qualityFilter === "all" ? "all" : String(qualityFilter)} onValueChange={(v) => setQualityFilter(v === "all" ? "all" : Number(v))}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Qualidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {[1, 2, 3, 4, 5].map((q) => (
                  <SelectItem key={q} value={String(q)}>Q{q}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={cityFilter === "all" ? "all" : String(cityFilter)} onValueChange={(v) => setCityFilter(v === "all" ? "all" : Number(v))}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Cidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {allCities.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.name_pt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={setSortByStr}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="profit">Maior lucro</SelectItem>
                <SelectItem value="buyPrice">Menor compra</SelectItem>
                <SelectItem value="sellPrice">Maior venda</SelectItem>
                <SelectItem value="itemName">Nome do item</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Resultado */}
        <div className="rounded-lg border border-border overflow-hidden">
          {sorted.length === 0 ? (
            <EmptyState
              title="Nenhum resultado"
              description="Ajuste os filtros para encontrar oportunidades de arbitragem."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("itemName")}>
                      Item
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-muted-foreground">Q</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("buyPrice")}>
                      Comprar em
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("buyPrice")}>
                      Preço
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("sellPrice")}>
                      Vender em
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("sellPrice")}>
                      Preço
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("profit")}>
                      Lucro
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Margem</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((c) => {
                    const margin = c.profit != null && c.buyPrice != null && c.buyPrice > 0
                      ? (c.profit / c.buyPrice) * 100
                      : 0;
                    return (
                      <tr key={`${c.itemId}-${c.quality}`} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="px-3 py-2 font-medium">
                          {c.itemName} (T{c.itemTier}{c.itemEnchant ? "." + c.itemEnchant : ""}) Q{c.quality}
                        </td>
                        <td className="px-3 py-2 text-center">{c.quality}</td>
                        <td className="px-3 py-2 text-left text-sm">
                          {c.buyCityName}
                        </td>
                        <td className="px-3 py-2 text-right text-sm">
                          {c.buyPrice != null ? formatSilver(c.buyPrice) : "—"}
                        </td>
                        <td className="px-3 py-2 text-left text-sm">
                          {c.sellCityName}
                        </td>
                        <td className="px-3 py-2 text-right text-sm">
                          {c.sellPrice != null ? formatSilver(c.sellPrice) : "—"}
                        </td>
                        <td className="px-3 py-2 text-right text-sm font-semibold">
                          {c.profit != null ? <ProfitText value={c.profit} /> : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-xs">
                          {c.profit != null ? margin.toFixed(0) + "%" : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="text-xs text-muted-foreground mt-2">
          {sorted.length} oportunidades encontradas · Preços baseados nas cotações mais recentes
        </div>
      </div>
    </AppLayout>
  );
}
