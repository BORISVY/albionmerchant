import { createServerFn } from "@tanstack/react-start";
import { dataClient } from "./market.functions";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { simpleTrade, type SimpleTradeInput } from "./formulas";

type CityRow = Tables<"cities">;
type PriceRow = Tables<"prices">;
type ItemRow = Tables<"items">;
type SettingsRow = Tables<"settings">;

export type RecommenderFilters = {
  qualities: number[];
  minProfit: number;
  minMargin: number;
  maxCapital: number;
  categories: string[] | undefined;
  tiers: number[] | undefined;
  excludeBlackMarketBuy: boolean;
  excludeDangerous: boolean;
  limit: number;
};

export type Opportunity = {
  itemId: number;
  itemUniqueName: string;
  itemNamePt: string;
  itemCategory: string;
  itemTier: number;
  itemEnchant: number;
  itemPower: number | null;
  quality: number;
  buyCityId: number;
  buyCityCode: string;
  buyCityName: string;
  buyPrice: number;
  sellCityId: number;
  sellCityCode: string;
  sellCityName: string;
  sellPrice: number;
  volume: number | null;
  qty: number;
  totalCost: number;
  netRevenue: number;
  profit: number;
  margin: number;
  profitPerUnit: number;
  buyIsBlackMarket: boolean;
  sellIsBlackMarket: boolean;
  buyIsDangerous: boolean;
  sellIsDangerous: boolean;
  transportRisk: "safe" | "moderate" | "dangerous";
  setupBuy: number;
  setupSell: number;
  taxRate: number;
  transportCost: number;
};

type ScanInput = {
  filters: RecommenderFilters;
  actor?: string;
};

const TRANSPORT_COST_PER_UNIT = {
  safe: 50,
  moderate: 200,
  dangerous: 500,
} as const;

const SETUP_FEE_DEFAULT = {
  normal: 1000,
  blackMarket: 0,
} as const;

function transportRiskLevel(buy: CityRow, sell: CityRow): "safe" | "moderate" | "dangerous" {
  if (buy.is_dangerous || sell.is_dangerous) return "dangerous";
  if (buy.is_black_market || sell.is_black_market) return "moderate";
  return "safe";
}

function estimateTransportCost(risk: "safe" | "moderate" | "dangerous", qty: number) {
  return TRANSPORT_COST_PER_UNIT[risk] * qty;
}

function estimateSetupFee(city: CityRow, isBuy: boolean) {
  if (city.is_black_market) return SETUP_FEE_DEFAULT.blackMarket;
  return SETUP_FEE_DEFAULT.normal;
}

export const scanOpportunities = createServerFn({ method: "POST" })
  .validator((input: ScanInput) => input)
  .handler(async ({ data }): Promise<Opportunity[]> => {
    const client = dataClient();
    const { filters, actor } = data;

    const settingsResult = await client.from("settings").select("*").eq("id", 1).maybeSingle();
    if (settingsResult.error || !settingsResult.data) throw new Error("Configurações não encontradas.");
    const settings = settingsResult.data as SettingsRow;

    const qualities = (filters.qualities?.length ? filters.qualities : [1]).filter(
      (q): q is number => Number.isInteger(q) && q >= 1 && q <= 5
    );
    const minProfit = Math.max(0, filters.minProfit ?? 0);
    const minMargin = Math.max(0, filters.minMargin ?? 0);
    const maxCapital = Math.max(0, filters.maxCapital ?? settings.capital_disponivel ?? 1_000_000);
    const limit = Math.min(500, Math.max(1, filters.limit ?? 100));
    const excludeBlackMarketBuy = filters.excludeBlackMarketBuy ?? true;
    const excludeDangerous = filters.excludeDangerous ?? false;
    const categoryFilter = filters.categories?.length ? new Set(filters.categories) : null;
    const tierFilter = filters.tiers?.length ? new Set(filters.tiers) : null;

    const premium = settings.premium === true;
    const taxRate = premium ? 0.04 : 0.08;

    const citiesResult = await client.from("cities").select("*").order("sort_order");
    if (citiesResult.error) throw new Error("Falha ao ler cidades.");
    const cities = citiesResult.data as CityRow[];
    const cityById = new Map(cities.map((c) => [c.id, c]));

    const itemsResult = await client.from("items").select("*");
    if (itemsResult.error) throw new Error("Falha ao ler catálogo.");
    let items = itemsResult.data as ItemRow[];

    if (categoryFilter) items = items.filter((i) => categoryFilter.has(i.category ?? ""));
    if (tierFilter) items = items.filter((i) => tierFilter.has(i.tier ?? 0));
    if (items.length === 0) return [];

    const pricesResult = await client
      .from("prices")
      .select("*")
      .in("quality", qualities)
      .not("buy_price", "is", null);
    if (pricesResult.error) throw new Error("Falha ao ler preços.");
    const prices = pricesResult.data as PriceRow[];

    const buyPricesByItemCity = new Map<string, PriceRow[]>();
    for (const p of prices) {
      if (p.buy_price == null || p.buy_price <= 0) continue;
      const key = `${p.item_id}:${p.city_id}:${p.quality}`;
      const arr = buyPricesByItemCity.get(key);
      if (arr) arr.push(p);
      else buyPricesByItemCity.set(key, [p]);
    }

    const sellPricesByItemCity = new Map<string, PriceRow[]>();
    for (const p of prices) {
      if (p.sell_price == null || p.sell_price <= 0) continue;
      const key = `${p.item_id}:${p.city_id}:${p.quality}`;
      const arr = sellPricesByItemCity.get(key);
      if (arr) arr.push(p);
      else sellPricesByItemCity.set(key, [p]);
    }

    const opportunities: Opportunity[] = [];

    for (const item of items) {
      for (const quality of qualities) {
        const buyEntries: { price: PriceRow; city: CityRow }[] = [];
        const sellEntries: { price: PriceRow; city: CityRow }[] = [];

        for (const city of cities) {
          const buyKey = `${item.id}:${city.id}:${quality}`;
          const buyList = buyPricesByItemCity.get(buyKey);
          if (buyList) {
            const bestBuy = buyList.reduce((best, p) => (p.buy_price! < best.buy_price! ? p : best));
            buyEntries.push({ price: bestBuy, city });
          }

          const sellKey = `${item.id}:${city.id}:${quality}`;
          const sellList = sellPricesByItemCity.get(sellKey);
          if (sellList) {
            const bestSell = sellList.reduce((best, p) => (p.sell_price! > best.sell_price! ? p : best));
            sellEntries.push({ price: bestSell, city });
          }
        }

        if (!buyEntries.length || !sellEntries.length) continue;

        for (const buyEntry of buyEntries) {
          const buyCity = buyEntry.city;
          if (excludeBlackMarketBuy && buyCity.is_black_market) continue;

          for (const sellEntry of sellEntries) {
            const sellCity = sellEntry.city;
            if (buyCity.id === sellCity.id) continue;

            if (excludeDangerous && (buyCity.is_dangerous || sellCity.is_dangerous)) continue;

            const risk = transportRiskLevel(buyCity, sellCity);

            const maxQtyByCapital = Math.floor(maxCapital / (buyEntry.price.buy_price! + 1));
            if (maxQtyByCapital <= 0) continue;

            const qty = Math.min(maxQtyByCapital, 1000);

            const setupBuy = estimateSetupFee(buyCity, true);
            const setupSell = estimateSetupFee(sellCity, false);
            const transportCost = estimateTransportCost(risk, qty);

            const input: SimpleTradeInput = {
              buyPrice: buyEntry.price.buy_price!,
              sellPrice: sellEntry.price.sell_price!,
              qty,
              buySetupFee: setupBuy,
              sellSetupFee: setupSell,
              sellTaxRate: sellCity.is_black_market ? 0 : taxRate,
              transportCost,
            };

            const result = simpleTrade(input);

            if (result.profit < minProfit) continue;
            if (result.margin < minMargin) continue;
            if (result.totalCost > maxCapital) continue;

            opportunities.push({
              itemId: item.id,
              itemUniqueName: item.unique_name,
              itemNamePt: item.name_pt,
              itemCategory: item.category ?? "",
              itemTier: item.tier ?? 0,
              itemEnchant: item.enchant ?? 0,
              itemPower: item.item_power,
              quality,
              buyCityId: buyCity.id,
              buyCityCode: buyCity.code,
              buyCityName: buyCity.name_pt,
              buyPrice: buyEntry.price.buy_price!,
              sellCityId: sellCity.id,
              sellCityCode: sellCity.code,
              sellCityName: sellCity.name_pt,
              sellPrice: sellEntry.price.sell_price!,
              volume: sellEntry.price.volume ?? null,
              qty,
              totalCost: result.totalCost,
              netRevenue: result.netRevenue,
              profit: result.profit,
              margin: result.margin,
              profitPerUnit: result.profitPerUnit,
              buyIsBlackMarket: buyCity.is_black_market,
              sellIsBlackMarket: sellCity.is_black_market,
              buyIsDangerous: buyCity.is_dangerous,
              sellIsDangerous: sellCity.is_dangerous,
              transportRisk: risk,
              setupBuy,
              setupSell,
              taxRate: sellCity.is_black_market ? 0 : taxRate,
              transportCost,
            });
          }
        }
      }
    }

    opportunities.sort((a, b) => b.profit - a.profit);

    return opportunities.slice(0, limit);
  });

/**
 * Busca a melhor oportunidade de arbitragem do dia ("Oportunidade do Dia").
 * Usa capital padrão de 100.000 prata, qualidades 1-5, exclui Black Market na compra
 * e zonas perigosas. Retorna a melhor oportunidade com maior lucro absoluto.
 */
export const scanTopOpportunity = createServerFn({ method: 'POST' })
  .validator((input: { actor?: string } | undefined) => input ?? {})
  .handler(async ({ data }): Promise<Opportunity | null> => {
    const filters: RecommenderFilters = {
      qualities: [1, 2, 3, 4, 5],
      minProfit: 0,
      minMargin: 0,
      maxCapital: 100_000,
      categories: undefined,
      tiers: undefined,
      excludeBlackMarketBuy: true,
      excludeDangerous: true,
      limit: 100,
    };

    const results = await scanOpportunities({ data: { filters } });
    return results[0] ?? null;
  });

export type { RecommenderFilters as RecommenderFiltersInput };