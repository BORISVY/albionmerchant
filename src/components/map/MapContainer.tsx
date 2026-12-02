"use client";

import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { MapContainer as LeafletMapContainer, ImageOverlay, CircleMarker, Popup, Tooltip, useMapEvents, LayerGroup, Polyline } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ZONES, Zone, getZoneById, ZONE_TYPE_COLORS, BIOME_COLORS, getConnectedZones } from "@/data/zones";
import { MapEvent } from "@/lib/map-api";
import { formatSilver } from "@/lib/albion";
import { Swords, Shield, Home, Hammer, Zap, Cloud, Skull, MapPin, Users, Crown, Circle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Corrigir ícones do Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

interface MapContainerProps {
  className?: string;
  height?: string;
  center?: [number, number];
  zoom?: number;
  selectedZoneId?: string | null | undefined;
  onZoneClick?: (zone: Zone) => void;
  events?: MapEvent[];
  showEvents?: boolean;
  showZones?: boolean;
  showCities?: boolean;
  showConnections?: boolean;
  filterType?: Zone["type"] | "all";
  filterRegion?: Zone["region"] | "all";
  filterTier?: number | "all";
  showClustering?: boolean;
  savedRoutes?: SavedRoute[];
  drawingRoute?: boolean;
  routePoints?: [number, number][];
  onMapClick?: (lat: number, lng: number) => void;
  watchedZones?: Set<string>;
}

interface SavedRoute {
  id: string;
  name: string;
  points: [number, number][];
  color: string;
  createdAt: Date;
  createdBy: string;
  zoneIds: string[];
}

// Mapa do mundo Albion Online (th.gl) - Imagem completa do jogo
// Coordenadas aproximadas baseadas no sistema do jogo (±15000)
const MAP_BOUNDS: [[number, number], [number, number]] = [[-15000, -15000], [15000, 15000]];
const MAP_IMAGE_URL = "https://cdn.th.gl/albion-online/map-tiles/world/opengraph-image.jpg";

// Calcular centro do mapa (Caerleon = [0, 0])
const MAP_CENTER: [number, number] = [0, 0];

// Helper para obter cor do tipo de zona
function getZoneTypeColor(type: Zone["type"]): string {
  return ZONE_TYPE_COLORS[type] ?? "#6B7280";
}

export function MapContainer({
  className,
  height = "600px",
  center = MAP_CENTER,
  zoom = 4,
  selectedZoneId,
  onZoneClick,
  events = [],
  showEvents = true,
  showZones = true,
  showCities = true,
  showConnections = false,
  filterType = "all",
  filterRegion = "all",
  filterTier = "all",
  showClustering = true,
  savedRoutes = [],
  drawingRoute = false,
  routePoints = [],
  onMapClick,
  watchedZones = new Set(),
}: MapContainerProps) {
  const mapRef = useRef<L.Map | null>(null);
  const [hoveredZone, setHoveredZone] = useState<Zone | null>(null);

  const filteredZones = useMemo(() => {
    return ZONES.filter((zone) => {
      if (filterType !== "all" && zone.type !== filterType) return false;
      if (filterRegion !== "all" && zone.region !== filterRegion) return false;
      if (filterTier !== "all" && zone.tier !== filterTier) return false;
      return true;
    });
  }, [filterType, filterRegion, filterTier]);

  const eventMarkers = useMemo(() => {
    if (!showEvents) return [];
    return events.map((event) => ({
      ...event,
      lat: event.y || (event.zoneId ? getZoneById(event.zoneId)?.y || 0 : 0),
      lng: event.x || (event.zoneId ? getZoneById(event.zoneId)?.x || 0 : 0),
    }));
  }, [events, showEvents]);

  // Handler para capturar a referência do mapa
  const setMapRef = (map: L.Map | null) => {
    mapRef.current = map;
  };

  // Handle map click para rota
  const handleMapClick = useCallback((e: L.LeafletMouseEvent) => {
    if (drawingRoute && onMapClick) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    }
  }, [drawingRoute, onMapClick]);

  return (
    <div className={cn("relative rounded-lg border border-border overflow-hidden", className)} style={{ height }}>
      <LeafletMapContainer
        ref={setMapRef}
        center={center}
        zoom={zoom}
        zoomControl={false}
        scrollWheelZoom={true}
        attributionControl={false}
        className="h-full w-full"
        maxZoom={6}
        minZoom={2}
        maxBounds={MAP_BOUNDS as [[number, number], [number, number]]}
        maxBoundsViscosity={1.0}
      >
        {/* Imagem do mapa do jogo Albion Online (th.gl) */}
        <ImageOverlay
          url={MAP_IMAGE_URL}
          bounds={MAP_BOUNDS as [[number, number], [number, number]]}
          opacity={1}
          alt="Mapa do mundo de Albion Online (mapa oficial do jogo)"
          crossOrigin="anonymous"
        />

        {/* Conexões entre zonas */}
        {showConnections && (
          <ZoneConnections zones={filteredZones} selectedZoneId={selectedZoneId} />
        )}

        {/* Marcadores de cidades */}
        {showCities && (
          <CityMarkers
            zones={filteredZones}
            selectedZoneId={selectedZoneId}
            onZoneClick={(zone) => onZoneClick?.(zone)}
          />
        )}

        {/* Eventos em tempo real */}
        {showEvents && eventMarkers.length > 0 && (
          <EventMarkers events={eventMarkers} watchedZones={watchedZones} />
        )}

        {/* Rotas salvas */}
        {savedRoutes.length > 0 && (
          <SavedRoutesLayer routes={savedRoutes} />
        )}

        {/* Rota sendo desenhada */}
        {drawingRoute && routePoints.length > 0 && (
          <DrawingRouteLayer points={routePoints} />
        )}

        {/* Controles de zoom personalizados */}
        <ZoomControl />
      </LeafletMapContainer>

      {/* Legenda */}
      <MapLegend />
    </div>
  );
}

// Conexões entre zonas - usando Polyline component do react-leaflet
function ZoneConnections({
  zones,
  selectedZoneId,
}: {
  zones: Zone[];
  selectedZoneId: string | null | undefined;
}) {
  const connections = useMemo(() => {
    const conns: { from: Zone; to: Zone }[] = [];
    const added = new Set<string>();
    for (const zone of zones) {
      for (const connectedId of zone.connectedZones) {
        const key = [zone.id, connectedId].sort().join("-");
        if (added.has(key)) continue;
        const connected = getZoneById(connectedId);
        if (connected) {
          conns.push({ from: zone, to: connected });
          added.add(key);
        }
      }
    }
    return conns;
  }, [zones, selectedZoneId]);

  return (
    <LayerGroup>
      {connections.map(({ from, to }) => (
        <Polyline
          key={`${from.id}-${to.id}`}
          positions={[
            [from.y, from.x],
            [to.y, to.x],
          ]}
          pathOptions={{
            color: from.id === selectedZoneId || to.id === selectedZoneId ? "#FFD700" : "#6B7280",
            weight: from.id === selectedZoneId || to.id === selectedZoneId ? 2 : 1,
            opacity: from.id === selectedZoneId || to.id === selectedZoneId ? 0.8 : 0.3,
            dashArray: "5, 10",
          }}
        />
      ))}
    </LayerGroup>
  );
}

// Marcadores de cidades e descansos
function CityMarkers({
  zones,
  selectedZoneId,
  onZoneClick,
}: {
  zones: Zone[];
  selectedZoneId: string | null | undefined;
  onZoneClick?: (zone: Zone) => void | undefined;
}) {
  const cities = zones.filter((z) => z.type === "city" || z.type === "rest");

  return (
    <LayerGroup>
      {cities.map((zone) => {
        const isSelected = zone.id === selectedZoneId;
        const isCity = zone.type === "city";
        const size = isCity ? 18 : 12;

        return (
          <CircleMarker
            key={zone.id}
            center={[zone.y, zone.x]}
            radius={size}
            pathOptions={{
              color: isSelected ? "#FFD700" : isCity ? "#FFD700" : "#FFA500",
              weight: isSelected ? 3 : 2,
              opacity: 1,
              fillColor: isCity ? "#1F2937" : "#1F2937",
              fillOpacity: 1,
            }}
            eventHandlers={{
              click: (e) => {
                e.originalEvent?.stopPropagation?.();
                onZoneClick?.(zone);
              },
            }}
          >
            <Tooltip
              direction="top"
              offset={[0, -12]}
              className="leaflet-tooltip-custom"
            >
              <div className="flex items-center gap-2 px-2 py-1">
                {isCity ? <Crown className="h-3 w-3 text-gold" /> : <Home className="h-3 w-3 text-orange-400" />}
                <span className="font-medium">{zone.namePt}</span>
                <span className="text-muted-foreground text-xs">T{zone.tier}</span>
              </div>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </LayerGroup>
  );
}

// Marcadores de eventos
function EventMarkers({ events, watchedZones = new Set() }: { events: (MapEvent & { lat: number; lng: number; cluster?: boolean; count?: number })[]; watchedZones?: Set<string> }) {
  return (
    <LayerGroup>
      {events.map((event) => {
        const isCluster = event.cluster === true;
        const isWatched = event.zoneId && watchedZones.has(event.zoneId);
        const count = event.count || 1;
        
        if (isCluster) {
          return (
            <CircleMarker
              key={`cluster-${event.id}`}
              center={[event.lat, event.lng]}
              radius={Math.min(12 + count * 2, 30)}
              pathOptions={{
                color: "#EF4444",
                weight: 2,
                opacity: 0.9,
                fillColor: "#EF4444",
                fillOpacity: 0.6,
              }}
              className="animate-pulse"
            >
              <Tooltip direction="top" offset={[0, -10]}>
                <div className="flex items-center gap-1 px-2 py-1 text-xs">
                  <AlertCircle className="h-3 w-3 text-red-400" />
                  <span>{count} combates agrupados</span>
                  <span className="text-muted-foreground">Zoom para ver detalhes</span>
                </div>
              </Tooltip>
            </CircleMarker>
          );
        }
        
        return (
          <CircleMarker
            key={event.id}
            center={[event.lat, event.lng]}
            radius={isWatched ? 10 : 8}
            pathOptions={{
              color: isWatched ? "#FBBF24" : "#EF4444",
              weight: isWatched ? 3 : 2,
              opacity: 1,
              fillColor: isWatched ? "#FBBF24" : "#EF4444",
              fillOpacity: isWatched ? 0.9 : 0.8,
            }}
            eventHandlers={{
              click: (e) => {
                e.originalEvent?.stopPropagation?.();
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -10]}>
              <div className="flex items-center gap-1 px-2 py-1 text-xs">
                <Swords className="h-3 w-3 text-red-400" />
                <span>{event.killer.name} matou {event.victim.name}</span>
                <span className="text-muted-foreground">{formatSilver(event.fame)} fama</span>
                {isWatched && <span className="text-yellow-400">⭐ Vigia</span>}
              </div>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </LayerGroup>
  );
}

// Camada de rotas salvas
function SavedRoutesLayer({ routes }: { routes: SavedRoute[] }) {
  return (
    <LayerGroup>
      {routes.map((route) => (
        <Polyline
          key={route.id}
          positions={route.points.map(([lat, lng]) => [lat, lng])}
          pathOptions={{
            color: route.color,
            weight: 3,
            opacity: 0.8,
            dashArray: "10, 5",
          }}
        >
          <Tooltip direction="top" offset={[0, -10]}>
            <div className="flex items-center gap-1 px-2 py-1 text-xs">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: route.color }} />
              <span>{route.name}</span>
              <span className="text-muted-foreground">{route.points.length} pts</span>
            </div>
          </Tooltip>
        </Polyline>
      ))}
    </LayerGroup>
  );
}

// Camada de rota sendo desenhada
function DrawingRouteLayer({ points }: { points: [number, number][] }) {
  if (points.length < 2) return null;
  
  return (
    <LayerGroup>
      <Polyline
        positions={points.map(([lat, lng]) => [lat, lng])}
        pathOptions={{
          color: "#22C55E",
          weight: 3,
          opacity: 0.9,
          dashArray: "5, 5",
        }}
      />
      {points.map(([lat, lng], index) => (
        <CircleMarker
          key={`draw-${index}`}
          center={[lat, lng]}
          radius={index === 0 ? 8 : index === points.length - 1 ? 8 : 5}
          pathOptions={{
            color: index === 0 ? "#22C55E" : index === points.length - 1 ? "#EF4444" : "#22C55E",
            weight: 2,
            opacity: 1,
            fillColor: index === 0 ? "#22C55E" : index === points.length - 1 ? "#EF4444" : "#FFFFFF",
            fillOpacity: 1,
          }}
        />
      ))}
    </LayerGroup>
  );
}

// Controle de zoom personalizado
function ZoomControl() {
  const { zoomIn, zoomOut, getZoom, getMinZoom, getMaxZoom } = useMapEvents({});

  const handleZoomIn = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    zoomIn();
  };

  const handleZoomOut = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    zoomOut();
  };

  let disabledIn = false;
  let disabledOut = false;
  try {
    disabledIn = getZoom() >= getMaxZoom();
    disabledOut = getZoom() <= getMinZoom();
  } catch {
    disabledIn = false;
    disabledOut = false;
  }

  return (
    <div className="leaflet-control-zoom leaflet-bar leaflet-control">
      <button
        onClick={handleZoomIn}
        disabled={disabledIn}
        className="leaflet-control-zoom-in"
        aria-label="Zoom in"
        title="Aproximar"
      >
        <Zap className="h-4 w-4" />
      </button>
      <button
        onClick={handleZoomOut}
        disabled={disabledOut}
        className="leaflet-control-zoom-out"
        aria-label="Zoom out"
        title="Afastar"
      >
        <Zap className="h-4 w-4 rotate-90" />
      </button>
    </div>
  );
}

// Legenda do mapa
function MapLegend() {
  const legendItems = [
    { type: "city" as const, label: "Cidades" },
    { type: "rest" as const, label: "Descansos" },
    { type: "blue" as const, label: "Zonas Azuis (Seguras)" },
    { type: "yellow" as const, label: "Zonas Amarelas (Flagging)" },
    { type: "red" as const, label: "Zonas Vermelhas (Full Loot)" },
    { type: "black" as const, label: "Zonas Pretas (Full Loot)" },
  ];

  return (
    <div className="fixed bottom-4 left-4 z-50 card-ornate p-3 shadow-lg max-w-xs">
      <div className="font-semibold text-xs mb-2 flex items-center gap-1">
        <MapPin className="h-3.5 w-3.5" />
        Legenda
      </div>
      <div className="space-y-1.5">
        {legendItems.map(({ type, label }) => (
          <div key={type} className="flex items-center gap-2 text-[11px]">
            <div
              className="w-3 h-3 rounded border"
              style={{
                backgroundColor: getZoneTypeColor(type),
                borderColor: getZoneTypeColor(type),
              }}
            />
            <span className="text-muted-foreground">{label}</span>
          </div>
        ))}
        <div className="border-t border-border my-2" />
        <div className="flex items-center gap-2 text-[11px]">
          <div className="w-3 h-3 rounded-full bg-yellow-500 border-2 border-yellow-500" />
          <span className="text-muted-foreground">Cidade (clique para info)</span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <div className="w-2.5 h-2.5 rounded-full bg-orange-500 border-2 border-orange-500" />
          <span className="text-muted-foreground">Descanso/Banco</span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <Swords className="h-3 w-3 text-red-400" />
          <span className="text-muted-foreground">Evento de combate recente</span>
        </div>
      </div>
    </div>
  );
}