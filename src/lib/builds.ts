import type { Json } from "@/integrations/supabase/types";

/** Slots usados no jogo. Apenas os seis primeiros contam para o IP médio. */
export const BUILD_SLOTS = [
  { key: "mainhand", label: "Arma principal", types: ["mainhand"], gear: true },
  { key: "offhand", label: "Off-hand", types: ["offhand"], gear: true },
  { key: "head", label: "Capuz", types: ["head"], gear: true },
  { key: "armor", label: "Peitoral", types: ["armor"], gear: true },
  { key: "shoes", label: "Botas", types: ["shoes"], gear: true },
  { key: "cape", label: "Capa", types: ["cape"], gear: true },
  { key: "bag", label: "Bolsa", types: ["bag"], gear: false },
  { key: "mount", label: "Montaria", types: ["mount"], gear: false },
  { key: "potion", label: "Poção", types: ["potion"], gear: false },
  { key: "food", label: "Comida", types: ["food"], gear: false },
] as const;

export type BuildSlot = (typeof BUILD_SLOTS)[number];
export type BuildSlotKey = BuildSlot["key"];
export type BuildSlots = Partial<Record<BuildSlotKey, string>>;

const SLOT_KEYS = new Set<string>(BUILD_SLOTS.map((slot) => slot.key));

/** Converte o JSON salvo no banco em um mapa seguro de slot -> unique_name. */
export function parseBuildSlots(value: Json | null | undefined): BuildSlots {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const slots: BuildSlots = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!SLOT_KEYS.has(key)) continue;
    if (typeof entry === "string" && entry.trim()) slots[key as BuildSlotKey] = entry;
  }
  return slots;
}

/** Armas de duas mãos ocupam também o slot de off-hand. */
export function isTwoHandedWeapon(uniqueName: string | null | undefined) {
  return Boolean(uniqueName && /(^|_)2H_/i.test(uniqueName));
}

export function itemFitsSlot(
  item: { slot_type?: string | null },
  slot: BuildSlot,
) {
  return Boolean(item.slot_type && (slot.types as readonly string[]).includes(item.slot_type));
}

type PowerLookup = Map<string, number | null>;

export type BuildPower = {
  average: number | null;
  pieces: number;
  twoHanded: boolean;
};

/**
 * IP médio do equipamento, como mostrado no personagem: média entre arma,
 * off-hand, capuz, peitoral, botas e capa. Arma de duas mãos conta nos dois
 * slots. Bolsa, montaria, poção e comida não entram. Bônus de especialização
 * do jogador não são considerados (o app só conhece o IP base do item).
 */
export function buildItemPower(slots: BuildSlots, powerByUnique: PowerLookup): BuildPower {
  const twoHanded = isTwoHandedWeapon(slots.mainhand);
  const powers: number[] = [];

  for (const slot of BUILD_SLOTS) {
    if (!slot.gear) continue;
    if (slot.key === "offhand" && twoHanded) continue;
    const uniqueName = slots[slot.key as BuildSlotKey];
    if (!uniqueName) continue;
    const power = powerByUnique.get(uniqueName);
    if (power == null || !Number.isFinite(power) || power <= 0) continue;
    powers.push(power);
    if (slot.key === "mainhand" && twoHanded) powers.push(power);
  }

  if (!powers.length) return { average: null, pieces: 0, twoHanded };
  const average = Math.round(powers.reduce((sum, power) => sum + power, 0) / powers.length);
  return { average, pieces: powers.length, twoHanded };
}

type ItemLike = { id: number; unique_name: string };
type PriceLike = { item_id: number; sell_price: number | null };

/** Menor preço de venda atual de cada item escolhido, somando o conjunto. */
export function buildMarketCost(
  slots: BuildSlots,
  items: ItemLike[],
  prices: PriceLike[],
) {
  const idByUnique = new Map(items.map((item) => [item.unique_name, item.id]));
  const cheapest = new Map<number, number>();
  for (const price of prices) {
    if (price.sell_price == null || price.sell_price <= 0) continue;
    const current = cheapest.get(price.item_id);
    if (current == null || price.sell_price < current) cheapest.set(price.item_id, price.sell_price);
  }

  let total = 0;
  let priced = 0;
  let missing = 0;
  for (const uniqueName of Object.values(slots)) {
    if (!uniqueName) continue;
    const itemId = idByUnique.get(uniqueName);
    const value = itemId == null ? undefined : cheapest.get(itemId);
    if (value == null) {
      missing += 1;
      continue;
    }
    total += value;
    priced += 1;
  }

  return { total, priced, missing };
}
