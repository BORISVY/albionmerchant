import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { readMarket, readMarketHistory, seedFullCatalog, syncPricesBatch } from "./market.functions";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import type { PriceSyncProgress } from "./albion-api";
import { readActor } from "./actor";

export type City = Tables<"cities">;
export type Item = Tables<"items">;
export type Price = Tables<"prices">;
export type Order = Tables<"orders">;
export type Settings = Tables<"settings">;
export type PriceHistory = Tables<"price_history">;
export type Build = Tables<"builds">;

// Otimização: usar useQuery em vez de useSuspenseQuery para não bloquear o carregamento inicial
// staleTime: 5 min - dados ficam frescos por 5 minutos
// gcTime: 10 min - dados ficam em cache por 10 minutos mesmo sem uso
export const appQueryOptions = queryOptions({ 
  queryKey: ["market"], 
  queryFn: () => readMarket(), 
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
  refetchOnWindowFocus: false,
});
export function useMarket() { return useQuery(appQueryOptions); }

// Hook combinado otimizado - carrega dados de forma independente sem bloquear a página
export function useMarketFast() {
  const cities = useCities();
  const items = useItems();
  const prices = usePrices();
  const orders = useOrders();
  const settings = useSettings();
  
  return {
    data: {
      items: items.data ?? [],
      cities: cities.data ?? [],
      prices: prices.data ?? [],
      orders: orders.data ?? [],
      settings: settings.data ?? null,
    },
  };
}

// Queries separadas para evitar recarregar tudo quando um dado muda
export const citiesQueryOptions = queryOptions({
  queryKey: ["cities"],
  queryFn: async () => {
    const { data, error } = await supabase.from("cities").select("*").order("sort_order");
    if (error) throw error;
    return data ?? [];
  },
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
  refetchOnWindowFocus: false,
});
export function useCities() { return useQuery(citiesQueryOptions); }

export const itemsQueryOptions = queryOptions({
  queryKey: ["items"],
  queryFn: async () => {
    const allItems: any[] = [];
    let offset = 0;
    const limit = 1000;
    while (true) {
      const { data, error } = await supabase.from("items").select("*").order("id").range(offset, offset + limit - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allItems.push(...data);
      offset += limit;
    }
    return allItems;
  },
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
  refetchOnWindowFocus: false,
});
export function useItems() { return useQuery(itemsQueryOptions); }

export const pricesQueryOptions = queryOptions({
  queryKey: ["prices_recent"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("prices")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(5000);
    if (error) throw error;
    return data ?? [];
  },
  staleTime: 60 * 1000,
  gcTime: 5 * 60 * 1000,
  refetchOnWindowFocus: false,
});
export function usePrices(filter?: { itemId?: number; cityId?: number }) {
  const { data } = useQuery(pricesQueryOptions);
  return {
    data: (data ?? []).filter(p => (!filter?.itemId || p.item_id === filter.itemId) && (!filter?.cityId || p.city_id === filter.cityId)),
  };
}

export function usePriceHistory(itemId?: number, cityId?: number, quality?: number) {
  return useQuery({
    queryKey: ["price_history", itemId, cityId, quality],
    enabled: !!itemId && !!cityId && !!quality,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!itemId || !cityId || !quality) return [];
      const { data, error } = await supabase
        .from("price_history")
        .select("*")
        .eq("item_id", itemId)
        .eq("city_id", cityId)
        .eq("quality", quality)
        .order("ts")
        .limit(2000);
      if (error) throw error;
      return data;
    },
  });
}

export const ordersQueryOptions = queryOptions({
  queryKey: ["orders_recent"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return data ?? [];
  },
  staleTime: 30 * 1000, // 30s - ordens mudam ativamente
  gcTime: 5 * 60 * 1000, // 5 min - manter em cache
  refetchOnWindowFocus: false,
});
export function useOrders() { return useQuery(ordersQueryOptions); }

export const settingsQueryOptions = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data;
  },
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000, // 10 min - manter em cache
  refetchOnWindowFocus: false,
});
export function useSettings() { return useQuery(settingsQueryOptions); }

function useInvalidate(keys: string[]) {
  const qc = useQueryClient();
  return () => {
    // Invalida queries individuais em vez de recarregar tudo via ["market"]
    keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    // Também invalida o market para compatibilidade com useMarket()
    qc.invalidateQueries({ queryKey: ["market"] });
  };
}

type DbError = { code?: string; message: string } | null;
type ActorField = "created_by" | "updated_by";

// A migration que cria as colunas de autoria pode ainda não ter sido aplicada.
// Na primeira falha por coluna inexistente passamos a gravar sem autoria.
let attributionSupported = true;

function actorFields(keys: ActorField[]): Record<string, string> {
  const name = readActor();
  if (!attributionSupported || !name) return {};
  return Object.fromEntries(keys.map((key) => [key, name]));
}

async function withAttribution<T extends Record<string, unknown>>(
  payload: T,
  keys: ActorField[],
  run: (value: Record<string, unknown>) => Promise<{ error: DbError }>,
): Promise<void> {
  const extra = actorFields(keys);
  let { error } = await run({ ...payload, ...extra });
  if (error?.code === "42703" && Object.keys(extra).length) {
    attributionSupported = false;
    ({ error } = await run(payload));
  }
  if (error) throw error;
}

export function useUpsertPrice() {
  const inv = useInvalidate(["prices_recent", "price_history"]);
  return useMutation({
    mutationFn: (p: TablesInsert<"prices">) => withAttribution(p, ["updated_by"], async (value) => {
      const { error } = await supabase
        .from("prices")
        .upsert(value as TablesInsert<"prices">, { onConflict: "item_id,city_id,quality" });
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useUpsertItem() {
  const inv = useInvalidate(["items"]);
  return useMutation({
    mutationFn: (i: TablesInsert<"items">) => withAttribution(i, ["updated_by"], async (value) => {
      const { error } = await supabase.from("items").upsert(value as TablesInsert<"items">, { onConflict: "unique_name" });
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useBulkUpsertItems() {
  const inv = useInvalidate(["items"]);
  return useMutation({
    mutationFn: async (rows: TablesInsert<"items">[]) => {
      const chunk = 500;
      for (let i = 0; i < rows.length; i += chunk) {
        const { error } = await supabase
          .from("items")
          .upsert(rows.slice(i, i + chunk), { onConflict: "unique_name", ignoreDuplicates: true });
        if (error) throw error;
      }
      return rows.length;
    },
    onSuccess: inv,
  });
}

export function useSeedCatalog() {
  const inv = useInvalidate(["items"]);
  return useMutation({
    mutationFn: () => {
      const actor = readActor();
      return seedFullCatalog({ data: actor ? { actor } : {} });
    },
    onSuccess: inv,
  });
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const SYNC_BATCH = 150;

export function useSyncPrices() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ qualities, totalItems, onProgress }: {
      qualities?: number[];
      totalItems?: number;
      onProgress?: (progress: PriceSyncProgress) => void;
    }) => {
      let offset = 0;
      let total = Math.max(0, totalItems ?? 0);
      let quoted = 0;
      let saved = 0;
      let failed = 0;
      let requests = 0;
      let rateLimitRetries = 0;
      let degraded = false;
      let lastError: string | null = null;

      for (;;) {
        const actor = readActor();
        let result;
        try {
          result = await syncPricesBatch({
            data: {
              offset,
              limit: SYNC_BATCH,
              ...(qualities ? { qualities } : {}),
              ...(actor ? { actor } : {}),
            },
          });
        } catch (error) {
          // Um lote com problema nunca interrompe a sincronização: registra e segue.
          requests += 1;
          failed += SYNC_BATCH;
          lastError = error instanceof Error ? error.message : "Falha inesperada na sincronização.";
          offset += SYNC_BATCH;
          onProgress?.({ processed: offset, total, quoted, saved, failed, requests, lastError });
          if (!total || offset >= total) break;
          await wait(1600);
          continue;
        }

        if (result.rateLimited) {
          rateLimitRetries += 1;
          if (rateLimitRetries > 5) throw new Error("A API continua limitando as requisições. Aguarde alguns minutos e tente novamente.");
          await wait(result.retryAfterSeconds * 1000);
          continue;
        }

        rateLimitRetries = 0;
        requests += 1;
        total = result.total;
        quoted += result.quoted;
        saved += result.saved;
        failed += result.failed;
        degraded = degraded || result.degraded;
        if (result.lastError) lastError = result.lastError;
        offset = result.nextOffset;
        onProgress?.({ processed: offset, total, quoted, saved, failed, requests, lastError });

        if (result.done) break;
        if (result.processed === 0) break;
        await wait(1100);
      }

      return { total, quoted, saved, failed, requests, degraded, lastError };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prices_recent"] });
      qc.invalidateQueries({ queryKey: ["price_history"] });
    },
  });
}

export function useMarketHistory(params: {
  uniqueName?: string | undefined;
  location?: string | undefined;
  quality?: number | undefined;
  days?: number;
  server?: string | undefined;
}) {
  const { uniqueName, location, quality, days = 30, server } = params;
  return useQuery({
    queryKey: ["market_history", uniqueName, location, quality, days, server],
    enabled: Boolean(uniqueName && location && quality),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!uniqueName || !location || !quality) return null;
      return readMarketHistory({
        data: {
          uniqueName,
          location,
          quality,
          days,
          ...(server ? { server } : {}),
        },
      });
    },
  });
}

export function useCreateOrder() {
  const inv = useInvalidate(["orders_recent"]);
  return useMutation({
    mutationFn: (o: TablesInsert<"orders">) => withAttribution(o, ["created_by", "updated_by"], async (value) => {
      const { error } = await supabase.from("orders").insert(value as TablesInsert<"orders">);
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useUpdateOrder() {
  const inv = useInvalidate(["orders_recent"]);
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"orders"> }) =>
      withAttribution({ ...patch, id }, ["updated_by"], async ({ id: orderId, ...value }) => {
        const { error } = await supabase.from("orders").update(value as TablesUpdate<"orders">).eq("id", orderId as string);
        return { error };
      }),
    onSuccess: inv,
  });
}

export function useDeleteOrder() {
  const inv = useInvalidate(["orders_recent"]);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("orders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

export function useUpdateSettings() {
  const inv = useInvalidate(["settings"]);
  return useMutation({
    mutationFn: (patch: TablesUpdate<"settings">) => withAttribution(patch, ["updated_by"], async (value) => {
      const { error } = await supabase.from("settings").upsert({ id: 1, ...(value as TablesUpdate<"settings">) });
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useUpdateCity() {
  const inv = useInvalidate(["cities"]);
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: TablesUpdate<"cities"> }) =>
      withAttribution({ ...patch, id }, ["updated_by"], async ({ id: cityId, ...value }) => {
        const { error } = await supabase.from("cities").update(value as TablesUpdate<"cities">).eq("id", cityId as number);
        return { error };
      }),
    onSuccess: inv,
  });
}

export function useBuilds() {
  return useQuery({
    queryKey: ["builds"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("builds")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000, // 5 min - manter em cache
    refetchOnWindowFocus: false,
  });
}

export function useCreateBuild() {
  const inv = useInvalidate(["builds"]);
  return useMutation({
    mutationFn: (build: TablesInsert<"builds">) => withAttribution(build, ["created_by", "updated_by"], async (value) => {
      const { error } = await supabase.from("builds").insert(value as TablesInsert<"builds">);
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useUpdateBuild() {
  const inv = useInvalidate(["builds"]);
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"builds"> }) =>
      withAttribution({ ...patch, id }, ["updated_by"], async ({ id: buildId, ...value }) => {
        const { error } = await supabase.from("builds").update(value as TablesUpdate<"builds">).eq("id", buildId as string);
        return { error };
      }),
    onSuccess: inv,
  });
}

export function useDeleteBuild() {
  const inv = useInvalidate(["builds"]);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("builds").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

// ---------- Alertas de preço ----------

export type PriceAlert = Tables<"price_alerts">;

export const priceAlertsQueryOptions = queryOptions({
  queryKey: ["price_alerts"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("price_alerts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
  staleTime: 30 * 1000, // 30s
  gcTime: 5 * 60 * 1000, // 5 min - manter em cache
  refetchOnWindowFocus: false,
});
export function usePriceAlerts() { return useQuery(priceAlertsQueryOptions); }

export function useCreatePriceAlert() {
  const inv = useInvalidate(["price_alerts"]);
  return useMutation({
    mutationFn: (alert: TablesInsert<"price_alerts">) => withAttribution(alert, ["created_by"], async (value) => {
      const { error } = await supabase.from("price_alerts").insert(value as TablesInsert<"price_alerts">);
      return { error };
    }),
    onSuccess: inv,
  });
}

export function useUpdatePriceAlert() {
  const inv = useInvalidate(["price_alerts"]);
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"price_alerts"> }) =>
      withAttribution({ ...patch, id }, ["updated_by"], async ({ id: alertId, ...value }) => {
        const { error } = await supabase.from("price_alerts").update(value as TablesUpdate<"price_alerts">).eq("id", alertId as string);
        return { error };
      }),
    onSuccess: inv,
  });
}

export function useDeletePriceAlert() {
  const inv = useInvalidate(["price_alerts"]);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("price_alerts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

// Verifica alertas ativos contra preços atuais (chamar periodicamente ou ao carregar)
export function useCheckPriceAlerts() {
  const alerts = usePriceAlerts();
  const prices = usePrices();

  return useMemo(() => {
    if (!alerts.data || !prices.data) return [];
    const triggered: PriceAlert[] = [];
    for (const alert of alerts.data) {
      if (!alert.is_active) continue;
      const price = prices.data.find(p =>
        p.item_id === alert.item_id &&
        p.city_id === alert.city_id &&
        p.quality === alert.quality
      );
      if (alert.alert_type === "buy_below" && price?.buy_price != null && price.buy_price <= alert.target_price) {
        triggered.push(alert);
      } else if (alert.alert_type === "sell_above" && price?.sell_price != null && price.sell_price >= alert.target_price) {
        triggered.push(alert);
      }
    }
    return triggered;
  }, [alerts.data, prices.data]);
}

// ---------- Favoritos ----------

export const favoriteItemsQueryOptions = queryOptions({
  queryKey: ["favorite_items"],
  queryFn: async () => {
    const { data, error } = await supabase.from("item_favorites").select("*");
    if (error) throw error;
    return data ?? [];
  },
  staleTime: 2 * 60 * 1000,
  gcTime: 5 * 60 * 1000,
  refetchOnWindowFocus: false,
});
export function useFavoriteItems() { return useQuery(favoriteItemsQueryOptions); }

export function useToggleFavorite() {
  const inv = useInvalidate(["price_alerts"]);
  return useMutation({
    mutationFn: async ({ itemId, userName }: { itemId: number; userName: string }) => {
      // Verifica se já existe
      const { data: existing } = await supabase
        .from("item_favorites")
        .select("id")
        .eq("item_id", itemId)
        .eq("user_name", userName)
        .single();
      
      if (existing) {
        // Remove o favorito
        const { error } = await supabase.from("item_favorites").delete().eq("id", existing.id);
        return { error, removed: true };
      } else {
        // Adiciona o favorito
        const { error } = await supabase.from("item_favorites").insert({
          item_id: itemId,
          user_name: userName,
        });
        return { error, removed: false };
      }
    },
  });
}

export function useDeleteFavorite() {
  const inv = useInvalidate(["price_alerts"]);
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const { error } = await supabase.from("item_favorites").delete().eq("id", id);
      return { error };
    },
    onSuccess: inv,
  });
}
