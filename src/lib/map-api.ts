/**
 * API do Game Info do Albion Online para eventos em tempo real
 * Base URL: https://gameinfo.albiononline.com/api/gameinfo
 */

const GAMEINFO_BASE = "https://gameinfo.albiononline.com/api/gameinfo";

export interface GameInfoEvent {
  EventId: number;
  TimeStamp: string;
  Killer: GameInfoPlayer;
  Victim: GameInfoPlayer;
  TotalVictimKillFame: number;
  NumberOfParticipants: number;
  Participants: GameInfoParticipant[];
  GroupMembers: GameInfoGroupMember[];
  BattleId: number | null;
  KillArea: string;
  Type: "KILL" | "DEATH";
  Location: {
    x: number;
    y: number;
    zone: string;
  } | null;
}

export interface GameInfoPlayer {
  Name: string;
  Id: string;
  GuildName: string;
  GuildId: string;
  AllianceName: string;
  AllianceId: string;
  AllianceTag: string;
  AverageItemPower: number;
  KillFame: number;
  DeathFame: number;
  FameRatio: number;
  Equipment: GameInfoEquipment;
  Inventory: GameInfoInventoryItem[];
}

export interface GameInfoEquipment {
  MainHand: GameInfoItem | null;
  OffHand: GameInfoItem | null;
  Head: GameInfoItem | null;
  Armor: GameInfoItem | null;
  Shoes: GameInfoItem | null;
  Bag: GameInfoItem | null;
  Cape: GameInfoItem | null;
  Mount: GameInfoItem | null;
  Potion: GameInfoItem | null;
  Food: GameInfoItem | null;
}

export interface GameInfoItem {
  Type: string;
  Count: number;
  Quality: number;
  ActiveSpells: string[];
  PassiveSpells: string[];
  LegendarySoul: GameInfoLegendarySoul | null;
}

export interface GameInfoLegendarySoul {
  id: string;
  subtype: number;
  era: number;
  name: string | null;
  lastEquipped: string;
  attunedPlayer: string;
  attunedPlayerName: string;
  attunement: number;
  attunementSpentSinceReset: number;
  attunementSpent: number;
  quality: number;
  craftedBy: string;
  traits: GameInfoTrait[];
  PvPFameGained: number;
}

export interface GameInfoTrait {
  roll: number;
  pendingRolls: number[];
  pendingTraits: string[];
  value: number;
  trait: string;
  minvalue: number;
  maxvalue: number;
}

export interface GameInfoInventoryItem {
  Type: string;
  Count: number;
  Quality: number;
  ActiveSpells: string[];
  PassiveSpells: string[];
  LegendarySoul: GameInfoLegendarySoul | null;
}

export interface GameInfoParticipant {
  Name: string;
  Id: string;
  GuildName: string;
  GuildId: string;
  AllianceName: string;
  AllianceId: string;
  AllianceTag: string;
  AverageItemPower: number;
  Equipment: GameInfoEquipment;
  Inventory: GameInfoInventoryItem[];
  DamageDone: number;
  SupportHealingDone: number;
}

export interface GameInfoGroupMember {
  Name: string;
  Id: string;
  GuildName: string;
  GuildId: string;
  AllianceName: string;
  AllianceId: string;
  AllianceTag: string;
  AverageItemPower: number;
  Equipment: GameInfoEquipment;
  Inventory: GameInfoInventoryItem[];
  KillFame: number;
  DeathFame: number;
  FameRatio: number;
  DamageDone: number;
  SupportHealingDone: number;
}

export interface GameInfoBattle {
  id: number;
  startTime: string;
  endTime: string;
  timeout: string;
  totalFame: number;
  totalKills: number;
  clusterName: string | null;
  players: Record<string, GameInfoBattlePlayer>;
}

export interface GameInfoBattlePlayer {
  name: string;
  kills: number;
  deaths: number;
  killFame: number;
  guildName: string;
  guildId: string;
  allianceName: string;
  allianceId: string;
  id: string;
}

export interface MapEvent {
  id: number;
  timestamp: Date;
  zoneId: string | null;
  zoneName: string | null;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  killer: {
    name: string;
    guild: string;
    alliance: string;
    ip: number;
    mainHand: string | null;
  };
  victim: {
    name: string;
    guild: string;
    alliance: string;
    ip: number;
    mainHand: string | null;
  };
  fame: number;
  participants: number;
  battleId: number | null;
  killArea: string;
}

const CACHE_DURATION = 30000; // 30 segundos
let eventsCache: { data: MapEvent[]; timestamp: number } | null = null;
let battlesCache: { data: GameInfoBattle[]; timestamp: number } | null = null;

function isCacheValid(timestamp: number): boolean {
  return Date.now() - timestamp < CACHE_DURATION;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
    });
    return response;
  } finally {
    clearTimeout(timeout);
  }
}

function parseGameInfoEvent(event: GameInfoEvent): MapEvent {
  // O campo Location pode ser null, tentamos inferir a zona pelo killArea ou deixamos null
  const location = event.Location;
  const zoneId = location?.zone?.toLowerCase().replace(/\s+/g, "_") || null;

  return {
    id: event.EventId,
    timestamp: new Date(event.TimeStamp),
    zoneId,
    zoneName: location?.zone || event.KillArea,
    x: location?.x || 0,
    y: location?.y || 0,
    killer: {
      name: event.Killer.Name,
      guild: event.Killer.GuildName,
      alliance: event.Killer.AllianceName,
      ip: Math.round(event.Killer.AverageItemPower),
      mainHand: event.Killer.Equipment.MainHand?.Type || null,
    },
    victim: {
      name: event.Victim.Name,
      guild: event.Victim.GuildName,
      alliance: event.Victim.AllianceName,
      ip: Math.round(event.Victim.AverageItemPower),
      mainHand: event.Victim.Equipment.MainHand?.Type || null,
    },
    fame: event.TotalVictimKillFame,
    participants: event.NumberOfParticipants,
    battleId: event.BattleId,
    killArea: event.KillArea,
  };
}

export async function fetchRecentEvents(limit = 50): Promise<MapEvent[]> {
  if (eventsCache && isCacheValid(eventsCache.timestamp)) {
    return eventsCache.data.slice(0, limit);
  }

  try {
    const response = await fetchWithTimeout(`${GAMEINFO_BASE}/events?limit=${limit}`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const data = (await response.json()) as GameInfoEvent[];
    const events = data.map(parseGameInfoEvent);
    eventsCache = { data: events, timestamp: Date.now() };
    return events.slice(0, limit);
  } catch (error) {
    console.error("Erro ao buscar eventos:", error);
    // Retorna cache antigo se existir, senão array vazio
    return eventsCache?.data.slice(0, limit) || [];
  }
}

export async function fetchBattles(): Promise<GameInfoBattle[]> {
  if (battlesCache && isCacheValid(battlesCache.timestamp)) {
    return battlesCache.data;
  }

  try {
    const response = await fetchWithTimeout(`${GAMEINFO_BASE}/battles`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const data = (await response.json()) as GameInfoBattle[];
    battlesCache = { data, timestamp: Date.now() };
    return data;
  } catch (error) {
    console.error("Erro ao buscar batalhas:", error);
    return battlesCache?.data || [];
  }
}

export async function fetchEventDetails(eventId: number): Promise<GameInfoEvent | null> {
  try {
    const response = await fetchWithTimeout(`${GAMEINFO_BASE}/events/${eventId}`);
    if (!response.ok) return null;
    return (await response.json()) as GameInfoEvent;
  } catch {
    return null;
  }
}

// Inferir zona aproximada baseada no KillArea (não é preciso, mas dá uma ideia)
export function inferZoneFromKillArea(killArea: string): { zoneId: string; x: number; y: number } | null {
  const area = killArea.toLowerCase();
  // Mapeamento básico de áreas conhecidas para coordenadas aproximadas
  const areaMap: Record<string, { zoneId: string; x: number; y: number }> = {
    "open_world": { zoneId: "kingspool", x: -200, y: 200 },
    "hellgate": { zoneId: "avalon_road_1", x: -400, y: -400 },
    "corrupted_dungeon": { zoneId: "corrupted_dungeon", x: 0, y: 0 },
    "avalon": { zoneId: "avalon_road_1", x: -400, y: -400 },
    "roads": { zoneId: "roads_avalon_1", x: -400, y: 400 },
    "mists": { zoneId: "mists_zone_1", x: 400, y: 400 },
  };
  return areaMap[area] || null;
}

export function clearCache(): void {
  eventsCache = null;
  battlesCache = null;
}