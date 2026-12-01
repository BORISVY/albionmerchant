import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export const readMarket = createServerFn({ method: 'GET' }).handler(async () => {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('O serviço de dados não está disponível.');
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } },
  });
  const [cities, items, prices, orders, settings] = await Promise.all([
    client.from('cities').select('*').order('sort_order'),
    client.from('items').select('*').order('tier').order('enchant').limit(1000),
    client.from('prices').select('*').order('updated_at', { ascending: false }).limit(1000),
    client.from('orders').select('*').order('created_at', { ascending: false }).limit(1000),
    client.from('settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  if ([cities, items, prices, orders, settings].some(r => r.error)) throw new Error('Não foi possível carregar os dados do mercado. Tente novamente.');
  return { cities: cities.data ?? [], items: items.data ?? [], prices: prices.data ?? [], orders: orders.data ?? [], settings: settings.data };
});
