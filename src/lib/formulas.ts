import { BONUS } from "./albion";

/** Receita líquida por unidade = preço x (1 - taxa) - setup por unidade */
export function netRevenuePerUnit(sellPrice: number, taxRate: number, setupFeePerUnit = 0) {
  return sellPrice * (1 - taxRate) - setupFeePerUnit;
}

export interface SimpleTradeInput {
  buyPrice: number;
  sellPrice: number;
  qty: number;
  buySetupFee: number;
  sellSetupFee: number;
  sellTaxRate: number; // 0.04 | 0.08
  transportCost: number;
}

export interface SimpleTradeResult {
  totalCost: number;
  netRevenue: number;
  profit: number;
  margin: number;
  profitPerUnit: number;
}

export function simpleTrade(i: SimpleTradeInput): SimpleTradeResult {
  const totalCost = i.buyPrice * i.qty + i.buySetupFee + i.transportCost;
  const netRevenue = i.sellPrice * i.qty * (1 - i.sellTaxRate) - i.sellSetupFee;
  const profit = netRevenue - totalCost;
  const margin = totalCost > 0 ? (profit / totalCost) * 100 : 0;
  return { totalCost, netRevenue, profit, margin, profitPerUnit: i.qty ? profit / i.qty : 0 };
}

export interface RrrInput {
  specialty: "refining" | "crafting" | "none";
  dayBonus: "none" | "silver" | "gold";
  focus: boolean;
  /** Estação em ilha particular: taxa zero, nenhum bônus. */
  privateIsland?: boolean;
}

export function computeRrr(i: RrrInput) {
  if (i.privateIsland) return { bonusTotal: 0, rrr: 0 };
  let bonusTotal: number = BONUS.base;
  if (i.specialty === "refining") bonusTotal += BONUS.refining;
  if (i.specialty === "crafting") bonusTotal += BONUS.crafting;
  if (i.dayBonus === "silver") bonusTotal += BONUS.silverDay;
  if (i.dayBonus === "gold") bonusTotal += BONUS.goldDay;
  if (i.focus) bonusTotal += BONUS.focus;
  return { bonusTotal, rrr: bonusTotal / (1 + bonusTotal) };
}

/** Custo real do refino por unidade = custo_bruto x (1 - RRR) + taxa da estação */
export function refiningCost(rawCost: number, rrr: number, stationFee: number) {
  return rawCost * (1 - rrr) + stationFee;
}

/** Lucro projetado/realizado de um pedido. */
export function orderProfit(o: {
  type: "buy" | "sell";
  qty: number;
  unit_price: number;
  setup_fee: number;
  market_tax_percent: number;
  transport_cost: number;
  cost_basis: number | null;
  expected_sell_price?: number | null;
}) {
  const tax = o.market_tax_percent / 100;
  if (o.type === "sell") {
    if (o.cost_basis == null) return null;
    const revenue = o.unit_price * o.qty * (1 - tax) - o.setup_fee;
    const cost = o.cost_basis * o.qty + o.transport_cost;
    return revenue - cost;
  }
  // Ordem de compra: só projeta se houver preço de venda esperado
  if (o.expected_sell_price == null) return null;
  const revenue = o.expected_sell_price * o.qty * (1 - tax);
  const cost = o.unit_price * o.qty + o.setup_fee + o.transport_cost;
  return revenue - cost;
}

export function investedCapital(o: {
  type: "buy" | "sell";
  qty: number;
  unit_price: number;
  setup_fee: number;
  transport_cost: number;
  cost_basis: number | null;
}) {
  if (o.type === "buy") return o.unit_price * o.qty + o.setup_fee + o.transport_cost;
  return (o.cost_basis ?? 0) * o.qty + o.transport_cost;
}
