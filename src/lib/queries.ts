import { useMutation, useQuery, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { readMarket } from "./market.functions";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type City = Tables<"cities">;
export type Item = Tables<"items">;
export type Price = Tables<"prices">;
export type Order = Tables<"orders">;
export type Settings = Tables<"settings">;
export type PriceHistory = Tables<"price_history">;

export const appQueryOptions = queryOptions({ queryKey: ["market"], queryFn: () => readMarket(), staleTime: 30000 });
export function useMarket() { return useSuspenseQuery(appQueryOptions); }
export function useCities() { const { data } = useMarket(); return { data: data.cities }; }
export function useItems() { const { data } = useMarket(); return { data: data.items }; }
export function usePrices(filter?: { itemId?: number; cityId?: number }) {
 const { data } = useMarket();
 return { data: data.prices.filter(p => (!filter?.itemId || p.item_id === filter.itemId) && (!filter?.cityId || p.city_id === filter.cityId)) };
}

export function usePriceHistory(itemId?: number, cityId?: number, quality?: number) {
  return useQuery({
    queryKey: ["price_history", itemId, cityId, quality],
    enabled: !!itemId && !!cityId && !!quality,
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

export function useOrders() { const { data } = useMarket(); return { data: data.orders }; }
export function useSettings() { const { data } = useMarket(); return { data: data.settings }; }

function useInvalidate(keys: string[]) {
  const qc = useQueryClient();
  return () => { qc.invalidateQueries({ queryKey: ["market"] }); keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })); };
}

export function useUpsertPrice() {
  const inv = useInvalidate(["prices", "price_history"]);
  return useMutation({
    mutationFn: async (p: TablesInsert<"prices">) => {
      const { error } = await supabase
        .from("prices")
        .upsert(p, { onConflict: "item_id,city_id,quality" });
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

export function useUpsertItem() {
  const inv = useInvalidate(["items"]);
  return useMutation({
    mutationFn: async (i: TablesInsert<"items">) => {
      const { error } = await supabase.from("items").upsert(i, { onConflict: "unique_name" });
      if (error) throw error;
    },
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

export function useCreateOrder() {
  const inv = useInvalidate(["orders"]);
  return useMutation({
    mutationFn: async (o: TablesInsert<"orders">) => {
      const { error } = await supabase.from("orders").insert(o);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

export function useUpdateOrder() {
  const inv = useInvalidate(["orders"]);
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TablesUpdate<"orders"> }) => {
      const { error } = await supabase.from("orders").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

export function useDeleteOrder() {
  const inv = useInvalidate(["orders"]);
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
    mutationFn: async (patch: TablesUpdate<"settings">) => {
      const { error } = await supabase.from("settings").upsert({ id: 1, ...patch });
      if (error) throw error;
    },
    onSuccess: inv,
  });
}

export function useUpdateCity() {
  const inv = useInvalidate(["cities"]);
  return useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: TablesUpdate<"cities"> }) => {
      const { error } = await supabase.from("cities").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: inv,
  });
}
