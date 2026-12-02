import { test, expect } from 'vitest';
import { BUILD_SLOTS, buildItemPower, buildMarketCost, isTwoHandedWeapon, parseBuildSlots } from './builds';

const powers = new Map<string, number | null>([
  ['T6_2H_CLAYMORE@1', 1200],
  ['T6_MAIN_SWORD@1', 1100],
  ['T6_OFF_TORCH@1', 300],
  ['T6_HEAD_PLATE@1', 1000],
  ['T6_ARMOR_PLATE@1', 1000],
  ['T6_SHOES_PLATE@1', 1000],
  ['T6_CAPE@1', 900],
  ['T6_BAG@1', 500],
]);

test('Detecta arma de duas mãos', () => {
  expect(isTwoHandedWeapon('T6_2H_CLAYMORE@1')).toBe(true);
  expect(isTwoHandedWeapon('T6_MAIN_SWORD@1')).toBe(false);
});

test('IP médio de build com arma de uma mão', () => {
  const result = buildItemPower({
    mainhand: 'T6_MAIN_SWORD@1',
    offhand: 'T6_OFF_TORCH@1',
    head: 'T6_HEAD_PLATE@1',
    armor: 'T6_ARMOR_PLATE@1',
    shoes: 'T6_SHOES_PLATE@1',
    cape: 'T6_CAPE@1',
  }, powers);
  expect(result.average).toBe(883);
  expect(result.pieces).toBe(6);
});

test('Arma de duas mãos conta nos dois slots e ignora off-hand', () => {
  const result = buildItemPower({
    mainhand: 'T6_2H_CLAYMORE@1',
    offhand: 'T6_OFF_TORCH@1',
    head: 'T6_HEAD_PLATE@1',
    armor: 'T6_ARMOR_PLATE@1',
    shoes: 'T6_SHOES_PLATE@1',
    cape: 'T6_CAPE@1',
  }, powers);
  expect(result.average).toBe(1050);
  expect(result.pieces).toBe(6);
  expect(result.twoHanded).toBe(true);
});

test('Bolsa, montaria, poção e comida não alteram o IP', () => {
  const base = { mainhand: 'T6_MAIN_SWORD@1', head: 'T6_HEAD_PLATE@1' };
  expect(buildItemPower(base, powers).average).toBe(buildItemPower({
    ...base,
    bag: 'T6_BAG@1',
    potion: 'T7_POTION_HEAL@1',
    food: 'T7_MEAL_OMELETTE@1',
  }, powers).average);
});

test('Build sem equipamento não inventa IP', () => {
  expect(buildItemPower({}, powers).average).toBeNull();
  expect(buildItemPower({ bag: 'T6_BAG@1' }, powers).average).toBeNull();
});

test('Slots inválidos são descartados ao ler o JSON', () => {
  expect(parseBuildSlots({ mainhand: 'T6_MAIN_SWORD@1', hack: 'x', head: 42 })).toEqual({
    mainhand: 'T6_MAIN_SWORD@1',
  });
});

test('Custo usa o menor anúncio de cada item', () => {
  const cost = buildMarketCost(
    { mainhand: 'T6_MAIN_SWORD@1', head: 'T6_HEAD_PLATE@1' },
    [{ id: 1, unique_name: 'T6_MAIN_SWORD@1' }, { id: 2, unique_name: 'T6_HEAD_PLATE@1' }],
    [
      { item_id: 1, sell_price: 5000 },
      { item_id: 1, sell_price: 4500 },
      { item_id: 2, sell_price: null },
    ],
  );
  expect(cost).toEqual({ total: 4500, priced: 1, missing: 1 });
});

test('Cada slot declara os tipos aceitos', () => {
  expect(BUILD_SLOTS.find((slot) => slot.key === 'head')?.types).toContain('head');
  expect(BUILD_SLOTS.filter((slot) => slot.gear)).toHaveLength(6);
});
