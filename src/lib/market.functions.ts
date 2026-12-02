import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import type { Database, Tables, TablesInsert } from '@/integrations/supabase/types';
import { iconUrl } from './albion';
import { AODP_LOCATIONS, aodpHost, normalizeServer, type AlbionServer, type RemoteHistoryPoint } from './albion-api';

type MarketData = { cities: Tables<'cities'>[]; items: Tables<'items'>[]; prices: Tables<'prices'>[]; orders: Tables<'orders'>[]; settings: Tables<'settings'> | null };

export function dataClient() {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('O serviço de dados não está disponível.');
  return createClient<Database, 'public'>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export const readMarket = createServerFn({ method: 'GET' }).handler(async (): Promise<MarketData> => {
  const client = dataClient();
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

type CatalogRow = {
  unique_name: string;
  name_pt: string;
  category: string;
  tier: number;
  enchant: number;
  item_power: number | null;
  weight: number | null;
  max_quality: number | null;
  shop_category: string | null;
  shop_subcategory: string | null;
  slot_type: string | null;
  crafting_category: string | null;
};

type CatalogInsert = CatalogRow & { icon_url: string; updated_by?: string | null };
type CatalogBaseInsert = Pick<CatalogRow, 'unique_name' | 'name_pt' | 'category' | 'tier' | 'enchant'> & { icon_url: string; updated_by?: string | null };

type SeedInput = { actor?: string };

/**
 * Importa o catálogo completo de forma idempotente.
 * Se a migration ainda não foi aplicada, importa ao menos os campos que já existem
 * e ignora o encantamento .4, que o banco antigo rejeita.
 */
export const seedFullCatalog = createServerFn({ method: 'POST' })
  .validator((input: SeedInput | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const client = dataClient();
    const raw = (await import('@/data/catalogo-completo.json?raw')).default;
    const catalog = JSON.parse(raw) as CatalogRow[];
    const actor = data.actor?.trim().slice(0, 40) || null;
    const chunkSize = 400;
    let saved = 0;
    let degraded = false;

    for (let index = 0; index < catalog.length; index += chunkSize) {
      let rows: CatalogInsert[] = catalog.slice(index, index + chunkSize).map((item) => ({
        ...item,
        ...(actor ? { updated_by: actor } : {}),
        icon_url: iconUrl(item.unique_name),
      }));

      let chunkSaved = rows.length;
      let { error } = await client.from('items').upsert(rows, { onConflict: 'unique_name' });
      if (error?.code === '42703') {
        // Sem a coluna de autoria: mantém as características e tenta novamente.
        rows = rows.map(({ updated_by: _updatedBy, ...rest }) => rest);
        chunkSaved = rows.length;
        ({ error } = await client.from('items').upsert(rows, { onConflict: 'unique_name' }));
      }
      if (error && (error.code === '42703' || error.code === '23514')) {
        degraded = true;
        const baseRows: CatalogBaseInsert[] = rows
          .filter((row) => row.enchant <= 3)
          .map(({ unique_name, name_pt, category, tier, enchant, icon_url }) => ({
            unique_name, name_pt, category, tier, enchant, icon_url,
          }));
        chunkSaved = baseRows.length;
        error = baseRows.length
          ? (await client.from('items').upsert(baseRows, { onConflict: 'unique_name' })).error
          : null;
      }
      if (error) throw new Error(`Falha ao importar o catálogo: ${error.message}`);
      saved += chunkSaved;
    }

    return { saved, total: catalog.length, degraded };
  });

type AodpPriceRow = {
  item_id: string;
  city: string;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string;
  buy_price_max: number;
  buy_price_max_date: string;
};

type SyncPricesInput = {
  offset?: number;
  limit?: number;
  qualities?: number[];
  server?: string;
  actor?: string;
};

type SyncPricesResult = {
  processed: number;
  total: number;
  quoted: number;
  saved: number;
  failed: number;
  nextOffset: number;
  done: boolean;
  rateLimited: boolean;
  retryAfterSeconds: number;
  degraded: boolean;
  lastError: string | null;
};

function aodpDate(value: string | null | undefined) {
  if (!value || value.startsWith('0001-01-01')) return null;
  const parsed = new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function buildPricesUrl(server: AlbionServer, ids: string[], locations: string[], qualities: number[]) {
  const encodedIds = ids.map((id) => encodeURIComponent(id)).join(',');
  const query = `locations=${encodeURIComponent(locations.join(','))}&qualities=${qualities.join(',')}`;
  return `${aodpHost(server)}/api/v2/stats/prices/${encodedIds}.json?${query}`;
}

type PriceUpsertState = { includeActor: boolean; includeSourceDate: boolean; degraded: boolean };
type PriceUpsertResult = { saved: number; failed: number; lastError: string | null };

/**
 * Salva cotações sem abortar o lote inteiro por causa de uma linha rejeitada.
 * Divide o lote apenas quando o banco recusa, isola as linhas problemáticas e
 * ignora colunas que ainda não existem no schema publicado.
 */
async function upsertPriceRows(
  client: ReturnType<typeof dataClient>,
  rows: TablesInsert<'prices'>[],
  state: PriceUpsertState,
  blackMarketCityIds: Set<number>,
): Promise<PriceUpsertResult> {
  if (!rows.length) return { saved: 0, failed: 0, lastError: null };

  const payload = rows.map((row) => {
    const next = { ...row };
    if (!state.includeActor) delete next.updated_by;
    if (!state.includeSourceDate) delete next.source_updated_at;
    return next;
  });

  const { error } = await client.from('prices').upsert(payload, { onConflict: 'item_id,city_id,quality' });
  if (!error) return { saved: payload.length, failed: 0, lastError: null };

  if (error.code === '42703') {
    if (state.includeActor && /updated_by/i.test(error.message)) {
      state.includeActor = false;
      return upsertPriceRows(client, rows, state, blackMarketCityIds);
    }
    if (state.includeSourceDate && /source_updated_at/i.test(error.message)) {
      state.includeSourceDate = false;
      state.degraded = true;
      return upsertPriceRows(client, rows, state, blackMarketCityIds);
    }
  }

  // Sem a correção do Black Market no banco, descartamos só as linhas do BM
  // e seguimos salvando as demais cidades.
  if (/black market/i.test(error.message)) {
    const allowed = rows.filter((row) => !blackMarketCityIds.has(row.city_id));
    const skipped = rows.length - allowed.length;
    if (!allowed.length) return { saved: 0, failed: skipped, lastError: error.message };
    const result = await upsertPriceRows(client, allowed, state, blackMarketCityIds);
    return { saved: result.saved, failed: result.failed + skipped, lastError: error.message };
  }

  if (rows.length <= 25) return { saved: 0, failed: rows.length, lastError: error.message };

  const middle = Math.ceil(rows.length / 2);
  const left = await upsertPriceRows(client, rows.slice(0, middle), state, blackMarketCityIds);
  const right = await upsertPriceRows(client, rows.slice(middle), state, blackMarketCityIds);
  return {
    saved: left.saved + right.saved,
    failed: left.failed + right.failed,
    lastError: right.lastError ?? left.lastError,
  };
}

export const syncPricesBatch = createServerFn({ method: 'POST' })
  .validator((input: SyncPricesInput) => input)
  .handler(async ({ data }): Promise<SyncPricesResult> => {
    const client = dataClient();
    const settingsResult = await client.from('settings').select('server, api_sync_enabled').eq('id', 1).maybeSingle();
    if (settingsResult.error) throw new Error('Não foi possível ler as configurações da API.');
    if (settingsResult.data?.api_sync_enabled === false) throw new Error('Ative a integração com a API em Configurações.');

    const actor = data.actor?.trim().slice(0, 40) || null;
    const server = normalizeServer(data.server ?? settingsResult.data?.server);
    const offset = Math.max(0, Math.trunc(data.offset ?? 0));
    const limit = Math.min(200, Math.max(1, Math.trunc(data.limit ?? 150)));
    const requestedQualities = (data.qualities?.length ? data.qualities : [1])
      .filter((quality): quality is number => Number.isInteger(quality) && quality >= 1 && quality <= 5);
    const qualities = [...new Set(requestedQualities)];
    if (!qualities.length) throw new Error('Selecione ao menos uma qualidade válida.');

    const countResult = await client.from('items').select('id', { count: 'exact', head: true });
    if (countResult.error) throw new Error('Não foi possível contar os itens do catálogo.');
    const total = countResult.count ?? 0;
    if (total === 0 || offset >= total) {
      return { processed: 0, total, quoted: 0, saved: 0, failed: 0, nextOffset: offset, done: true, rateLimited: false, retryAfterSeconds: 0, degraded: false, lastError: null };
    }

    const itemsResult = await client.from('items').select('id, unique_name').order('id').range(offset, Math.min(total - 1, offset + limit - 1));
    if (itemsResult.error) throw new Error('Não foi possível ler o catálogo.');
    const items = itemsResult.data;
    if (!items.length) {
      return { processed: 0, total, quoted: 0, saved: 0, failed: 0, nextOffset: offset, done: true, rateLimited: false, retryAfterSeconds: 0, degraded: false, lastError: null };
    }

    const cityResult = await client.from('cities').select('id, code, is_black_market');
    if (cityResult.error) throw new Error('Não foi possível ler as cidades.');
    const cityByName = new Map(cityResult.data.map((city) => [city.code, city.id]));
    const blackMarketCityIds = new Set(cityResult.data.filter((city) => city.is_black_market).map((city) => city.id));

    const baseUrl = buildPricesUrl(server, items.map((item) => item.unique_name), [...AODP_LOCATIONS], qualities);
    let usableItems = items;
    let url = baseUrl;
    while (url.length > 4000 && usableItems.length > 1) {
      usableItems = usableItems.slice(0, Math.max(1, Math.floor(usableItems.length * 0.85)));
      url = buildPricesUrl(server, usableItems.map((item) => item.unique_name), [...AODP_LOCATIONS], qualities);
    }

    const failedBatch = (message: string): SyncPricesResult => {
      const nextOffset = offset + usableItems.length;
      return {
        processed: usableItems.length,
        total,
        quoted: 0,
        saved: 0,
        failed: usableItems.length,
        nextOffset,
        done: nextOffset >= total,
        rateLimited: false,
        retryAfterSeconds: 0,
        degraded: false,
        lastError: message,
      };
    };

    let payload: AodpPriceRow[] = [];
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate, br',
          'User-Agent': 'AlbionMerchant/1.0 (+https://albionmerchant.lovable.app)',
        },
      });

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('RateLimit-Reset') ?? response.headers.get('Retry-After') ?? 60);
        return {
          processed: 0,
          total,
          quoted: 0,
          saved: 0,
          failed: 0,
          nextOffset: offset,
          done: false,
          rateLimited: true,
          retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(300, retryAfter) : 60,
          degraded: false,
          lastError: null,
        };
      }
      if (!response.ok) return failedBatch(`A API do Albion respondeu com erro ${response.status}.`);
      payload = await response.json() as AodpPriceRow[];
    } catch (error) {
      return failedBatch(error instanceof Error ? `Falha ao consultar a API: ${error.message}` : 'Falha ao consultar a API do Albion.');
    }

    const itemByName = new Map(usableItems.map((item) => [item.unique_name, item.id]));
    const quoteByKey = new Map<string, TablesInsert<'prices'>>();
    let quoted = 0;

    for (const row of payload) {
      const itemId = itemByName.get(row.item_id);
      const cityId = cityByName.get(row.city);
      if (!itemId || !cityId) continue;
      const quality = Number(row.quality);
      if (!Number.isInteger(quality) || quality < 1 || quality > 5) continue;

      // O Black Market só publica preço de compra. Nunca gravamos venda nele.
      const blackMarket = blackMarketCityIds.has(cityId);
      const sellPrice = !blackMarket && Number(row.sell_price_min) > 0 ? Number(row.sell_price_min) : null;
      const buyPrice = Number(row.buy_price_max) > 0 ? Number(row.buy_price_max) : null;
      if (sellPrice == null && buyPrice == null) continue;

      const dates = [sellPrice != null ? aodpDate(row.sell_price_min_date) : null, buyPrice != null ? aodpDate(row.buy_price_max_date) : null]
        .filter((date): date is string => Boolean(date))
        .sort();
      const sourceUpdatedAt = dates.length ? dates[dates.length - 1] : null;
      const key = `${itemId}:${cityId}:${quality}`;
      if (!quoteByKey.has(key)) quoted += 1;
      quoteByKey.set(key, {
        item_id: itemId,
        city_id: cityId,
        quality,
        sell_price: sellPrice,
        buy_price: buyPrice,
        source: 'api',
        source_updated_at: sourceUpdatedAt ?? null,
        ...(actor ? { updated_by: actor } : {}),
        volume: null,
      });
    }

    const rows = [...quoteByKey.values()];
    let saved = 0;
    let failed = 0;
    let lastError: string | null = null;
    const state: PriceUpsertState = { includeActor: Boolean(actor), includeSourceDate: true, degraded: false };

    for (let index = 0; index < rows.length; index += 400) {
      const result = await upsertPriceRows(client, rows.slice(index, index + 400), state, blackMarketCityIds);
      saved += result.saved;
      failed += result.failed;
      if (result.lastError) lastError = result.lastError;
    }

    const nextOffset = offset + usableItems.length;
    return {
      processed: usableItems.length,
      total,
      quoted,
      saved,
      failed,
      nextOffset,
      done: nextOffset >= total,
      rateLimited: false,
      retryAfterSeconds: 0,
      degraded: state.degraded,
      lastError,
    };
  });

type HistoryInput = {
  uniqueName: string;
  location: string;
  quality: number;
  days?: number;
  server?: string;
};

type HistoryResult = {
  points: RemoteHistoryPoint[];
  server: AlbionServer;
  source: string;
};

export const readMarketHistory = createServerFn({ method: 'GET' })
  .validator((input: HistoryInput) => input)
  .handler(async ({ data }): Promise<HistoryResult> => {
    if (!/^T[1-8]_[A-Z0-9_]+(?:@[1-4])?$/.test(data.uniqueName)) throw new Error('Identificador de item inválido.');
    if (!(AODP_LOCATIONS as readonly string[]).includes(data.location)) throw new Error('Localização inválida.');
    const quality = Math.min(5, Math.max(1, Math.trunc(data.quality)));
    const days = Math.min(365, Math.max(1, Math.trunc(data.days ?? 30)));
    const server = normalizeServer(data.server);
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400000);
    const isoDate = (date: Date) => date.toISOString().slice(0, 10);
    const url = `${aodpHost(server)}/api/v2/stats/history/${encodeURIComponent(data.uniqueName)}.json`
      + `?locations=${encodeURIComponent(data.location)}&qualities=${quality}&time-scale=24`
      + `&date=${isoDate(start)}&end_date=${isoDate(end)}`;

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate, br',
        'User-Agent': 'AlbionMerchant/1.0 (+https://albionmerchant.lovable.app)',
      },
    });
    if (response.status === 429) throw new Error('Limite de requisições da API atingido. Aguarde um minuto e tente novamente.');
    if (!response.ok) throw new Error(`A API do Albion respondeu com erro ${response.status}.`);

    const payload = await response.json() as Array<{
      location: string;
      item_id: string;
      quality: number;
      data: Array<{ item_count: number; avg_price: number; timestamp: string }>;
    }>;
    const entry = payload.find((row) => row.item_id === data.uniqueName && row.location === data.location && Number(row.quality) === quality);
    const points = (entry?.data ?? [])
      .filter((point) => Number(point.avg_price) > 0)
      .map((point) => ({
        timestamp: point.timestamp,
        avg_price: Number(point.avg_price),
        item_count: Number(point.item_count) || 0,
      }));

    return { points, server, source: 'Albion Online Data Project' };
  });
