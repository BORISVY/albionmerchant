import { useState } from "react";
import { CloudDownload, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useMarketFast, useSyncPrices, useUpdateSettings } from "@/lib/queries";
import { ALBION_SERVERS, normalizeServer, type PriceSyncProgress } from "@/lib/albion-api";
import { QUALITIES, timeAgo } from "@/lib/albion";

export function PriceSyncButton() {
  const { data: market } = useMarketFast();
  const settings = market.settings;
  const prices = market.prices;
  const items = market.items;
  const sync = useSyncPrices();
  const saveSettings = useUpdateSettings();
  const [open, setOpen] = useState(false);
  const [qualities, setQualities] = useState<number[]>([1]);
  const [progress, setProgress] = useState<PriceSyncProgress | null>(null);
  const [finished, setFinished] = useState(false);

  const latest = prices
    .filter((price) => price.source === "api")
    .sort((a, b) => Date.parse(b.source_updated_at ?? b.updated_at) - Date.parse(a.source_updated_at ?? a.updated_at))[0];
  const server = normalizeServer(settings?.server);
  const percent = progress && progress.total > 0 ? Math.round((progress.processed / progress.total) * 100) : 0;

  function toggleQuality(quality: number) {
    setQualities((current) => current.includes(quality)
      ? current.filter((value) => value !== quality)
      : [...current, quality].sort());
  }

  async function start() {
    if (!qualities.length) {
      toast.error("Selecione ao menos uma qualidade.");
      return;
    }
    setFinished(false);
    setProgress({ processed: 0, total: items.length, quoted: 0, saved: 0, failed: 0, requests: 0 });
    try {
      if (settings?.api_sync_enabled === false) await saveSettings.mutateAsync({ api_sync_enabled: true });
      const result = await sync.mutateAsync({ qualities, totalItems: items.length, onProgress: setProgress });
      setFinished(true);
      if (result.failed) {
        toast.warning(`${result.quoted} cotações encontradas, ${result.saved} salvas e ${result.failed} registros rejeitados. A sincronização foi até o fim do catálogo.`);
      } else if (result.degraded) {
        toast.success(`${result.quoted} cotações encontradas e ${result.saved} salvas. Aplique a migration para guardar a data original da cotação.`);
      } else {
        toast.success(`${result.quoted} cotações encontradas e ${result.saved} salvas pela API.`);
      }
    } catch (error) {
      setFinished(true);
      toast.error(error instanceof Error ? error.message : "Não foi possível sincronizar os preços.");
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <CloudDownload />
        Sincronizar API
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Sincronizar preços reais</DialogTitle>
            <DialogDescription>
              Albion Online Data Project · servidor {ALBION_SERVERS[server]} · fonte pública da comunidade
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="rounded-md border border-border bg-muted/30 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Cotação mais recente</span>
                <span>{latest ? timeAgo(latest.source_updated_at ?? latest.updated_at) : "nenhuma"}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Itens no catálogo</span>
                <span className="num">{items.length}</span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">Qualidades</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(QUALITIES).map(([key, label]) => {
                  const quality = Number(key);
                  return (
                    <label key={key} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                      <Checkbox checked={qualities.includes(quality)} onCheckedChange={() => toggleQuality(quality)} />
                      {key} · {label}
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                A qualidade 1 tem mais liquidez. Incluir as demais aumenta o tempo e o volume de dados.
              </p>
            </div>

            {progress && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{sync.isPending ? "Consultando a API em lotes…" : finished ? "Sincronização concluída" : "Aguardando"}</span>
                  <span className="num">{progress.processed} / {progress.total}</span>
                </div>
                <Progress value={percent} />
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>{progress.requests} requisições</span>
                  <span>{progress.quoted} cotações na API</span>
                  <span>{progress.saved} registros salvos</span>
                  {progress.failed > 0 && <span className="text-warning">{progress.failed} rejeitados</span>}
                </div>
                {progress.lastError && progress.failed > 0 && (
                  <p className="text-[11px] text-warning/80">
                    Último aviso do banco: {progress.lastError}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Somente preços retornados pela API são gravados. Itens sem anúncio ficam sem cotação.
                O Black Market entra apenas com preço de compra. A sincronização percorre o catálogo
                inteiro e continua mesmo se um lote for rejeitado pelo banco.
                O app respeita o limite de 100 requisições por minuto e faz uma pausa entre os lotes.
              </p>
            </div>

            <div className="flex gap-2">
              <Button onClick={() => void start()} disabled={sync.isPending || saveSettings.isPending}>
                <RefreshCw className={sync.isPending ? "animate-spin" : ""} />
                {sync.isPending ? "Sincronizando…" : finished ? "Sincronizar novamente" : "Iniciar sincronização"}
              </Button>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={sync.isPending}>Fechar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
