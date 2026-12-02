import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Coins,
  Filter,
  Loader2,
  Shield,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ProfitText, QualityBadge } from "@/components/shared";
import { useMarketFast } from "@/lib/queries";
import { scanOpportunities, type RecommenderFilters } from "@/lib/recommender";
import { formatSilver, timeAgo, QUALITIES } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/recomendador")({
  head: () => pageHead("Recomendador", "Melhores oportunidades de compra e venda entre cidades."),
  component: Recommender,
});

function Recommender() {
  const { data: market } = useMarketFast();
  const items = market.items ?? [];
  const cities = market.cities ?? [];
  const settings = market.settings;

  const [filters, setFilters] = useState<RecommenderFilters>({
    qualities: [1],
    minProfit: 0,
    minMargin: 0,
    maxCapital: settings?.capital_disponivel ?? 1_000_000,
    categories: undefined,
    tiers: undefined,
    excludeBlackMarketBuy: true,
    excludeDangerous: false,
    limit: 100,
  });
  const [results, setResults] = useState<Awaited<ReturnType<typeof scanOpportunities>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastScan, setLastScan] = useState<Date | null>(null);
  const [sortConfig, setSortConfig] = useState<{ key: keyof Awaited<ReturnType<typeof scanOpportunities>>[0]; desc: boolean }>({
    key: "profit",
    desc: true,
  });

  const categories = useMemo(
    () => [...new Set(items.map((i) => i.category).filter(Boolean))].sort(),
    [items]
  );
  const tiers = useMemo(
    () => [...new Set(items.map((i) => i.tier).filter((t): t is number => t != null))].sort((a, b) => a - b),
    [items]
  );

  async function handleScan(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await scanOpportunities({ data: { filters } });
      setResults(data);
      setLastScan(new Date());
      if (!data.length) toast.info("Nenhuma oportunidade encontrada com os filtros atuais.");
      else toast.success(`${data.length} oportunidades encontradas.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao buscar oportunidades.");
    } finally {
      setLoading(false);
    }
  }

  function handleSort(key: keyof Awaited<ReturnType<typeof scanOpportunities>>[0]) {
    setSortConfig((prev) => ({ key, desc: prev.key === key ? !prev.desc : true }));
  }

  const sortedResults = useMemo(() => {
    if (!results) return [];
    return [...results].sort((a, b) => {
      const dir = sortConfig.desc ? -1 : 1;
      const av = a[sortConfig.key];
      const bv = b[sortConfig.key];
      if (av == null && bv == null) return 0;
      if (av == null) return dir;
      if (bv == null) return -dir;
      return av < bv ? dir : av > bv ? -dir : 0;
    });
  }, [results, sortConfig]);

  const capital = settings?.capital_disponivel ?? 1_000_000;

  function updateFilters(partial: Partial<RecommenderFilters>) {
    setFilters((prev) => ({ ...prev, ...partial }));
  }

  return (
    <AppLayout title="Recomendador" subtitle="Encontre as melhores rotas de compra e venda automaticamente" actions={
      <Button onClick={handleScan} disabled={loading}>
        <Loader2 className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        {loading ? "Escaneando…" : "Escanear oportunidades"}
      </Button>
    }>
      <section className="card-ornate p-5" aria-labelledby="filters-heading">
        <h2 id="filters-heading" className="flex items-center gap-2 mb-4 text-lg font-semibold">
          <Filter className="h-5 w-5" /> Filtros
        </h2>
        <form onSubmit={handleScan} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="field">
            <Label htmlFor="qualities">Qualidades</Label>
            <Select
              value={filters.qualities.join(",")}
              onValueChange={(v) => updateFilters({ qualities: v.split(",").map(Number).filter(Boolean) })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(QUALITIES).map(([q, label]) => (
                  <SelectItem key={q} value={q}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="field">
            <Label htmlFor="categories">Categorias</Label>
            <Select
              value={filters.categories?.join(",") ?? ""}
              onValueChange={(v) => updateFilters({ categories: v ? v.split(",") : undefined })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todas</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="field">
            <Label htmlFor="tiers">Tiers</Label>
            <Select
              value={filters.tiers?.join(",") ?? ""}
              onValueChange={(v) => updateFilters({ tiers: v ? v.split(",").map(Number) : undefined })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos</SelectItem>
                {tiers.map((t) => (
                  <SelectItem key={t} value={String(t)}>T{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="field">
            <Label htmlFor="limit">Limite de resultados</Label>
            <Input
              id="limit"
              type="number"
              min="1"
              max="500"
              value={filters.limit}
              onChange={(e) => updateFilters({ limit: Math.max(1, Math.min(500, Number(e.target.value) || 1)) })}
              className="w-full"
            />
          </div>

          <div className="field sm:col-span-2 lg:col-span-1">
            <Label htmlFor="minProfit">Lucro mínimo (prata)</Label>
            <Input
              id="minProfit"
              type="number"
              min="0"
              step="1000"
              value={filters.minProfit}
              onChange={(e) => updateFilters({ minProfit: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full"
            />
          </div>

          <div className="field sm:col-span-2 lg:col-span-1">
            <Label htmlFor="minMargin">Margem mínima (%)</Label>
            <Input
              id="minMargin"
              type="number"
              min="0"
              max="1000"
              step="0.1"
              value={filters.minMargin}
              onChange={(e) => updateFilters({ minMargin: Math.max(0, Math.min(1000, Number(e.target.value) || 0)) })}
              className="w-full"
            />
          </div>

          <div className="field sm:col-span-2 lg:col-span-1">
            <Label htmlFor="maxCapital">Capital máximo (prata)</Label>
            <Input
              id="maxCapital"
              type="number"
              min="0"
              step="10000"
              value={filters.maxCapital}
              onChange={(e) => updateFilters({ maxCapital: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full"
            />
          </div>

          <div className="field flex items-end">
            <div className="flex items-center gap-2 w-full">
              <Checkbox
                id="excludeBlackMarketBuy"
                checked={filters.excludeBlackMarketBuy}
                onCheckedChange={(v) => updateFilters({ excludeBlackMarketBuy: v as boolean })}
              />
              <Label htmlFor="excludeBlackMarketBuy" className="text-sm cursor-pointer">
                Ignorar compra no Black Market
              </Label>
            </div>
          </div>

          <div className="field flex items-end">
            <div className="flex items-center gap-2 w-full">
              <Checkbox
                id="excludeDangerous"
                checked={filters.excludeDangerous}
                onCheckedChange={(v) => updateFilters({ excludeDangerous: v as boolean })}
              />
              <Label htmlFor="excludeDangerous" className="text-sm cursor-pointer">
                Excluir rotas perigosas (zona vermelha)
              </Label>
            </div>
          </div>

          <div className="flex gap-2 lg:col-span-4">
            <Button type="submit" disabled={loading} className="flex-1">
              <Target className="h-4 w-4" /> Escanear
            </Button>
            {results && results.length > 0 && (
              <Button type="button" variant="outline" onClick={() => { setResults(null); updateFilters({ qualities: [1], minProfit: 0, minMargin: 0, maxCapital: capital }); }}>
                <X className="h-4 w-4" /> Limpar
              </Button>
            )}
          </div>
        </form>
      </section>

      {lastScan && (
        <p className="mt-4 text-xs text-muted-foreground flex items-center gap-2">
          <Coins className="h-3.5 w-3.5" />
          Última varredura: {timeAgo(lastScan.toISOString())} · Capital disponível: {formatSilver(capital)} · {settings?.premium ? "Premium (4%)" : "Sem Premium (8%)"}
        </p>
      )}

      {loading && (
        <div className="mt-6 flex items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          Analisando preços em todas as cidades…
        </div>
      )}

      {!loading && results === null && (
        <EmptyState
          title="Pronto para buscar"
          description="Ajuste os filtros e clique em <strong>Escanear</strong>. O recomendador compara preços de compra em uma cidade com preços de venda em outra, calcula custo de transporte, taxas e setup, e mostra apenas as rotas com lucro positivo."
          action={<Button onClick={handleScan}><Target /> Primeira varredura</Button>}
        />
      )}

      {!loading && results && results.length === 0 && (
        <EmptyState
          title="Nenhuma oportunidade"
          description="Tente relaxar os filtros: reduza o lucro mínimo, aumente o capital ou inclua mais qualidades/categorias."
          action={<Button variant="outline" onClick={() => updateFilters({ minProfit: 0, minMargin: 0 })}>Relaxar filtros</Button>}
        />
      )}

      {!loading && results && results.length > 0 && (
        <section className="mt-6" aria-labelledby="results-heading">
          <h2 id="results-heading" className="mb-4 flex items-center justify-between">
            <span className="text-lg font-semibold">{results.length} oportunidades</span>
            <span className="text-sm text-muted-foreground">Ordenado por {sortConfig.key === "profit" ? "lucro" : sortConfig.key === "margin" ? "margem" : sortConfig.key} {sortConfig.desc ? "↓" : "↑"}</span>
          </h2>
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm" role="table">
              <thead className="bg-muted/50">
                <tr>
                  {[
                    { key: "itemNamePt", label: "Item" },
                    { key: "quality", label: "Q" },
                    { key: "buyCityName", label: "Comprar em" },
                    { key: "buyPrice", label: "Compra (bid)", num: true },
                    { key: "sellCityName", label: "Vender em" },
                    { key: "sellPrice", label: "Venda (ask)", num: true },
                    { key: "qty", label: "Qtd", num: true },
                    { key: "totalCost", label: "Custo total", num: true },
                    { key: "profit", label: "Lucro", num: true },
                    { key: "margin", label: "Margem %", num: true },
                    { key: "transportRisk", label: "Risco" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={`px-3 py-2 text-left text-xs uppercase tracking-wider text-muted-foreground cursor-pointer hover:text-foreground ${col.num ? "text-right" : ""}`}
                      onClick={() => handleSort(col.key as keyof Awaited<ReturnType<typeof scanOpportunities>>[0])}
                      style={{ minWidth: col.num ? "80px" : "120px" }}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedResults.map((opp, idx) => (
                  <tr
                    key={`${opp.itemId}-${opp.quality}-${opp.buyCityId}-${opp.sellCityId}`}
                    className={idx % 2 === 0 ? "bg-muted/20" : ""}
                  >
                    <td className="px-3 py-2 font-medium truncate max-w-xs" title={opp.itemNamePt}>
                      {opp.itemNamePt} {opp.itemEnchant > 0 && <span className="text-primary ml-1">.+{opp.itemEnchant}</span>}
                    </td>
                    <td className="px-3 py-2 text-center"><QualityBadge quality={opp.quality} /></td>
                    <td className="px-3 py-2">
                      {opp.buyCityName}
                      {opp.buyIsBlackMarket && <span className="ml-1 text-xs text-warning" aria-label="Black Market">BM</span>}
                      {opp.buyIsDangerous && <Shield className="ml-1 h-3 w-3 text-danger" aria-label="Zona perigosa" />}
                    </td>
                    <td className="px-3 py-2 text-right num">{formatSilver(opp.buyPrice)}</td>
                    <td className="px-3 py-2">
                      {opp.sellCityName}
                      {opp.sellIsBlackMarket && <span className="ml-1 text-xs text-warning" aria-label="Black Market">BM</span>}
                      {opp.sellIsDangerous && <Shield className="ml-1 h-3 w-3 text-danger" aria-label="Zona perigosa" />}
                    </td>
                    <td className="px-3 py-2 text-right num">{formatSilver(opp.sellPrice)}</td>
                    <td className="px-3 py-2 text-right num">{opp.qty.toLocaleString("pt-BR")}</td>
                    <td className="px-3 py-2 text-right num">{formatSilver(opp.totalCost)}</td>
                    <td className="px-3 py-2 text-right"><ProfitText value={opp.profit} /></td>
                    <td className="px-3 py-2 text-right"><ProfitText value={opp.margin} suffix="%" /></td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${
                        opp.transportRisk === "dangerous" ? "bg-danger/20 text-danger" :
                        opp.transportRisk === "moderate" ? "bg-warning/20 text-warning" :
                        "bg-primary/20 text-primary"
                      }`}>
                        {opp.transportRisk === "dangerous" && <Shield className="h-3 w-3" aria-hidden="true" />}
                        {opp.transportRisk.charAt(0).toUpperCase() + opp.transportRisk.slice(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Custo inclui: preço de compra × quantidade + setup de compra + transporte estimado por risco.
            Receita: preço de venda × quantidade × (1 − taxa) − setup de venda. Black Market tem taxa 0 e setup 0.
          </p>
        </section>
      )}
    </AppLayout>
  );
}