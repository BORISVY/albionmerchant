import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/integrations/supabase/types';

type MarketData = { cities: Tables<'cities'>[]; items: Tables<'items'>[]; prices: Tables<'prices'>[]; orders: Tables<'orders'>[]; settings: Tables<'settings'> | null };
export const readMarket = createServerFn({ method: 'GET' }).handler(async (): Promise<MarketData> => {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('O serviço de dados não está disponível.');
  const client = createClient<Database, 'public'>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } },
  });
  async function allItems() {
    const rows: Database['public']['Tables']['items']['Row'][] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await client.from('items').select('*').order('id').range(offset, offset + 999);
      if (result.error) return { data: null, error: result.error };
      rows.push(...result.data);
      if (result.data.length < 1000) return { data: rows, error: null };
    }
  }
  async function allPrices() {
    const rows: Database['public']['Tables']['prices']['Row'][] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await client.from('prices').select('*').order('updated_at', { ascending: false }).order('id').range(offset, offset + 999);
      if (result.error) return { data: null, error: result.error };
      rows.push(...result.data);
      if (result.data.length < 1000) return { data: rows, error: null };
    }
  }
  async function allOrders() {
    const rows: Database['public']['Tables']['orders']['Row'][] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await client.from('orders').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
      if (result.error) return { data: null, error: result.error };
      rows.push(...result.data);
      if (result.data.length < 1000) return { data: rows, error: null };
    }
  }
  const [cities, items, prices, orders, settings] = await Promise.all([
    client.from('cities').select('*').order('sort_order'),
    allItems(),
    allPrices(),
    allOrders(),
    client.from('settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  if ([cities, items, prices, orders, settings].some(r => r.error)) throw new Error('Não foi possível carregar os dados do mercado. Tente novamente.');
  return { cities: cities.data ?? [], items: items.data ?? [], prices: prices.data ?? [], orders: orders.data ?? [], settings: settings.data };
});
