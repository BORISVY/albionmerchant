import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

interface MapStats {
  totalZones: number;
  cities: number;
  rests: number;
  blue: number;
  yellow: number;
  red: number;
  black: number;
  royal: number;
  outlands: number;
  avalon: number;
  roads: number;
  mists: number;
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
import {
  Filter,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sliders,
  Target,
  Users,
  Zap,
  Eye,
  EyeOff,
  Layers,
  Globe,
  Crown,
  Home,
  Skull,
  Shield,
  Flag,
  Settings,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Swords,
  Bell,
  BellOff,
  Clock,
  Map,
  Edit,
  Save,
  Trash2,
  Layers as LayersIcon,
  GitBranch,
  AlertTriangle,
  Check,
  X,
} from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MapContainer } from "@/components/map/MapContainer";
import { fetchRecentEvents, fetchBattles, MapEvent, GameInfoBattle, GameInfoBattlePlayer } from "@/lib/map-api";
import { ZONES, Zone, getZonesByType, getZonesByRegion, getZonesByTier } from "@/data/zones";
import { formatSilver, timeAgo } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/mapa")({
  head: () => pageHead("Mapa", "Mapa interativo do Albion Online com eventos em tempo real"),
  component: Mapa,
});

function Mapa() {
  // Estado do mapa
  const [mapCenter, setMapCenter] = useState<[number, number]>([0, 0]);
  const [mapZoom, setMapZoom] = useState(4);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);

  // Filtros
  const [filterType, setFilterType] = useState<Zone["type"] | "all">("all");
  const [filterRegion, setFilterRegion] = useState<Zone["region"] | "all">("all");
  const [filterTier, setFilterTier] = useState<number | "all">("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Exibição
  const [showEvents, setShowEvents] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [showCities, setShowCities] = useState(true);
  const [showConnections, setShowConnections] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showClustering, setShowClustering] = useState(true);
  const [enableNotifications, setEnableNotifications] = useState(false);

  // Filtro de tempo para eventos
  const [timeFilter, setTimeFilter] = useState<"5m" | "1h" | "24h" | "all">("all");

  // Notificações - zonas vigiadas
  const [watchedZones, setWatchedZones] = useState<Set<string>>(new Set());
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");

  // Rotas de gathering (desenho no mapa)
  const [drawingRoute, setDrawingRoute] = useState(false);
  const [routePoints, setRoutePoints] = useState<[number, number][]>([]);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);

  // Dados em tempo real
  const [events, setEvents] = useState<MapEvent[]>([]);
  const [battles, setBattles] = useState<GameInfoBattle[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingBattles, setLoadingBattles] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  // UI
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<"events" | "battles" | "zones" | "routes">("events");

  // Zonas filtradas para busca
  const filteredZones = useMemo(() => {
    let zones = ZONES;
    if (filterType !== "all") zones = zones.filter((z) => z.type === filterType);
    if (filterRegion !== "all") zones = zones.filter((z) => z.region === filterRegion);
    if (filterTier !== "all") zones = zones.filter((z) => z.tier === filterTier);
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      zones = zones.filter(
        (z) =>
          z.namePt.toLowerCase().includes(term) ||
          z.name.toLowerCase().includes(term) ||
          z.biome.toLowerCase().includes(term)
      );
    }
    return zones;
  }, [filterType, filterRegion, filterTier, searchTerm]);

  // Estatísticas
  const stats = useMemo<MapStats>(() => ({
    totalZones: ZONES.length,
    cities: ZONES.filter((z) => z.type === "city").length,
    rests: ZONES.filter((z) => z.type === "rest").length,
    blue: ZONES.filter((z) => z.type === "blue").length,
    yellow: ZONES.filter((z) => z.type === "yellow").length,
    red: ZONES.filter((z) => z.type === "red").length,
    black: ZONES.filter((z) => z.type === "black").length,
    royal: ZONES.filter((z) => z.region === "Royal").length,
    outlands: ZONES.filter((z) => z.region === "Outlands").length,
    avalon: ZONES.filter((z) => z.region === "Avalon").length,
    roads: ZONES.filter((z) => z.region === "Roads").length,
    mists: ZONES.filter((z) => z.region === "Mists").length,
  }), []);

  // Carregar eventos
  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const data = await fetchRecentEvents(200); // Buscar mais para filtrar
      let filtered = data;
      
      // Filtrar por tempo
      if (timeFilter !== "all") {
        const now = Date.now();
        const cutoff = timeFilter === "5m" ? 5 * 60 * 1000 : timeFilter === "1h" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
        filtered = data.filter(e => now - e.timestamp.getTime() < cutoff);
      }
      
      setEvents(filtered);
      setLastUpdate(new Date());
      
      // Verificar notificações para zonas vigiadas
      if (enableNotifications && notificationPermission === "granted" && watchedZones.size > 0) {
        checkNotifications(filtered);
      }
    } catch (error) {
      toast.error("Falha ao carregar eventos");
    } finally {
      setLoadingEvents(false);
    }
  }, [timeFilter, enableNotifications, watchedZones, notificationPermission]);

  // Carregar batalhas
  const loadBattles = useCallback(async () => {
    setLoadingBattles(true);
    try {
      const data = await fetchBattles();
      setBattles(data);
    } catch (error) {
      toast.error("Falha ao carregar batalhas");
    } finally {
      setLoadingBattles(false);
    }
  }, []);

  // Auto-refresh
  useEffect(() => {
    if (!autoRefresh) return;
    loadEvents();
    const interval = setInterval(loadEvents, 60000); // A cada minuto
    return () => clearInterval(interval);
  }, [autoRefresh, loadEvents]);

  // Carregar batalhas na inicialização
  useEffect(() => {
    loadBattles();
  }, [loadBattles]);

  // Verificar permissão de notificação ao montar
  useEffect(() => {
    if ("Notification" in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  // Salvar rotas no localStorage
  useEffect(() => {
    try {
      localStorage.setItem("albion-saved-routes", JSON.stringify(savedRoutes));
    } catch {}
  }, [savedRoutes]);

  // Carregar rotas salvas do localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("albion-saved-routes");
      if (stored) {
        const parsed = JSON.parse(stored);
        setSavedRoutes(parsed.map((r: any) => ({
          ...r,
          createdAt: new Date(r.createdAt),
        })));
      }
    } catch {}
  }, []);

  // Centralizar em zona selecionada
  const handleZoneClick = useCallback((zone: Zone) => {
    setSelectedZone(zone);
    setMapCenter([zone.y, zone.x]);
    setMapZoom(7);
  }, []);

  // Centralizar no evento
  const handleEventClick = useCallback((event: MapEvent) => {
    if (event.zoneId) {
      const zone = ZONES.find((z) => z.id === event.zoneId);
      if (zone) {
        handleZoneClick(zone);
      }
    }
    setMapCenter([event.lat || event.y, event.lng || event.x]);
    setMapZoom(8);
  }, []);

  // Centralizar na batalha (aproximado)
  const handleBattleClick = useCallback((battle: GameInfoBattle) => {
    // Batalhas não têm coordenadas exatas, mostrar no centro do mapa
    setMapCenter([0, 0]);
    setMapZoom(5);
  }, []);

  // Solicitar permissão de notificação
  const requestNotificationPermission = useCallback(async () => {
    if (!("Notification" in window)) {
      toast.error("Seu navegador não suporta notificações");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === "granted") {
      toast.success("Notificações ativadas!");
    } else {
      toast.error("Permissão de notificação negada");
    }
  }, []);

  // Verificar notificações para zonas vigiadas
  const checkNotifications = useCallback((newEvents: MapEvent[]) => {
    for (const event of newEvents) {
      if (event.zoneId && watchedZones.has(event.zoneId)) {
        const zone = ZONES.find(z => z.id === event.zoneId);
        new Notification(`⚔️ Combate em ${zone?.namePt || event.zoneId}`, {
          body: `${event.killer.name} matou ${event.victim.name} (${formatSilver(event.fame)} fama)`,
          icon: "/favicon.ico",
          tag: `event-${event.id}`,
        });
      }
    }
  }, [watchedZones]);

  // Toggle zona vigiada
  const toggleWatchedZone = useCallback((zoneId: string) => {
    setWatchedZones(prev => {
      const next = new Set(prev);
      if (next.has(zoneId)) {
        next.delete(zoneId);
        toast.info("Zona removida da vigilância");
      } else {
        next.add(zoneId);
        toast.success("Zona adicionada à vigilância");
      }
      return next;
    });
  }, []);

  // Rotas de gathering
  const handleMapClick = useCallback((lat: number, lng: number) => {
    if (drawingRoute) {
      setRoutePoints(prev => [...prev, [lat, lng]]);
    }
  }, [drawingRoute]);

  const startDrawingRoute = useCallback(() => {
    setDrawingRoute(true);
    setRoutePoints([]);
    toast.info("Clique no mapa para adicionar pontos da rota. Clique em 'Salvar' quando terminar.");
  }, []);

  const cancelDrawingRoute = useCallback(() => {
    setDrawingRoute(false);
    setRoutePoints([]);
    toast.info("Desenho de rota cancelado");
  }, []);

  const saveRoute = useCallback(async () => {
    if (routePoints.length < 2) {
      toast.error("Adicione pelo menos 2 pontos para salvar a rota");
      return;
    }
    
    const actor = (await import("@/lib/actor")).readActor() || "Anônimo";
    const zoneIds = routePoints.map(([lat, lng]) => {
      // Encontrar zona mais próxima
      let closest: Zone | null = null;
      let minDist = Infinity;
      for (const zone of ZONES) {
        const dist = Math.hypot(zone.y - lat, zone.x - lng);
        if (dist < minDist) {
          minDist = dist;
          closest = zone;
        }
      }
      return closest?.id || "";
    }).filter(Boolean);

    const newRoute: SavedRoute = {
      id: crypto.randomUUID(),
      name: `Rota ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
      points: routePoints,
      color: `hsl(${Math.random() * 360}, 70%, 50%)`,
      createdAt: new Date(),
      createdBy: actor,
      zoneIds,
    };

    setSavedRoutes(prev => [...prev, newRoute]);
    setDrawingRoute(false);
    setRoutePoints([]);
    toast.success("Rota salva com sucesso!");
  }, [routePoints]);

  const deleteRoute = useCallback((routeId: string) => {
    setSavedRoutes(prev => prev.filter(r => r.id !== routeId));
    toast.info("Rota excluída");
  }, []);

  // Limpar filtros
  const clearFilters = () => {
    setFilterType("all");
    setFilterRegion("all");
    setFilterTier("all");
    setSearchTerm("");
  };

  const hasActiveFilters = filterType !== "all" || filterRegion !== "all" || filterTier !== "all" || searchTerm;

  return (
    <AppLayout
      title="Mapa"
      subtitle="Mapa interativo do Albion Online com eventos em tempo real"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden md:flex"
          >
            {sidebarOpen ? <ChevronLeft /> : <ChevronRight />}
          </Button>
          <Button variant="outline" size="sm" onClick={loadEvents} disabled={loadingEvents}>
            <RefreshCw className={`h-4 w-4 ${loadingEvents ? "animate-spin" : ""}`} />
          </Button>
        </div>
      }
    >
      <div className="flex h-[calc(100vh-200px)] min-h-[500px] gap-4">
        {/* Sidebar Esquerda - Filtros e Lista */}
        <aside
          className={`
            flex-shrink-0 transition-all duration-300 overflow-hidden
            ${sidebarOpen ? "w-80" : "w-16"}
          `}
        >
          <div className="h-full flex flex-col card-ornate">
            {/* Header do sidebar */}
            <div className="p-3 border-b border-border flex items-center justify-between">
              <h3 className={sidebarOpen ? "font-semibold" : "hidden"}>Controles</h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className={sidebarOpen ? "" : "mx-auto"}
              >
                {sidebarOpen ? <ChevronLeft /> : <ChevronRight />}
              </Button>
            </div>

            {sidebarOpen && (
              <ScrollArea className="flex-1 p-3 space-y-4">
                {/* Estatísticas rápidas */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <StatCard value={stats.cities} label="Cidades" icon={<Crown />} color="text-gold" />
                  <StatCard value={stats.rests} label="Descansos" icon={<Home />} color="text-orange-400" />
                  <StatCard value={stats.blue + stats.yellow + stats.red + stats.black} label="Zonas" icon={<MapPin />} color="text-primary" />
                </div>

                <Separator />

                {/* Filtros */}
                <div className="space-y-3">
                  <Label className="flex items-center gap-1 text-sm font-medium">
                    <Filter className="h-3.5 w-3.5" />
                    Filtros
                  </Label>

                  <div className="space-y-2">
                    {/* Busca */}
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Buscar zona..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8 text-sm"
                      />
                    </div>

                    {/* Tipo de zona */}
                    <Select value={filterType} onValueChange={(v) => setFilterType(v as Zone["type"] | "all")}>
                      <SelectTrigger className="text-sm">
                        <SelectValue placeholder="Tipo de zona" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os tipos</SelectItem>
                        <SelectItem value="city">Cidades</SelectItem>
                        <SelectItem value="rest">Descansos</SelectItem>
                        <SelectItem value="blue">Azuis (Seguras)</SelectItem>
                        <SelectItem value="yellow">Amarelas (Flagging)</SelectItem>
                        <SelectItem value="red">Vermelhas (Full Loot)</SelectItem>
                        <SelectItem value="black">Pretas (Full Loot)</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Região */}
                    <Select value={filterRegion} onValueChange={(v) => setFilterRegion(v as Zone["region"] | "all")}>
                      <SelectTrigger className="text-sm">
                        <SelectValue placeholder="Região" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas as regiões</SelectItem>
                        <SelectItem value="Royal">Continente Real</SelectItem>
                        <SelectItem value="Outlands">Terras Distantes</SelectItem>
                        <SelectItem value="Avalon">Avalon</SelectItem>
                        <SelectItem value="Roads">Estradas de Avalon</SelectItem>
                        <SelectItem value="Mists">Névoas</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Tier */}
                    <Select value={filterTier === "all" ? "all" : String(filterTier)} onValueChange={(v) => setFilterTier(v === "all" ? "all" : Number(v))}>
                      <SelectTrigger className="text-sm">
                        <SelectValue placeholder="Tier" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os tiers</SelectItem>
                        {[3, 4, 5, 6, 7, 8].map((t) => (
                          <SelectItem key={t} value={String(t)}>Tier {t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {hasActiveFilters && (
                      <Button variant="outline" size="sm" className="w-full" onClick={clearFilters}>
                        Limpar filtros
                      </Button>
                    )}
                  </div>

                  <Separator />

                  {/* Opções de exibição */}
                  <Label className="flex items-center gap-1 text-sm font-medium">
                    <Eye className="h-3.5 w-3.5" />
                    Exibir
                  </Label>
                  <div className="space-y-2">
                    <ToggleOption
                      label="Zonas"
                      checked={showZones}
                      onChange={setShowZones}
                    />
                    <ToggleOption
                      label="Cidades/Descansos"
                      checked={showCities}
                      onChange={setShowCities}
                    />
                    <ToggleOption
                      label="Eventos recentes"
                      checked={showEvents}
                      onChange={setShowEvents}
                    />
                    <ToggleOption
                      label="Conexões entre zonas"
                      checked={showConnections}
                      onChange={setShowConnections}
                    />
                    <ToggleOption
                      label="Auto-atualizar (1min)"
                      checked={autoRefresh}
                      onChange={setAutoRefresh}
                    />
                    <ToggleOption
                      label="Agrupar eventos (clustering)"
                      checked={showClustering}
                      onChange={setShowClustering}
                    />
                  </div>
                </div>

                <Separator />

                {/* Filtro de tempo */}
                <div className="space-y-3">
                  <Label className="flex items-center gap-1 text-sm font-medium">
                    <Clock className="h-3.5 w-3.5" />
                    Filtro de Tempo
                  </Label>
                  <Select value={timeFilter} onValueChange={(v) => setTimeFilter(v as "5m" | "1h" | "24h" | "all")}>
                    <SelectTrigger className="text-sm">
                      <SelectValue placeholder="Período" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todo o histórico</SelectItem>
                      <SelectItem value="24h">Últimas 24h</SelectItem>
                      <SelectItem value="1h">Última 1h</SelectItem>
                      <SelectItem value="5m">Últimos 5min</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                {/* Notificações */}
                <div className="space-y-3">
                  <Label className="flex items-center gap-1 text-sm font-medium">
                    <Bell className="h-3.5 w-3.5" />
                    Notificações de Combate
                  </Label>
                  <div className="space-y-2">
                    <ToggleOption
                      label="Ativar notificações"
                      checked={enableNotifications}
                      onChange={(v) => {
                        if (v && notificationPermission !== "granted") {
                          requestNotificationPermission();
                        }
                        setEnableNotifications(v);
                      }}
                    />
                    {notificationPermission !== "granted" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={requestNotificationPermission}
                      >
                        <Bell className="h-3.5 w-3.5 mr-1" />
                        Permitir notificações
                      </Button>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Receba alertas quando houver combates nas zonas vigiadas
                    </p>
                  </div>
                </div>

                <Separator />

                {/* Rotas de Gathering */}
                <div className="space-y-3">
                  <Label className="flex items-center gap-1 text-sm font-medium">
                    <Map className="h-3.5 w-3.5" />
                    Rotas de Gathering
                  </Label>
                  <div className="space-y-2">
                    {!drawingRoute ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={startDrawingRoute}
                      >
                        <GitBranch className="h-3.5 w-3.5 mr-1" />
                        Desenhar nova rota
                      </Button>
                    ) : (
                      <div className="space-y-2">
                        <Button variant="outline" size="sm" className="w-full" onClick={saveRoute}>
                          <Save className="h-3.5 w-3.5 mr-1" />
                          Salvar rota ({routePoints.length} pts)
                        </Button>
                        <Button variant="ghost" size="sm" className="w-full" onClick={cancelDrawingRoute}>
                          <X className="h-3.5 w-3.5 mr-1" />
                          Cancelar
                        </Button>
                        <p className="text-xs text-muted-foreground text-center">
                          Clique no mapa para adicionar pontos
                        </p>
                      </div>
                    )}
                    {savedRoutes.length > 0 && (
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        <p className="text-xs text-muted-foreground">Rotas salvas ({savedRoutes.length})</p>
                        {savedRoutes.map((route) => (
                          <button
                            key={route.id}
                            onClick={() => {
                              setRoutePoints(route.points);
                              setDrawingRoute(true);
                            }}
                            className="w-full text-left p-2 rounded border border-border hover:bg-accent transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: route.color }} />
                              <span className="text-sm truncate">{route.name}</span>
                            </div>
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); deleteRoute(route.id); }}>
                              <Trash2 className="h-3 w-3 text-red-400" />
                            </Button>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Lista de zonas filtradas */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label className="flex items-center gap-1 text-sm font-medium">
                      <Layers className="h-3.5 w-3.5" />
                      Zonas ({filteredZones.length})
                    </Label>
                  </div>
                  <ScrollArea className="max-h-64">
                    <div className="space-y-1">
                      {filteredZones.slice(0, 50).map((zone) => (
                        <ZoneListItem
                          key={zone.id}
                          zone={zone}
                          selected={selectedZone?.id === zone.id}
                          onClick={() => handleZoneClick(zone)}
                          isWatched={watchedZones.has(zone.id)}
                          onToggleWatch={toggleWatchedZone}
                        />
                      ))}
                      {filteredZones.length > 50 && (
                        <p className="text-xs text-muted-foreground text-center py-2">
                          +{filteredZones.length - 50} zonas (refine a busca)
                        </p>
                      )}
                    </div>
                  </ScrollArea>
                </div>
              </ScrollArea>
            )}
          </div>
        </aside>

        {/* Mapa Principal */}
        <div className="flex-1 min-w-0 relative">
          <MapContainer
            center={mapCenter}
            zoom={mapZoom}
            selectedZoneId={selectedZone?.id || null}
            onZoneClick={handleZoneClick}
            events={events}
            showEvents={showEvents}
            showZones={showZones}
            showCities={showCities}
            showConnections={showConnections}
            filterType={filterType}
            filterRegion={filterRegion}
            filterTier={filterTier}
            showClustering={showClustering}
            savedRoutes={savedRoutes}
            drawingRoute={drawingRoute}
            routePoints={routePoints}
            onMapClick={handleMapClick}
            watchedZones={watchedZones}
            className="h-full w-full rounded-lg border border-border"
          />

          {/* Zona selecionada - painel lateral (não sobrepõe o mapa) */}
          {selectedZone && (
            <SelectedZonePanel zone={selectedZone} onClose={() => setSelectedZone(null)} />
          )}

          {/* Status de atualização - canto inferior direito, sobre o mapa */}
          <div className="absolute bottom-4 right-4 z-50 flex items-center gap-2 pointer-events-none">
            <div className="card-ornate px-3 py-1.5 flex items-center gap-2 text-xs pointer-events-auto">
              <div
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: autoRefresh ? "#22C55E" : "#6B7280" }}
              />
              <span className="text-muted-foreground">
                {lastUpdate
                  ? `Atualizado ${timeAgo(lastUpdate.toISOString())}`
                  : "Carregando..."}
              </span>
              {loadingEvents && <Loader2 className="h-3 w-3 animate-spin" />}
            </div>
          </div>
        </div>

        {/* Sidebar Direita - Feed de Eventos/Batalhas */}
        <aside className="w-80 flex-shrink-0 hidden lg:block">
          <div className="h-full card-ornate flex flex-col">
            <div className="p-3 border-b border-border">
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "events" | "battles" | "zones")} className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="events">
                    <Swords className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Eventos</span>
                    <Badge variant="secondary" className="ml-1">{events.length}</Badge>
                  </TabsTrigger>
                  <TabsTrigger value="battles">
                    <Users className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Batalhas</span>
                    <Badge variant="secondary" className="ml-1">{battles.length}</Badge>
                  </TabsTrigger>
                  <TabsTrigger value="zones">
                    <Globe className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Resumo</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <ScrollArea className="flex-1 p-3">
              {activeTab === "events" && (
                <EventFeed
                  events={events}
                  loading={loadingEvents}
                  onEventClick={handleEventClick}
                />
              )}

              {activeTab === "battles" && (
                <BattleFeed
                  battles={battles}
                  loading={loadingBattles}
                  onBattleClick={handleBattleClick}
                />
              )}

              {activeTab === "zones" && (
                <ZoneSummary stats={stats} />
              )}
            </ScrollArea>
          </div>
        </aside>
      </div>
    </AppLayout>
  );
}

// Componentes auxiliares

function StatCard({ value, label, icon, color }: { value: number; label: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className={`h-5 w-5 mx-auto ${color}`}>{icon}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  );
}

function ToggleOption({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <span className="text-sm">{label}</span>
    </label>
  );
}

function ZoneListItem({ zone, selected, onClick, isWatched, onToggleWatch }: { zone: Zone; selected: boolean; onClick: () => void; isWatched: boolean; onToggleWatch: (zoneId: string) => void }) {
  const typeColors = {
    city: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    rest: "bg-orange-500/20 text-orange-400 border-orange-500/30",
    blue: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    yellow: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    red: "bg-red-500/20 text-red-400 border-red-500/30",
    black: "bg-gray-700/20 text-gray-400 border-gray-600/30",
  };

  return (
    <button
      onClick={onClick}
      className={`
        w-full text-left p-2 rounded-lg border transition-all
        ${selected ? "bg-accent border-primary/50" : "hover:bg-muted/50"}
        ${typeColors[zone.type]}
      `}
    >
      <div className="flex items-center gap-2">
        <span className="font-medium truncate">{zone.namePt}</span>
        <Badge variant="outline" className="text-[10px] h-4 px-1.5">
          T{zone.tier}
        </Badge>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5 p-0 ml-auto"
          onClick={(e) => { e.stopPropagation(); onToggleWatch(zone.id); }}
          title={isWatched ? "Remover da vigilância" : "Adicionar à vigilância"}
        >
          {isWatched ? <Bell className="h-3.5 w-3.5 text-yellow-400" /> : <BellOff className="h-3.5 w-3.5 text-muted-foreground" />}
        </Button>
      </div>
      <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
        <span>{zone.biome}</span>
        <span>·</span>
        <span>{zone.region}</span>
        {zone.hasMarket && <span className="text-green-400">🏪</span>}
        {zone.hasBank && <span className="text-blue-400">🏦</span>}
        {zone.avalonPortal && <span className="text-purple-400">🌀</span>}
      </div>
    </button>
  );
}

function EventFeed({ events, loading, onEventClick }: { events: MapEvent[]; loading: boolean; onEventClick: (e: MapEvent) => void }) {
  if (loading && events.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Swords className="h-10 w-10 mx-auto mb-2 opacity-50" />
        <p>Nenhum evento recente</p>
        <p className="text-xs">Os eventos aparecem conforme acontecem no jogo</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((event) => (
        <EventFeedItem key={event.id} event={event} onClick={() => onEventClick(event)} />
      ))}
    </div>
  );
}

function EventFeedItem({ event, onClick }: { event: MapEvent; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left p-3 rounded-lg border border-border hover:bg-accent transition-colors group"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-2 h-2 rounded-full bg-red-500 mt-1 flex-shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-sm">
              <span className="font-medium truncate">{event.killer.name}</span>
              <span className="text-muted-foreground">matou</span>
              <span className="font-medium truncate text-red-400">{event.victim.name}</span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
              <span>{event.killer.guild}</span>
              {event.killer.alliance && <span className="text-purple-400">[{event.killer.alliance}]</span>}
              <span className="text-gold flex items-center gap-1">
                <Zap className="h-2.5 w-2.5" /> {event.killer.ip} IP
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span className="text-gold font-medium text-sm">{formatSilver(event.fame)}</span>
          <span className="text-[10px] text-muted-foreground">{timeAgo(event.timestamp.toISOString())}</span>
        </div>
      </div>

      {event.zoneName && (
        <div className="mt-2 pt-2 border-t border-border/50 flex items-center gap-1 text-[10px] text-muted-foreground">
          <MapPin className="h-3 w-3" />
          <span>{event.zoneName}</span>
          <span className="text-primary">{event.participants} jogadores</span>
        </div>
      )}
    </button>
  );
}

function BattleFeed({ battles, loading, onBattleClick }: { battles: GameInfoBattle[]; loading: boolean; onBattleClick: (b: GameInfoBattle) => void }) {
  if (loading && battles.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (battles.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Users className="h-10 w-10 mx-auto mb-2 opacity-50" />
        <p>Nenhuma batalha recente</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {battles.slice(0, 20).map((battle) => (
        <BattleFeedItem key={battle.id} battle={battle} onClick={() => onBattleClick(battle)} />
      ))}
    </div>
  );
}

function BattleFeedItem({ battle, onClick }: { battle: GameInfoBattle; onClick: () => void }) {
  const startTime = new Date(battle.startTime);
  const duration = battle.endTime ? Math.round((new Date(battle.endTime).getTime() - startTime.getTime()) / 60000) : 0;
  const totalPlayers = Object.keys(battle.players).length;
  const totalKills = Object.values(battle.players).reduce((sum, p) => sum + p.kills, 0);

  // Top guilds
  const playerValues = (Object.values(battle.players) as GameInfoBattlePlayer[]).filter((p): p is GameInfoBattlePlayer => Boolean(p));
  const guildStats: Record<string, { kills: number; deaths: number; players: number }> = {};
  for (const p of playerValues) {
    const entry = guildStats[p.guildName] ?? { kills: 0, deaths: 0, players: 0 };
    entry.kills += p.kills;
    entry.deaths += p.deaths;
    entry.players += 1;
    guildStats[p.guildName] = entry;
  }

  const topGuilds = Object.entries(guildStats)
    .sort((a, b) => b[1].kills - a[1].kills)
    .slice(0, 3);

  return (
    <button
      onClick={onClick}
      className="w-full text-left p-3 rounded-lg border border-border hover:bg-accent transition-colors"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <span className="font-medium">Batalha #{battle.id}</span>
        </div>
        <span className="text-xs text-muted-foreground">{timeAgo(startTime.toISOString())}</span>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        <div className="rounded bg-muted/50 p-2">
          <div className="text-lg font-bold">{battle.totalKills}</div>
          <div className="text-[10px] text-muted-foreground">Kills</div>
        </div>
        <div className="rounded bg-muted/50 p-2">
          <div className="text-lg font-bold">{totalPlayers}</div>
          <div className="text-[10px] text-muted-foreground">Jogadores</div>
        </div>
        <div className="rounded bg-muted/50 p-2">
          <div className="text-lg font-bold">{formatSilver(battle.totalFame)}</div>
          <div className="text-[10px] text-muted-foreground">Fama</div>
        </div>
        <div className="rounded bg-muted/50 p-2">
          <div className="text-lg font-bold">{duration}min</div>
          <div className="text-[10px] text-muted-foreground">Duração</div>
        </div>
      </div>

      {topGuilds.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {topGuilds.map(([guild, stats]) => (
            <Badge key={guild} variant="outline" className="text-[10px]">
              {guild} ({stats.kills}K/{stats.deaths}D)
            </Badge>
          ))}
        </div>
      )}
    </button>
  );
}

function ZoneSummary({ stats }: { stats: MapStats }) {
  return (
    <div className="space-y-4">
      <div>
        <h4 className="font-medium mb-2 flex items-center gap-1">
          <Globe className="h-4 w-4" />
          Por Região
        </h4>
        <div className="space-y-1">
          <StatRow label="Continente Real" value={stats.royal} color="text-blue-400" />
          <StatRow label="Terras Distantes" value={stats.outlands} color="text-gray-400" />
          <StatRow label="Avalon" value={stats.avalon} color="text-purple-400" />
          <StatRow label="Estradas de Avalon" value={stats.roads} color="text-pink-400" />
          <StatRow label="Névoas" value={stats.mists} color="text-indigo-400" />
        </div>
      </div>

      <Separator />

      <div>
        <h4 className="font-medium mb-2 flex items-center gap-1">
          <Shield className="h-4 w-4" />
          Por Tipo de PvP
        </h4>
        <div className="space-y-1">
          <StatRow label="Cidades (Seguro)" value={stats.cities} icon={<Crown />} color="text-gold" />
          <StatRow label="Descansos (Seguro)" value={stats.rests} icon={<Home />} color="text-orange-400" />
          <StatRow label="Azuis (Seguro)" value={stats.blue} icon={<Shield />} color="text-blue-400" />
          <StatRow label="Amarelas (Flagging)" value={stats.yellow} icon={<Flag />} color="text-yellow-400" />
          <StatRow label="Vermelhas (Full Loot)" value={stats.red} icon={<Skull />} color="text-red-400" />
          <StatRow label="Pretas (Full Loot)" value={stats.black} icon={<Skull />} color="text-gray-400" />
        </div>
      </div>

      <Separator />

      <div className="text-sm text-muted-foreground">
        <p className="mb-2"><strong>Total:</strong> {stats.totalZones} zonas mapeadas</p>
        <p className="text-xs">Dados baseados no albiondatabase.com e gameinfo.albiononline.com</p>
        <p className="text-xs mt-2">Clique em uma zona no mapa para ver detalhes completos</p>
      </div>
    </div>
  );
}

function StatRow({ label, value, color, icon }: { label: string; value: number; color?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        {icon}
        <span>{label}</span>
      </div>
      <span className="font-mono font-semibold">{value}</span>
    </div>
  );
}

function SelectedZonePanel({ zone, onClose }: { zone: Zone; onClose: () => void }) {
  const connected = ZONES.filter((z) => zone.connectedZones.includes(z.id));

  return (
    <div className="absolute bottom-4 right-4 z-50 max-w-sm w-full animate-slide-up">
      <div className="card-ornate p-4 shadow-xl border border-border">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-current" style={{ color: getZoneColor(zone.type) }} />
            <div>
              <h4 className="font-semibold">{zone.namePt}</h4>
              <p className="text-xs text-muted-foreground">{zone.type} · T{zone.tier} · {zone.biome}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">✕</button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1">
          {zone.hasMarket && <ServiceBadge icon={<Zap />} label="Mercado" color="green" />}
          {zone.hasBank && <ServiceBadge icon={<Home />} label="Banco" color="blue" />}
          {zone.hasRepair && <ServiceBadge icon={<Settings />} label="Reparo" color="amber" />}
          {zone.avalonPortal && <ServiceBadge icon={<Target />} label="Portal Avalon" color="purple" />}
          {zone.mistPortal && <ServiceBadge icon={<Target />} label="Portal Névoas" color="indigo" />}
          {zone.factionOutpost && <ServiceBadge icon={<Shield />} label="Posto Facção" color="red" />}
        </div>

        {zone.resources.primary && (
          <div className="mt-3 text-xs text-muted-foreground">
            <strong>Recursos:</strong> {zone.resources.primary} / {zone.resources.secondary} / {zone.resources.tertiary}
          </div>
        )}

        {zone.dungeonTypes.length > 0 && (
          <div className="mt-2 text-xs text-muted-foreground">
            <strong>Masmorras:</strong> {zone.dungeonTypes.join(", ")}
          </div>
        )}

        {connected.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-muted-foreground mb-1">Conexões:</p>
            <div className="flex flex-wrap gap-1">
              {connected.slice(0, 8).map((z) => (
                <span
                  key={z.id}
                  className="px-2 py-0.5 rounded text-[10px] text-muted-foreground bg-muted hover:bg-accent cursor-pointer"
                >
                  {z.namePt}
                </span>
              ))}
              {connected.length > 8 && (
                <span className="px-2 py-0.5 rounded text-[10px] text-muted-foreground">
                  +{connected.length - 8} mais
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ServiceBadge({ icon, label, color }: { icon: React.ReactNode; label: string; color: string }) {
  const colors = {
    green: "bg-green-500/20 text-green-400",
    blue: "bg-blue-500/20 text-blue-400",
    amber: "bg-amber-500/20 text-amber-400",
    purple: "bg-purple-500/20 text-purple-400",
    indigo: "bg-indigo-500/20 text-indigo-400",
    red: "bg-red-500/20 text-red-400",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${colors[color as keyof typeof colors]} text-[10px]`}>
      <span className="h-2.5 w-2.5">{icon}</span> {label}
    </span>
  );
}

function getZoneColor(type: Zone["type"]): string {
  const colors = {
    city: "#FFD700",
    rest: "#FFA500",
    blue: "#3B82F6",
    yellow: "#FBBF24",
    red: "#EF4444",
    black: "#1F2937",
  };
  return colors[type];
}