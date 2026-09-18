import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type City = Tables<"cities">;
export type Item = Tables<"items">;
export type Price = Tables<"prices">;
export type Order = Tables<"orders">;
export type Settings = Tables<"settings">;
export type PriceHistory = Tables<"price_history">;

export function useCities() {
  return useQuery({
    queryKey: ["cities"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cities").select("*").order("sort_order");
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useItems() {
  return useQuery({
    queryKey: ["items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .order("category")
        .order("tier")
        .order("enchant")
        .order("name_pt")
        .limit(5000);
      if (error) throw error;
      return data;
    },
    staleTime: 60 * 1000,
  });
}

export function usePrices(filter?: { itemId?: number; cityId?: number }) {
  return useQuery({
    queryKey: ["prices", filter ?? {}],
    queryFn: async () => {
      let q = supabase.from("prices").select("*").order("updated_at", { ascending: false }).limit(5000);
      if (filter?.itemId) q = q.eq("item_id", filter.itemId);
      if (filter?.cityId) q = q.eq("city_id", filter.cityId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
}

export function usePriceHistory(itemId?: number, cityId?: number, quality?: number) {
  return useQuery({
    queryKey: ["price_history", itemId, cityId, quality],
    enabled: !!itemId && !!cityId && !!quality,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("price_history")
        .select("*")
        .eq("item_id", itemId!)
        .eq("city_id", cityId!)
        .eq("quality", quality!)
        .order("ts")
        .limit(2000);
      if (error) throw error;
      return data;
    },
  });
}

export function useOrders() {
  return useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

function useInvalidate(keys: string[]) {
  const qc = useQueryClient();
  return () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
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
