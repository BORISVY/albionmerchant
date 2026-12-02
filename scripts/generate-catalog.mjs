import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const fullPath = path.join(os.tmpdir(), "ao-items-full.json");
const formattedPath = path.join(os.tmpdir(), "ao-items.json");
const dumpsBase = "https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master";

async function download(url, destination) {
  console.log("Baixando", url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Falha ao baixar ${url}: ${response.status}`);
  fs.writeFileSync(destination, Buffer.from(await response.arrayBuffer()));
}

if (!fs.existsSync(fullPath)) await download(`${dumpsBase}/items.json`, fullPath);
if (!fs.existsSync(formattedPath)) await download(`${dumpsBase}/formatted/items.json`, formattedPath);

const full = JSON.parse(fs.readFileSync(fullPath, "utf8")).items;
const formatted = JSON.parse(fs.readFileSync(formattedPath, "utf8"));

const all = [];
for (const key of Object.keys(full)) {
  if (key.startsWith("@") || key === "shopcategories") continue;
  const value = full[key];
  for (const item of Array.isArray(value) ? value : [value]) all.push({ type: key, ...item });
}
const byName = new Map(all.map((item) => [item["@uniquename"], item]));

const EXCLUDED_TYPES = new Set([
  "mountskin", "journalitem", "labourercontract", "crystalleagueitem",
  "siegebanner", "rewardtoken", "hideoutitem", "trashitem", "killtrophy",
]);
const EXCLUDED_SHOPS = new Set(["other", "vanity"]);

function usableBase(item) {
  if (!item) return false;
  if (EXCLUDED_TYPES.has(item.type)) return false;
  const shop = item["@shopcategory"];
  if (!shop || EXCLUDED_SHOPS.has(shop)) return false;
  if (item["@showinmarketplace"] === "false") return false;
  const unique = item["@uniquename"];
  if (/^(UNIQUE_|QUESTITEM|TREASURE_|SKIN_|T\d+_DEBUG_)/.test(unique)) return false;
  if (/_TEST$/.test(unique) || /_LEVEL[1-4]$/.test(unique)) return false;
  const tier = Number(item["@tier"]);
  if (!(tier >= 1 && tier <= 8)) return false;
  const sub = item["@shopsubcategory1"];
  if (shop === "consumables" && (sub === "tomes" || sub === "silverbag")) return false;
  return true;
}

function classify(item) {
  const shop = item["@shopcategory"];
  const sub = item["@shopsubcategory1"];
  const unique = item["@uniquename"];

  if (sub === "resources") return "resource";
  if (sub === "refinedresources") return "refined";
  if (shop === "weapons") return "weapon";
  if (shop === "offhands") return "offhand";
  if (shop === "capes") return "cape";
  if (shop === "bags") return "bag";
  if (shop === "mounts") return "mount";
  if (shop === "artefacts") return "artifact";
  if (shop === "furniture") return "furniture";
  if (shop === "farming") return "farming";
  if (shop === "head" || shop === "armors" || shop === "shoes") return "armor";
  if (shop === "consumables") {
    if (sub === "potions") return "potion";
    if (sub === "food") return "food";
    return "consumable";
  }
  if (shop === "gathering") {
    if (/_TOOL_|FISHINGROD|TRACKING/.test(unique)) return "tool";
    if (/FISHINGBAIT|_WORM/.test(unique)) return "consumable";
    return "gathering_gear";
  }
  return "material";
}

const rows = [];
let missingNames = 0;

for (const formattedItem of formatted) {
  const uniqueName = formattedItem.UniqueName;
  const localized = formattedItem.LocalizedNames ?? {};
  const name = localized["PT-BR"] || localized["EN-US"] || Object.values(localized).find(Boolean);
  if (!name) {
    missingNames += 1;
    continue;
  }
  if (!/^T[1-8]_/.test(uniqueName)) continue;

  const baseName = uniqueName.replace(/@[1-4]$/, "").replace(/_LEVEL[1-4]$/, "");
  const base = byName.get(baseName);
  if (!usableBase(base)) continue;

  const enchant = Number((uniqueName.match(/@([1-4])$/) ?? [, "0"])[1]);
  const enchantData = (base.enchantments?.enchantment ?? []).find(
    (entry) => Number(entry["@enchantmentlevel"]) === enchant,
  );
  const itemPower = enchant > 0 && enchantData
    ? Number(enchantData["@itempower"])
    : Number(base["@itempower"] || Number.NaN);

  rows.push({
    unique_name: uniqueName,
    name_pt: name,
    category: classify(base),
    tier: Number(base["@tier"]),
    enchant,
    item_power: Number.isFinite(itemPower) ? itemPower : null,
    weight: base["@weight"] ? Number(base["@weight"]) : null,
    max_quality: base["@maxqualitylevel"] ? Number(base["@maxqualitylevel"]) : null,
    shop_category: base["@shopcategory"] || null,
    shop_subcategory: base["@shopsubcategory1"] || null,
    slot_type: base["@slottype"] || null,
    crafting_category: base["@craftingcategory"] || null,
  });
}

const uniqueRows = [...new Map(rows.map((item) => [item.unique_name, item])).values()]
  .sort((a, b) => a.unique_name.localeCompare(b.unique_name));

if (uniqueRows.length !== rows.length) throw new Error("Há identificadores duplicados no catálogo.");

const jsonPath = path.resolve("src/data/catalogo-completo.json");
const csvPath = path.resolve("public/data/catalogo-completo.csv");
fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
fs.mkdirSync(path.dirname(csvPath), { recursive: true });
fs.writeFileSync(jsonPath, JSON.stringify(uniqueRows));

const columns = [
  "unique_name", "name_pt", "category", "tier", "enchant", "item_power", "weight",
  "max_quality", "shop_category", "shop_subcategory", "slot_type", "crafting_category",
];
const escapeCsv = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
fs.writeFileSync(
  csvPath,
  [columns.join(","), ...uniqueRows.map((row) => columns.map((column) => escapeCsv(row[column])).join(","))].join("\n"),
);

const countBy = (key) => uniqueRows.reduce((acc, row) => {
  const value = key(row);
  acc[value] = (acc[value] ?? 0) + 1;
  return acc;
}, {});

console.log("Itens:", uniqueRows.length);
console.log("Nomes ausentes ignorados:", missingNames);
console.log("Categorias:", countBy((row) => row.category));
console.log("Tiers:", countBy((row) => `T${row.tier}`));
console.log("Encantamentos:", countBy((row) => `.${row.enchant}`));
console.log("JSON MB:", (fs.statSync(jsonPath).size / 1048576).toFixed(2));
console.log("CSV MB:", (fs.statSync(csvPath).size / 1048576).toFixed(2));
