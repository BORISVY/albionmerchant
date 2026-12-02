"use client";

import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { MapContainer as LeafletMapContainer, TileLayer, Polygon, CircleMarker, Popup, Tooltip, useMapEvents, LayerGroup, Polyline } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ZONES, Zone, getZoneById, ZONE_TYPE_COLORS, BIOME_COLORS, getConnectedZones } from "@/data/zones";
import { MapEvent } from "@/lib/map-api";
import { formatSilver } from "@/lib/albion";
import { Swords, Shield, Home, Hammer, Zap, Cloud, Skull, MapPin, Users, Crown, Circle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Simple clustering algorithm
function clusterEvents(events: (MapEvent & { lat: number; lng: number })[], zoom: number): (MapEvent & { lat: number; lng: number; cluster?: boolean; count?: number })[] {
  if (zoom >= 8) return events; // No clustering at high zoom
  
  const clusters: (MapEvent & { lat: number; lng: number; cluster?: boolean; count?: number })[] = [];
  const clusterRadius = Math.max(0.1, 1.5 / Math.pow(2, zoom - 4)); // Adjust radius based on zoom
  
  for (const event of events) {
    let foundCluster = false;
    for (const cluster of clusters) {
      if (cluster.cluster) {
        const dist = Math.hypot(cluster.lat - event.lat, cluster.lng - event.lng);
        if (dist < clusterRadius) {
          cluster.count = (cluster.count || 1) + 1;
          // Update cluster position to average
          cluster.lat = (cluster.lat * (cluster.count - 1) + event.lat) / cluster.count;
          cluster.lng = (cluster.lng * (cluster.count - 1) + event.lng) / cluster.count;
          foundCluster = true;
          break;
        }
      }
    }
    if (!foundCluster) {
      clusters.push({ ...event, count: 1 });
    }
  }
  
  return clusters;
}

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

export function MapContainer({
  className,
  height = "600px",
  center = [0, 0],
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
    const markers = events.map((event) => ({
      ...event,
      // Usar coordenadas do evento se disponíveis, senão inferir da zona
      lat: event.y || (event.zoneId ? getZoneById(event.zoneId)?.y || 0 : 0),
      lng: event.x || (event.zoneId ? getZoneById(event.zoneId)?.x || 0 : 0),
    }));
    
    // Apply clustering if enabled
    if (showClustering) {
      return clusterEvents(markers, zoom);
    }
    return markers;
  }, [events, showEvents, showClustering, zoom]);

  // Handler para capturar a referência do mapa
  const setMapRef = (map: L.Map | null) => {
    mapRef.current = map;
  };

  // Handle map click for route drawing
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
        maxZoom={18}
        minZoom={2}
        maxBounds={[[15000, -15000], [-15000, 15000]]}
        maxBoundsViscosity={1.0}
      >
        {/* Mapa do jogo Albion Online (th.gl) - TileLayer oficial do jogo */}
        <TileLayer
          url="https://cdn.th.gl/albion-online/map-tiles/world/{z}/{x}/{y}.webp"
          attribution='Mapa: <a href="https://albiononline.th.gl" target="_blank">The Hidden Gaming Lair (th.gl)</a> | Dados: Albion Online'
          maxZoom={18}
          minZoom={2}
          tileSize={256}
          crossOrigin="anonymous"
          errorTileUrl="https://cdn.th.gl/albion-online/map-tiles/world/opengraph-image.jpg"
        />

        {/* Conexões entre zonas */}
        {showConnections && (
          <ZoneConnections zones={filteredZones} selectedZoneId={selectedZoneId} />
        )}

        {/* Polígonos das zonas */}
        {showZones && (
          <ZonePolygons
            zones={filteredZones}
            selectedZoneId={selectedZoneId}
            onZoneClick={onZoneClick ? (zone) => onZoneClick(zone) : undefined}
            onZoneHover={setHoveredZone}
          />
        )}

        {/* Marcadores de cidades */}
        {showCities && (
          <CityMarkers
            zones={filteredZones}
            selectedZoneId={selectedZoneId}
            onZoneClick={onZoneClick ? (zone) => onZoneClick(zone) : undefined}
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

      {/* Painel de informação da zona hoverada */}
      {hoveredZone && (
        <ZoneInfoPanel zone={hoveredZone} onClose={() => setHoveredZone(null)} />
      )}

      {/* Legenda */}
      <MapLegend />
    </div>
  );
}

// Componente para polígonos das zonas
function ZonePolygons({
  zones,
  selectedZoneId,
  onZoneClick,
  onZoneHover,
}: {
  zones: Zone[];
  selectedZoneId: string | null | undefined;
  onZoneClick?: ((zone: Zone) => void) | undefined;
  onZoneHover?: ((zone: Zone | null) => void) | undefined;
}) {
  return (
    <LayerGroup>
      {zones.map((zone) => {
        // Criar um polígono aproximado (hexágono) para a zona
        const radius = Math.max(8000, zone.tier * 2000); // Raio baseado no tier
        const isSelected = zone.id === selectedZoneId;

        return (
          <Polygon
            key={zone.id}
            positions={generateZonePolygon(zone.x, zone.y, radius, zone.type)}
            pathOptions={{
              color: isSelected ? "#FFD700" : getZoneTypeColor(zone.type),
              weight: isSelected ? 3 : 1.5,
              opacity: 0.8,
              fillColor: getZoneTypeColor(zone.type),
              fillOpacity: isSelected ? 0.3 : 0.15,
              dashArray: zone.type === "black" ? "5, 5" : undefined,
            }}
            eventHandlers={{
              click: () => onZoneClick?.(zone),
              mouseover: () => onZoneHover?.(zone),
              mouseout: () => onZoneHover?.(null),
            }}
          >
            <Tooltip
              direction="top"
              offset={[0, -10]}
              opacity={0.9}
              className="leaflet-tooltip-custom"
            >
              <div className="flex items-center gap-1 px-2 py-1 text-xs">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: getZoneTypeColor(zone.type) }}
                />
                <span className="font-medium">{zone.namePt}</span>
                <span className="text-muted-foreground">(T{zone.tier})</span>
              </div>
            </Tooltip>
          </Polygon>
        );
      })}
    </LayerGroup>
  );
}

// Helper para obter cor do tipo de zona
function getZoneTypeColor(type: Zone["type"]): string {
  return ZONE_TYPE_COLORS[type] ?? "#6B7280";
}

// Gerar polígono aproximado para a zona (hexágono)
function generateZonePolygon(
  centerX: number,
  centerY: number,
  radius: number,
  type: Zone["type"]
): [number, number][] {
  const points: [number, number][] = [];
  const sides = type === "city" ? 8 : type === "black" ? 6 : 5;
  for (let i = 0; i < sides; i++) {
    const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);
    points.push([y, x]); // Leaflet usa [lat, lng] = [y, x]
  }
  return points;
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
  onZoneClick?: ((zone: Zone) => void) | undefined;
}) {
  const cities = zones.filter((z) => z.type === "city" || z.type === "rest");

  return (
    <LayerGroup>
      {cities.map((zone) => {
        const isSelected = zone.id === selectedZoneId;
        const isCity = zone.type === "city";
        const size = isCity ? 16 : 10;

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
              click: () => onZoneClick?.(zone),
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
            <Popup>
              <CityPopupContent zone={zone} />
            </Popup>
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
            className="animate-pulse"
          >
            <Popup>
              <EventPopupContent event={event} />
            </Popup>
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
        >
          <Tooltip direction="top" offset={[0, -10]}>
            <div className="flex items-center gap-1 px-2 py-1 text-xs">
              {index === 0 ? <Circle className="h-3 w-3 text-green-400" /> : index === points.length - 1 ? <AlertCircle className="h-3 w-3 text-red-400" /> : <Circle className="h-3 w-3 text-primary" />}
              <span>{index === 0 ? "Início" : index === points.length - 1 ? "Fim" : `Ponto ${index + 1}`}</span>
            </div>
          </Tooltip>
        </CircleMarker>
      ))}
    </LayerGroup>
  );
}

// Controle de zoom personalizado
function ZoomControl() {
  const map = useMapEvents({
    zoomend: () => {},
  });
  // useMapEvents returns the map instance when used with an empty event object
  // But we need to use useMap for direct access
  // Let's use a different approach - use the map from context
  
  // Actually, useMapEvents with empty object returns the map methods
  // The issue is that getZoom might be called before map is ready
  // Let's use a safer approach with useMap
  
  return (
    <div className="leaflet-control-zoom leaflet-bar leaflet-control">
      <ZoomInButton />
      <ZoomOutButton />
    </div>
  );
}

// Separate components to avoid calling getZoom during render
function ZoomInButton() {
  const { zoomIn, getZoom, getMaxZoom } = useMapEvents({});
  
  const handleZoomIn = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    zoomIn();
  };

  // Safe guard: only disable if map is ready and we can read zoom
  let disabled = false;
  try {
    disabled = getZoom() >= getMaxZoom();
  } catch {
    disabled = false;
  }

  return (
    <button
      onClick={handleZoomIn}
      disabled={disabled}
      className="leaflet-control-zoom-in"
      aria-label="Zoom in"
      title="Aproximar"
    >
      <Zap className="h-4 w-4" />
    </button>
  );
}

function ZoomOutButton() {
  const { zoomOut, getZoom, getMinZoom } = useMapEvents({});
  
  const handleZoomOut = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    zoomOut();
  };

  let disabled = false;
  try {
    disabled = getZoom() <= getMinZoom();
  } catch {
    disabled = false;
  }

  return (
    <button
      onClick={handleZoomOut}
      disabled={disabled}
      className="leaflet-control-zoom-out"
      aria-label="Zoom out"
      title="Afastar"
    >
      <Zap className="h-4 w-4 rotate-90" />
    </button>
  );
}

// Popup de cidade
function CityPopupContent({ zone }: { zone: Zone }) {
  const isCity = zone.type === "city";

  return (
    <div className="min-w-[200px] p-2 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          {isCity ? <Crown className="h-5 w-5 text-gold" /> : <Home className="h-5 w-5 text-orange-400" />}
          {zone.namePt}
        </h3>
        <span
          className="px-2 py-0.5 rounded text-[10px] font-medium text-white"
          style={{ backgroundColor: ZONE_TYPE_COLORS[zone.type] }}
        >
          {zone.type === "city" ? "Cidade" : zone.type === "rest" ? "Descanso" : zone.type}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center gap-1 text-muted-foreground">
          <MapPin className="h-3 w-3" />
          <span>T{zone.tier} · {zone.biome}</span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <Users className="h-3 w-3" />
          <span>{zone.region}</span>
        </div>
      </div>

      {isCity && (
        <div className="flex flex-wrap gap-1">
          {zone.hasMarket && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-500/20 text-green-400 text-[10px]">
              <Zap className="h-2.5 w-2.5" /> Mercado
            </span>
          )}
          {zone.hasBank && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px]">
              <Home className="h-2.5 w-2.5" /> Banco
            </span>
          )}
          {zone.hasRepair && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px]">
              <Hammer className="h-2.5 w-2.5" /> Reparo
            </span>
          )}
          {zone.avalonPortal && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 text-[10px]">
              <Zap className="h-2.5 w-2.5" /> Portal Avalon
            </span>
          )}
          {zone.factionOutpost && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 text-red-400 text-[10px]">
              <Shield className="h-2.5 w-2.5" /> Posto de Facção
            </span>
          )}
        </div>
      )}

      {zone.resources.primary && (
        <div className="text-xs text-muted-foreground">
          <strong>Recursos:</strong> {zone.resources.primary} (primário), {zone.resources.secondary} (secundário), {zone.resources.tertiary} (terciário)
        </div>
      )}

      {zone.dungeonTypes.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <strong>Masmorras:</strong> {zone.dungeonTypes.join(", ")}
        </div>
      )}

      {zone.connectedZones.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <strong>Conexões:</strong> {zone.connectedZones.slice(0, 5).map((id) => getZoneById(id)?.namePt || id).join(", ")}
          {zone.connectedZones.length > 5 && ` +${zone.connectedZones.length - 5} mais`}
        </div>
      )}
    </div>
  );
}

// Popup de evento
function EventPopupContent({ event }: { event: MapEvent }) {
  const timeAgo = getTimeAgo(event.timestamp);

  return (
    <div className="min-w-[250px] p-2 space-y-2">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <div className="flex items-center gap-2">
          <Swords className="h-4 w-4 text-red-400" />
          <span className="font-medium">Combate {timeAgo}</span>
        </div>
        <span className="text-xs text-muted-foreground">#{event.id}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-red-500/10 rounded p-2">
          <div className="text-[10px] text-red-400 uppercase tracking-wider">Matador</div>
          <div className="font-medium text-white">{event.killer.name}</div>
          <div className="text-xs text-muted-foreground">{event.killer.guild}</div>
          {event.killer.alliance && (
            <div className="text-xs text-purple-400">{event.killer.alliance}</div>
          )}
          <div className="text-xs text-gold flex items-center gap-1">
            <Zap className="h-2.5 w-2.5" /> {event.killer.ip} IP
          </div>
          {event.killer.mainHand && (
            <div className="text-[10px] text-muted-foreground">{formatItemName(event.killer.mainHand)}</div>
          )}
        </div>

        <div className="bg-gray-500/10 rounded p-2">
          <div className="text-[10px] text-gray-400 uppercase tracking-wider">Vítima</div>
          <div className="font-medium text-white">{event.victim.name}</div>
          <div className="text-xs text-muted-foreground">{event.victim.guild}</div>
          {event.victim.alliance && (
            <div className="text-xs text-purple-400">{event.victim.alliance}</div>
          )}
          <div className="text-xs text-gold flex items-center gap-1">
            <Zap className="h-2.5 w-2.5" /> {event.victim.ip} IP
          </div>
          {event.victim.mainHand && (
            <div className="text-[10px] text-muted-foreground">{formatItemName(event.victim.mainHand)}</div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{event.participants} participantes</span>
        <span className="text-gold">{formatSilver(event.fame)} fama</span>
      </div>

      {event.zoneName && (
        <div className="text-xs text-muted-foreground flex items-center gap-1">
          <MapPin className="h-3 w-3" />
          {event.zoneName}
        </div>
      )}
    </div>
  );
}

// Painel de info da zona hoverada
function ZoneInfoPanel({ zone, onClose }: { zone: Zone; onClose: () => void }) {
  const connected = getConnectedZones(zone.id);

  return (
    <div
      className="fixed bottom-4 right-4 z-20 max-w-sm"
      style={{ width: "300px" }}
    >
      <div className="card-ornate p-4 shadow-xl animate-slide-in-right">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: ZONE_TYPE_COLORS[zone.type] }}
            />
            <div>
              <h4 className="font-semibold">{zone.namePt}</h4>
              <p className="text-xs text-muted-foreground">{zone.type} · T{zone.tier} · {zone.biome}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">✕</button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-1 text-muted-foreground">
            <MapPin className="h-3 w-3" />
            <span>{zone.region}</span>
          </div>
          <div className="flex items-center gap-1 text-muted-foreground">
            <Skull className="h-3 w-3" />
            <span>PvP: {getPvPLabel(zone.type)}</span>
          </div>
        </div>

        {zone.hasMarket && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-500/20 text-green-400 text-[10px]">
            <Zap className="h-2.5 w-2.5" /> Mercado
          </span>
        )}
        {zone.hasBank && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px]">
            <Home className="h-2.5 w-2.5" /> Banco
          </span>
        )}
        {zone.hasRepair && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px]">
            <Hammer className="h-2.5 w-2.5" /> Reparo
          </span>
        )}
        {zone.avalonPortal && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 text-[10px]">
            <Zap className="h-2.5 w-2.5" /> Portal Avalon
          </span>
        )}
        {zone.mistPortal && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-[10px]">
            <Cloud className="h-2.5 w-2.5" /> Portal Névoas
          </span>
        )}
        {zone.factionOutpost && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 text-red-400 text-[10px]">
            <Shield className="h-2.5 w-2.5" /> Posto de Facção
          </span>
        )}

        {connected.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-muted-foreground mb-1">Conexões:</p>
            <div className="flex flex-wrap gap-1">
              {connected.slice(0, 6).map((z) => (
                <span
                  key={z.id}
                  className="px-2 py-0.5 rounded text-[10px] text-muted-foreground bg-muted hover:bg-accent cursor-pointer"
                >
                  {z.namePt}
                </span>
              ))}
              {connected.length > 6 && (
                <span className="px-2 py-0.5 rounded text-[10px] text-muted-foreground">
                  +{connected.length - 6} mais
                </span>
              )}
            </div>
          </div>
        )}
      </div>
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
    <div className="fixed bottom-4 left-4 z-10 card-ornate p-3 shadow-lg max-w-xs">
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

// Utilitários
function getTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "agora";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}min`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

function getPvPLabel(type: Zone["type"]): string {
  switch (type) {
    case "city":
    case "rest":
    case "blue":
      return "Seguro";
    case "yellow":
      return "Flagging";
    case "red":
    case "black":
      return "Full Loot";
    default:
      return "Desconhecido";
  }
}

function formatItemName(type: string): string {
  // Simplificar nome do item
  return type
    .replace(/^T\d+_/, "")
    .replace(/@\d+$/, "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}