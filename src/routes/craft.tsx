import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Calculator,
  Coins,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Target,
  Trash2,
  X,
  Zap,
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

import { useItems, useCities, usePrices } from "@/lib/queries";
import { formatSilver, timeAgo, QUALITIES } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/craft")({
  head: () => pageHead("Calculadora de Craft", "Calcule lucro esperado fabricando itens."),
  component: CraftCalculator,
});

interface RecipeInput {
  itemId: number | undefined;
  qty: number;
}

function CraftCalculator() {
  const { data: items } = useItems();
  const { data: cities } = useCities();
  const { data: prices } = usePrices();

  const allItems = items ?? [];
  const allCities = cities ?? [];
  const allPrices = prices ?? [];

  // Mapas de busca rápida
  const itemMap = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);
  const cityMap = useMemo(() => new Map(allCities.map((c) => [c.id, c])), [allCities]);

  // Índice de preços por item+qualidade+cidade
  const priceIndex = useMemo(() => {
    const map = new Map<string, { buyPrice: number | null; sellPrice: number | null }>();
    for (const p of allPrices) {
      const key = `${p.item_id}-${p.city_id}-${p.quality}`;
      map.set(key, { buyPrice: p.buy_price, sellPrice: p.sell_price });
    }
    return map;
  }, [allPrices]);

  const [recipe, setRecipe] = useState<RecipeInput[]>([{ itemId: undefined, qty: 1 }]);
  const [resultItemId, setResultItemId] = useState<number | undefined>(undefined);
  const [resultQuality, setResultQuality] = useState<number>(1);
  const [resultCityId, setResultCityId] = useState<number | undefined>(undefined);
  const [focusBonus, setFocusBonus] = useState<number>(0); // % de retorno de foco
  const [showDetails, setShowDetails] = useState(false);

  // Calcular custo dos materiais
  const materialCost = useMemo(() => {
    let total = 0;
    const details: { itemName: string; qty: number; unitPrice: number; totalPrice: number }[] = [];

    for (const r of recipe) {
      if (!r.itemId || !r.qty || r.qty <= 0) continue;
      const item = itemMap.get(r.itemId);
      if (!item) continue;

      // Procurar preço de compra na cidade selecionada
      let bestBuyPrice: number | null = null;
      for (const city of allCities) {
        const key = `${r.itemId}-${city.id}-${resultQuality}`;
        const p = priceIndex.get(key);
        if (p?.buyPrice != null && (bestBuyPrice === null || p.buyPrice < bestBuyPrice)) {
          bestBuyPrice = p.buyPrice;
        }
      }

      if (bestBuyPrice == null) continue;

      const itemTotal = bestBuyPrice * r.qty;
      total += itemTotal;
      details.push({
        itemName: item.name_pt,
        qty: r.qty,
        unitPrice: bestBuyPrice,
        totalPrice: itemTotal,
      });
    }

    return { total, details };
  }, [recipe, resultQuality, allCities, priceIndex, itemMap]);

  // Calcular receita de venda
  const revenue = useMemo(() => {
    if (!resultItemId || !resultCityId) return null;
    const item = itemMap.get(resultItemId);
    if (!item) return null;

    const key = `${resultItemId}-${resultCityId}-${resultQuality}`;
    const p = priceIndex.get(key);
    const sellPrice = p?.sellPrice ?? null;

    if (!sellPrice) return null;

    const qty = recipe.reduce((sum, r) => sum + (r.itemId === resultItemId ? r.qty : 0), 0);
    // Para craft, a quantidade produzida é baseada no qty do item resultado
    // Simplificando: assume 1 item resultado por receita
    const revenue = sellPrice * (qty > 0 ? qty : 1);
    const profit = revenue - materialCost.total;
    const margin = materialCost.total > 0 ? (profit / materialCost.total) * 100 : 0;

    return { revenue, profit, margin, sellPrice, qty: qty > 0 ? qty : 1 };
  }, [resultItemId, resultCityId, resultQuality, materialCost.total, itemMap, priceIndex, recipe]);

  const netProfit = useMemo(() => {
    if (!revenue) return null;
    // Aplicar bônus de foco como redução de custo (simplificado)
    const focusSavings = materialCost.total * (focusBonus / 100);
    return revenue.profit + focusSavings;
  }, [revenue, materialCost.total, focusBonus]);

  async function handleAddMaterial() {
    setRecipe([...recipe, { itemId: undefined, qty: 1 }]);
  }

  async function handleRemoveMaterial(index: number) {
    setRecipe(recipe.filter((_, i) => i !== index));
  }

  async function handleUpdateMaterial(index: number, field: keyof RecipeInput, value: string | number) {
    const newRecipe = [...recipe];
    const current = newRecipe[index];
    if (field === "itemId") {
      newRecipe[index] = { ...current, itemId: value ? Number(value) : undefined } as RecipeInput;
    } else if (field === "qty") {
      newRecipe[index] = { ...current, qty: Math.max(1, Number(value) || 1) } as RecipeInput;
    }
    setRecipe(newRecipe);
  }

  return (
    <AppLayout title="Calculadora de Craft" subtitle="Calcule lucro esperado fabricando itens" actions={
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setShowDetails(!showDetails)}>
          {showDetails ? "Ocultar" : "Mostrar"} detalhes
        </Button>
      </div>
    }>
      <div className="grid gap-4">
        {/* Receita de materiais */}
        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Materiais necessários</h3>
            <Button variant="outline" size="sm" onClick={handleAddMaterial}>
              <Plus className="h-3 w-3 mr-1" /> Adicionar material
            </Button>
          </div>
          <div className="space-y-2">
            {recipe.map((r, i) => (
              <div key={i} className="flex items-center gap-2 p-2 rounded border border-border/50">
                <div className="flex-1 min-w-0">
                  <Select
                    value={String(r.itemId ?? "")}
                    onValueChange={(v) => handleUpdateMaterial(i, "itemId", v)}
                  >
                    <SelectTrigger className="text-sm">
                      <SelectValue placeholder="Selecionar material" />
                    </SelectTrigger>
                    <SelectContent>
                      {allItems.map((item) => (
                        <SelectItem key={item.id} value={String(item.id)}>
                          {item.name_pt} (T{item.tier}{item.enchant ? "." + item.enchant : ""})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-24">
                  <Input
                    type="number"
                    min="1"
                    value={String(r.qty ?? 1)}
                    onChange={(e) => handleUpdateMaterial(i, "qty", e.target.value)}
                    className="text-sm text-center"
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleRemoveMaterial(i)}
                >
                  <Trash2 className="h-3 w-3 text-muted-foreground" />
                </Button>
              </div>
            ))}
            {recipe.length === 0 && (
              <div className="text-xs text-muted-foreground text-center py-2">
                Adicione materiais para calcular o custo.
              </div>
            )}
          </div>
        </div>

        {/* Configurações de fabricação */}
        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Configurações de fabricação</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="field">
              <Label>Item a fabricar</Label>
              <Select value={String(resultItemId ?? "")} onValueChange={(v) => setResultItemId(v ? Number(v) : undefined)}>
                <SelectTrigger className="text-sm">
                  <SelectValue placeholder="Selecionar item" />
                </SelectTrigger>
                <SelectContent>
                  {allItems.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name_pt} (T{item.tier}{item.enchant ? "." + item.enchant : ""})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="field">
              <Label>Qualidade</Label>
              <Select value={String(resultQuality)} onValueChange={(v) => setResultQuality(Number(v))}>
                <SelectTrigger className="text-sm">
                  <SelectValue placeholder="Qualidade" />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((q) => (
                    <SelectItem key={q} value={String(q)}>
                      {q} · {Object.entries(QUALITIES).find(([k]) => k === String(q))?.[1] || `Q${q}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="field">
              <Label>Cidade de venda</Label>
              <Select value={String(resultCityId ?? "")} onValueChange={(v) => setResultCityId(v ? Number(v) : undefined)}>
                <SelectTrigger className="text-sm">
                  <SelectValue placeholder="Selecionar cidade" />
                </SelectTrigger>
                <SelectContent>
                  {allCities.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name_pt}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="field">
              <Label>Bônus de foco (%)</Label>
              <Input
                type="number"
                min="0"
                max="100"
                step="1"
                value={String(focusBonus)}
                onChange={(e) => setFocusBonus(Number(e.target.value) || 0)}
                className="text-sm"
              />
            </div>
          </div>
        </div>

        {/* Resultado */}
        <div className="rounded-lg border border-border p-3 bg-green-50/20 border-green-50/30">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-green-700">Resultado da fabricação</h3>
            {revenue && <span className="text-[10px] text-green-600 font-bold">✓</span>}
          </div>

          {!revenue ? (
            <EmptyState
              title="Configure a fabricação"
              description="Selecione o item a fabricar, qualidade e cidade de venda para ver o lucro esperado."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="p-3 rounded bg-muted/50">
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Receita de venda</div>
                <div className="text-lg font-bold text-green-600">{formatSilver(revenue.revenue)}</div>
                <div className="text-[10px] text-muted-foreground mt-1">
                  {revenue.qty} × {formatSilver(revenue.sellPrice)} = {formatSilver(revenue.revenue)}
                </div>
              </div>
              <div className="p-3 rounded bg-red-50/50 border border-red-50/20">
                <div className="text-[10px] text-red-600 uppercase tracking-wider">Custo dos materiais</div>
                <div className="text-lg font-bold text-red-700">{formatSilver(materialCost.total)}</div>
              </div>
              <div className="p-3 rounded bg-blue-50/50 border border-blue-50/20">
                <div className="text-[10px] text-blue-600 uppercase tracking-wider">Lucro líquido</div>
                <div className="text-lg font-bold text-blue-700">
                  <ProfitText value={netProfit ?? revenue.profit} />
                </div>
                <div className="text-[10px] text-muted-foreground mt-1">
                  {focusBonus > 0 && (
                    <>
                      Inclui {formatSilver(focusSavings(focusBonus, materialCost.total))} de economia de foco
                    </>
                  )}
                </div>
              </div>
              <div className="p-3 rounded bg-yellow-50/50 border border-yellow-50/20">
                <div className="text-[10px] text-yellow-600 uppercase tracking-wider">Margem</div>
                <div className="text-lg font-bold text-yellow-700">
                  {marginValue(revenue)?.toFixed(0)}%
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Detalhes dos materiais */}
        {showDetails && materialCost.details.length > 0 && (
          <div className="rounded-lg border border-border p-3 mt-4">
            <h3 className="text-sm font-semibold mb-3">Detalhe dos materiais</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Material</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-muted-foreground">Qtd.</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Preço unit.</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-muted-foreground">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {materialCost.details.map((d) => (
                    <tr key={d.itemName} className="border-b border-border/50">
                      <td className="px-3 py-2 text-sm">{d.itemName}</td>
                      <td className="px-3 py-2 text-center text-sm">{d.qty}</td>
                      <td className="px-3 py-2 text-right text-sm">{formatSilver(d.unitPrice)}</td>
                      <td className="px-3 py-2 text-right text-sm font-medium">{formatSilver(d.totalPrice)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold">
                    <td className="px-3 py-2 text-sm">Total</td>
                    <td className="px-3 py-2 text-center text-sm"></td>
                    <td className="px-3 py-2 text-right text-sm"></td>
                    <td className="px-3 py-2 text-right text-sm">{formatSilver(materialCost.total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function marginValue(revenue: { profit: number; totalCost?: number }): number | null {
  if (!revenue.totalCost || revenue.totalCost <= 0) return null;
  return (revenue.profit / revenue.totalCost) * 100;
}

function focusSavings(percent: number, totalCost: number): number {
  return totalCost * (percent / 100);
}
