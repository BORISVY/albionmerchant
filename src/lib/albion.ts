// Regras e constantes do Albion Online usadas em todo o app.

export const CATEGORIES: Record<string, string> = {
  resource: "Recurso",
  refined: "Refinado",
  weapon: "Arma",
  armor: "Armadura",
  offhand: "Off-hand",
  cape: "Capa",
  bag: "Bolsa",
  potion: "Poção",
  food: "Comida",
  consumable: "Consumível",
  mount: "Montaria",
  tool: "Ferramenta",
  gathering_gear: "Equip. de coleta",
  artifact: "Artefato",
  material: "Material",
  furniture: "Mobília",
  farming: "Agricultura",
  unclassified: "Não classificado",
};

export const QUALITIES: Record<number, string> = {
  1: "Normal",
  2: "Boa",
  3: "Excepcional",
  4: "Excelente",
  5: "Obra-prima",
};

export const RISK_LABEL: Record<string, string> = {
  baixo: "Baixo",
  medio: "Médio",
  alto: "Alto",
};

export const STATUS_LABEL: Record<string, string> = {
  open: "Aberto",
  partial: "Parcial",
  filled: "Preenchido",
  cancelled: "Cancelado",
};

/** Recurso cru -> refinado e cidade com bônus de refino (+40%). */
export const REFINING: Record<
  string,
  { refined: string; city: string; rawPt: string; refinedPt: string }
> = {
  ORE: { refined: "METALBAR", city: "Thetford", rawPt: "Minério", refinedPt: "Barra de metal" },
  FIBER: { refined: "CLOTH", city: "Lymhurst", rawPt: "Fibra", refinedPt: "Tecido" },
  HIDE: { refined: "LEATHER", city: "Martlock", rawPt: "Couro cru", refinedPt: "Couro curtido" },
  ROCK: { refined: "STONEBLOCK", city: "Bridgewatch", rawPt: "Pedra", refinedPt: "Bloco de pedra" },
  WOOD: { refined: "PLANKS", city: "Fort Sterling", rawPt: "Madeira", refinedPt: "Tábuas" },
};

/** Categorias que o Black Market compra (nunca recursos crus/refinados). */
export const BLACK_MARKET_CATEGORIES = new Set([
  "weapon", "armor", "offhand", "cape", "bag", "potion", "food", "tool", "gathering_gear",
]);

export const BONUS = {
  base: 0.18,
  refining: 0.4,
  crafting: 0.15,
  silverDay: 0.1,
  goldDay: 0.2,
  focus: 0.59,
} as const;

export function iconUrl(uniqueName: string) {
  return `https://render.albiononline.com/v1/item/${encodeURIComponent(uniqueName)}.png`;
}

/** Heurística de classificação a partir do UniqueName (ex.: T4_BAG@1). */
export function classifyUniqueName(uniqueName: string): {
  tier: number;
  enchant: number;
  category: string;
} {
  const tierMatch = uniqueName.match(/^T([1-8])_/);
  const tier = tierMatch ? Number(tierMatch[1]) : 1;
  const enchMatch = uniqueName.match(/@([1-4])$/);
  const enchant = enchMatch ? Number(enchMatch[1]) : 0;
  const body = uniqueName.replace(/^T[1-8]_/, "").replace(/@\d$/, "").replace(/_LEVEL\d$/, "");

  const rules: [RegExp, string][] = [
    [/^(METALBAR|PLANKS|CLOTH|LEATHER|STONEBLOCK)(_|$)/, "refined"],
    [/^(ORE|WOOD|FIBER|HIDE|ROCK)(_|$)/, "resource"],
    [/^ARTEFACT/, "artifact"],
    [/^FURNITUREITEM/, "furniture"],
    [/^FARM_/, "farming"],
    [/^BAG/, "bag"],
    [/^CAPE/, "cape"],
    [/^POTION/, "potion"],
    [/^(FISHINGBAIT|WORM)/, "consumable"],
    [/^(MEAL|FOOD|FISH)/, "food"],
    [/^MOUNTUPGRADE/, "material"],
    [/^MOUNT/, "mount"],
    [/^(2H_TOOL|TOOL)/, "tool"],
    [/^(HEAD|ARMOR|SHOES)_GATHERER/, "gathering_gear"],
    [/^(HEAD|ARMOR|SHOES)_(CLOTH|LEATHER|PLATE)/, "armor"],
    [/^OFF_/, "offhand"],
    [/^(MAIN|2H)_/, "weapon"],
    [/(STAFF|BOW|AXE|SWORD|HAMMER|MACE|DAGGER|CROSSBOW|QUARTERSTAFF|SPEAR|KNUCKLES)/, "weapon"],
    [/(PLATE|CLOTH|LEATHER)/, "armor"],
  ];
  for (const [re, cat] of rules) if (re.test(body)) return { tier, enchant, category: cat };
  return { tier, enchant, category: "unclassified" };
}

export function formatSilver(v: number | null | undefined, digits = 0) {
  if (v == null || Number.isNaN(v)) return "—";
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(v);
}

export function formatWeight(v: number | null | undefined) {
  if (v == null || Number.isNaN(v)) return "—";
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(v)} kg`;
}

export function formatPct(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "nunca";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} d`;
}

export function isStale(iso: string | null | undefined, hours = 24) {
  if (!iso) return true;
  return Date.now() - new Date(iso).getTime() > hours * 3600 * 1000;
}
