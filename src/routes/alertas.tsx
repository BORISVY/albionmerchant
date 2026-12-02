import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Bell,
  BellOff,
  Clock,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Target,
  Trash2,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, ProfitText } from "@/components/shared";
import {
  useCreatePriceAlert,
  useDeletePriceAlert,
  useItems,
  usePriceAlerts,
  useUpdatePriceAlert,
  useCheckPriceAlerts,
  type PriceAlert,
} from "@/lib/queries";
import { formatSilver, timeAgo, QUALITIES } from "@/lib/albion";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/alertas")({
  head: () => pageHead("Alertas de Preço", "Receba avisos quando um item atingir o preço alvo."),
  component: Alertas,
});

type AlertType = "buy_below" | "sell_above";

function Alertas() {
  const { data: items } = useItems();
  const alerts = usePriceAlerts();
  const create = useCreatePriceAlert();
  const update = useUpdatePriceAlert();
  const remove = useDeletePriceAlert();
  const triggered = useCheckPriceAlerts();

  const allItems = items ?? [];
  const allAlerts = alerts.data ?? [];

  const [open, setOpen] = useState(false);
  const [newAlert, setNewAlert] = useState<{
    itemId: number | undefined;
    cityId: number | undefined;
    quality: number;
    alertType: AlertType;
    targetPrice: string;
  }>({
    itemId: undefined,
    cityId: undefined,
    quality: 1,
    alertType: "buy_below",
    targetPrice: "",
  });
  const [filter, setFilter] = useState<{ itemId?: number; cityId?: number; isActive?: boolean }>({});

  const filteredAlerts = useMemo(() => {
    return allAlerts.filter((a) => {
      if (filter.itemId !== undefined && a.item_id !== filter.itemId) return false;
      if (filter.cityId !== undefined && a.city_id !== filter.cityId) return false;
      if (filter.isActive !== undefined && a.is_active !== filter.isActive!) return false;
      return true;
    });
  }, [allAlerts, filter]);

  const itemMap = useMemo(
    () => new Map(allItems.map((i) => [i.id, i])),
    [allItems]
  );
  const cityMap = useMemo(
    () => new Map(
      [
        { id: 1, name_pt: "Caerleon", is_black_market: false },
        { id: 2, name_pt: "Bridgewatch", is_black_market: false },
        { id: 3, name_pt: "Fort Sterling", is_black_market: false },
        { id: 4, name_pt: "Lymhurst", is_black_market: false },
        { id: 5, name_pt: "Martlock", is_black_market: false },
        { id: 6, name_pt: "Thetford", is_black_market: false },
      ].map((c) => [c.id, c])
    ),
    []
  );

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newAlert.itemId || !newAlert.cityId || !newAlert.targetPrice) {
      toast.error("Preencha todos os campos.");
      return;
    }
    const price = Number(newAlert.targetPrice);
    if (!price || price <= 0) {
      toast.error("Informe um preço válido.");
      return;
    }
    try {
      await create.mutateAsync({
        item_id: newAlert.itemId,
        city_id: newAlert.cityId,
        quality: newAlert.quality,
        alert_type: newAlert.alertType,
        target_price: price,
      });
      setOpen(false);
      setNewAlert({
        itemId: undefined,
        cityId: undefined,
        quality: 1,
        alertType: "buy_below",
        targetPrice: "",
      });
      toast.success("Alerta criado com sucesso.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao criar alerta.");
    }
  }

  async function handleToggle(alert: PriceAlert) {
    try {
      await update.mutateAsync({
        id: alert.id,
        patch: { is_active: !alert.is_active },
      });
      toast.success(alert.is_active ? "Alerta desativado." : "Alerta ativado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao atualizar alerta.");
    }
  }

  async function handleDelete(id: string) {
    try {
      await remove.mutateAsync(id);
      toast.success("Alerta excluído.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao excluir alerta.");
    }
  }

  return (
    <AppLayout title="Alertas de Preço" subtitle="Receba avisos quando um item atingir o preço alvo" actions={
      <Button onClick={() => setOpen(true)}>
        <Bell />
        {open ? "Fechar" : "Novo alerta"}
      </Button>
    }>
      {/* Barra de gatilhos ativos */}
      {triggered.length > 0 && (
        <div className="bg-warning/10 border border-warning/50 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <Bell className="h-4 w-4 text-warning animate-pulse" />
            <span className="font-medium text-warning">
              {triggered.length} alerta{triggered.length > 1 ? "s" : ""} atingido{triggered.length > 1 ? "s" : ""}!
            </span>
          </div>
          <div className="space-y-1">
            {triggered.slice(0, 5).map((a) => {
              const item = itemMap.get(a.item_id);
              const city = cityMap.get(a.city_id);
              return (
                <div key={a.id} className="text-xs text-muted-foreground">
                  {item?.name_pt ?? a.item_id} · {city?.name_pt ?? a.city_id} ·
                  {a.alert_type === "buy_below" ? "Compra abaixo de" : "Venda acima de"}
                  {formatSilver(a.target_price)}
                </div>
              );
            })}
            {triggered.length > 5 && (
              <div className="text-xs text-muted-foreground">+ {triggered.length - 5} mais alertas atingidos</div>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4">
        {/* Filtros */}
        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Filtros</h3>
            <Button variant="outline" size="sm" onClick={() => setFilter({})}>
              <X className="h-3 w-3" /> Limpar
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Buscar item..."
                className="pl-8 text-sm"
              />
            </div>
            <Select value={filter.isActive === true ? "active" : filter.isActive === false ? "inactive" : "all"} onValueChange={(v) => setFilter({ ...filter, isActive: v === "active" ? true : v === "inactive" ? false : (filter.isActive ?? false) })}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="inactive">Inativos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Lista de alertas */}
        <div className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Alertas salvos ({filteredAlerts.length})</h3>
            <Badge count={triggered.length} />
          </div>

          {filteredAlerts.length === 0 ? (
            <EmptyState
              title="Nenhum alerta"
              description="Crie um alerta para ser notificado quando um item atingir o preço alvo."
              action={<Button onClick={() => setOpen(true)}>Criar alerta</Button>}
            />
          ) : (
            <div className="space-y-2">
              {filteredAlerts.map((alert) => {
                const item = itemMap.get(alert.item_id);
                const city = cityMap.get(alert.city_id);
                const isTriggered = triggered.some((t) => t.id === alert.id);
                return (
                  <div
                    key={alert.id}
                    className={`flex items-center justify-between p-2 rounded border border-border ${
                      isTriggered ? "bg-warning/20 border-warning/50" : "hover:bg-muted/50 transition-colors"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-2 h-2 rounded-full ${isTriggered ? "bg-warning" : alert.is_active ? "bg-primary" : "bg-muted"}`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-sm">
                          <span className="font-medium truncate">{item?.name_pt ?? "Item desconhecido"}</span>
                          <span className="text-[10px] text-muted-foreground">T{alert.quality}</span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                          <span>{city?.name_pt ?? "Desconhecida"}</span>
                          <span>·</span>
                          <span className={isTriggered ? "text-warning font-medium" : "text-muted-foreground"}>
                            {alert.alert_type === "buy_below" ? "Comprar abaixo de" : "Vender acima de"}
                          </span>
                          <span className="text-gold font-medium">{formatSilver(alert.target_price)}</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {timeAgo(alert.created_at)}
                          {alert.is_active ? " · Ativo" : " · Inativo"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleToggle(alert)}
                        title={alert.is_active ? "Desativar" : "Ativar"}
                      >
                        {alert.is_active ? <BellOff className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(alert.id)}
                        title="Excluir"
                      >
                        <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de criar alerta */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo alerta de preço</DialogTitle>
            <DialogDescription>
              Receba um aviso quando o preço de um item atingir o valor definido.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="field">
                <Label>Item</Label>
                <Select value={String(newAlert.itemId ?? "")} onValueChange={(v) => setNewAlert({ ...newAlert, itemId: v ? Number(v) : undefined })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um item" />
                  </SelectTrigger>
                  <SelectContent>
                    {allItems.map((item) => (
                      <SelectItem key={item.id} value={String(item.id)}>
                        {item.name_pt} (T{item.tier}{item.enchant ? "." + item.enchant : ""})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="field">
                <Label>Cidade</Label>
                <Select value={String(newAlert.cityId ?? "")} onValueChange={(v) => setNewAlert({ ...newAlert, cityId: v ? Number(v) : undefined })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma cidade" />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6].map((id) => {
                      const c = cityMap.get(id)!;
                      return (
                        <SelectItem key={id} value={String(id)}>
                          {c.name_pt}{c.is_black_market ? " (Black Market)" : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="field">
                <Label>Qualidade</Label>
                <Select value={String(newAlert.quality)} onValueChange={(v) => setNewAlert({ ...newAlert, quality: Number(v) })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Qualidade" />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((q) => (
                      <SelectItem key={q} value={String(q)}>
                        {q} · {Object.entries(QUALITIES).find(([k]) => k === String(q))?.[1] || `Q${q}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="field">
                <Label>Tipo de alerta</Label>
                <Select value={newAlert.alertType} onValueChange={(v) => setNewAlert({ ...newAlert, alertType: v as AlertType })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="buy_below">Comprar abaixo de</SelectItem>
                    <SelectItem value="sell_above">Vender acima de</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="field">
                <Label>Preço alvo (prata)</Label>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={newAlert.targetPrice}
                  onChange={(e) => setNewAlert({ ...newAlert, targetPrice: e.target.value })}
                  placeholder="Ex: 10000"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Criando…" : "Criar alerta"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={create.isPending}>
                Cancelar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-warning text-warning-content px-2 py-0.5 text-[10px] font-bold">
      {count}
    </span>
  );
}
