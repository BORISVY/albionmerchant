// Constantes compartilhadas da API pública Albion Online Data Project (AODP).

export const AODP_HOSTS = {
  west: "https://west.albion-online-data.com",
  east: "https://east.albion-online-data.com",
  europe: "https://europe.albion-online-data.com",
} as const;

export type AlbionServer = keyof typeof AODP_HOSTS;

export const ALBION_SERVERS: Record<AlbionServer, string> = {
  west: "Américas",
  east: "Ásia (Leste)",
  europe: "Europa",
};

export const AODP_LOCATIONS = [
  "Fort Sterling",
  "Lymhurst",
  "Bridgewatch",
  "Martlock",
  "Thetford",
  "Caerleon",
  "Brecilien",
  "Black Market",
] as const;

export function normalizeServer(value: string | null | undefined): AlbionServer {
  return value === "east" || value === "europe" ? value : "west";
}

export function aodpHost(server: string | null | undefined) {
  return AODP_HOSTS[normalizeServer(server)];
}

export type RemoteHistoryPoint = {
  timestamp: string;
  avg_price: number;
  item_count: number;
};

export type PriceSyncProgress = {
  processed: number;
  total: number;
  quoted: number;
  saved: number;
  failed: number;
  requests: number;
  lastError?: string | null;
};
