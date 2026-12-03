import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Coins,
  Filter,
  Loader2,
  Shield,
  TrendingUp,
  TrendingDown,
  Clock,
  RefreshCw,
  Search,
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
import { useOrders, useItems, useCities } from "@/lib/queries";
import { investedCapital, orderProfit } from "@/lib/formulas";
import { formatSilver, timeAgo } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/roi")({
  head: () => pageHead("Rastreamento de ROI", "Acompanhe o retorno sobre investimento dos seus pedidos."),
  component: ROI,
});

function ROI() {
  const { data: orders } = useOrders();
  const { data: items } = useItems();
  const { data: cities } = useCities();

  const allOrders = orders ?? [];
  const allItems = items ?? [];
  const allCities = cities ?? [];

  const [statusFilter, setStatusFilter] = useState<"filled" | "open" | "partial" | "cancelled" | "all">("filled");
  const [itemFilter, setItemFilter] = useState<string>("");
  const [cityFilter, setCityFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"roi" | "profit" | "date" | "capital">("roi");

  const filledOrders = allOrders.filter((o) => o.status === "filled");

  const roiData = useMemo(() => {
    const itemMap = new Map(allItems.map((i) => [i.id, i]));
    const cityMap = new Map(allCities.map((c) => [c.id, c]));

    return filledOrders.map((o) => {
      const item = itemMap.get(o.item_id);
      const city = cityMap.get(o.city_id);
      const capital = investedCapital(o);
      const profit = orderProfit(o);
      const roi = capital > 0 && profit != null ? (profit / capital) * 100 : 0;

      return {
        id: o.id,
        itemName: item?.name_pt ?? "Item desconhecido",
        itemTier: item?.tier ?? 0,
        itemEnchant: item?.enchant ?? 0,
        cityName: city?.name_pt ?? "Desconhecida",
        type: o.type,
        qty: o.qty,
        unitPrice: o.unit_price,
        capital,
        profit: profit ?? 0,
        roi,
        createdAt: o.created_at,
        status: o.status,
      };
    });
  }, [allOrders, allItems, allCities]);

  const filtered = useMemo(() => {
    return roiData.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (itemFilter && !o.itemName.toLowerCase().includes(itemFilter.toLowerCase())) return false;
      if (cityFilter && !o.cityName.toLowerCase().includes(cityFilter.toLowerCase())) return false;
      return true;
    });
  }, [roiData, statusFilter, itemFilter, cityFilter]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === "roi") return b.roi - a.roi;
      if (sortBy === "profit") return b.profit - a.profit;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [filtered, sortBy]);

  const totalCapital = useMemo(() => {
    return roiData.reduce((sum, o) => sum + o.capital, 0);
  }, [roiData]);

  const totalProfit = useMemo(() => {
    return roiData.reduce((sum, o) => sum + o.profit, 0);
  }, [roiData]);

  const avgROI = useMemo(() => {
    const withProfit = roiData.filter((o) => o.capital > 0);
    if (withProfit.length === 0) return 0;
    return withProfit.reduce((sum, o) => sum + o.roi, 0) / withProfit.length;
  }, [roiData]);

  const winningTrades = useMemo(() => {
    return roiData.filter((o) => o.profit > 0).length;
  }, [roiData]);

  const totalTrades = roiData.length;

  return (
    <AppLayout title="Rastreamento de ROI" subtitle="Retorno sobre investimento dos seus pedidos" actions={
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw className={`h-4 w-4 ${false ? "animate-spin" : ""}`} />
        </Button>
      </div>
    }>
      <div className="grid gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg border border-border bg-muted/50">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Pedidos fechados</div>
            <div className="text-lg font-bold">{totalTrades}</div>
          </div>
          <div className="p-3 rounded-lg border border-border bg-muted/50">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Vitórias</div>
            <div className="text-lg font-bold text-green-600">{winningTrades}</div>
            <div className="text-[10px] text-muted-foreground mt-1">
              {totalTrades > 0 ? ((winningTrades / totalTrades) * 100).toFixed(0) + "%" : "0%"}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-border bg-muted/50">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">ROI médio</div>
            <div className="text-lg font-bold text-primary">{avgROI.toFixed(0)}%</div>
          </div>
          <div className="p-3 rounded-lg border border-border bg-muted/50">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Lucro total</div>
            <div className="text-lg font-bold"><ProfitText value={totalProfit} /></div>
          </div>
        </div>

        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Filtros</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Buscar item..."
                className="pl-8 text-sm"
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="filled">Fechados</SelectItem>
                <SelectItem value="open">Abertos</SelectItem>
                <SelectItem value="partial">Parciais</SelectItem>
                <SelectItem value="cancelled">Cancelados</SelectItem>
              </SelectContent>
            </Select>
            <Select value={cityFilter} onValueChange={(v) => setCityFilter(v as string)}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Cidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todas</SelectItem>
                {allCities.map((c) => (
                  <SelectItem key={c.id} value={c.name_pt}>{c.name_pt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="roi">ROI</SelectItem>
                <SelectItem value="profit">Lucro</SelectItem>
                <SelectItem value="date">Data</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-lg border border-border overflow-hidden">
          {sorted.length === 0 ? (
            <EmptyState title="Nenhum pedido encontrado" description="Complete alguns pedidos para ver o rastreamento de ROI." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("roi")}>
                      Item
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-muted-foreground">Q</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Cidade</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Tipo</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("capital")}>
                      Capital
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("profit")}>
                      Lucro
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground cursor-pointer" onClick={() => setSortBy("roi")}>
                      ROI %
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((o) => (
                    <tr key={o.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-2 font-medium">
                        {o.itemName} (T{o.itemTier}{o.itemEnchant ? "." + o.itemEnchant : ""})
                      </td>
                      <td className="px-3 py-2 text-center">{o.qty}</td>
                      <td className="px-3 py-2 text-left text-sm">{o.cityName}</td>
                      <td className="px-3 py-2 text-left text-sm">{o.type === "buy" ? "Compra" : "Venda"}</td>
                      <td className="px-3 py-2 text-right text-sm">{formatSilver(o.capital)}</td>
                      <td className="px-3 py-2 text-right text-sm font-semibold"><ProfitText value={o.profit} /></td>
                      <td className="px-3 py-2 text-right text-sm font-semibold">
                        <span className={o.roi > 0 ? "text-green-600" : o.roi < 0 ? "text-red-600" : "text-muted-foreground"}>
                          {o.roi.toFixed(0)}%
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-muted-foreground">{timeAgo(o.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="text-xs text-muted-foreground mt-2">
          {sorted.length} pedidos de {roiData.length} totais
        </div>
      </div>
    </AppLayout>
  );
}

