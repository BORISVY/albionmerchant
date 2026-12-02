import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, RefreshCw, Swords, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ItemIcon } from "@/components/shared";
import {
  useBuilds,
  useCreateBuild,
  useDeleteBuild,
  useMarketFast,
  useUpdateBuild,
  type Build,
  type Item,
  type Price,
} from "@/lib/queries";
import {
  BUILD_SLOTS,
  buildItemPower,
  buildMarketCost,
  isTwoHandedWeapon,
  itemFitsSlot,
  parseBuildSlots,
  type BuildSlotKey,
  type BuildSlots,
} from "@/lib/builds";
import { useIdentity } from "@/lib/identity";
import { formatSilver, timeAgo } from "@/lib/albion";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/builds")({
  head: () => pageHead("Builds", "Monte e compare builds usando os itens do catálogo e o IP de cada peça."),
  component: Builds,
});

type SlotItems = Map<BuildSlotKey, Item[]>;

function indexByUnique(items: Item[]) {
  return new Map(items.map((item) => [item.unique_name, item]));
}

function powerIndex(items: Item[]) {
  return new Map(items.map((item) => [item.unique_name, item.item_power]));
}

function itemsBySlot(items: Item[]): SlotItems {
  return new Map(
    BUILD_SLOTS.map((slot) => [slot.key, items.filter((item) => itemFitsSlot(item, slot))]),
  );
}

function Builds() {
  const { data: market } = useMarketFast();
  const items = market.items ?? [];
  const prices = market.prices ?? [];
  const builds = useBuilds();
  const remove = useDeleteBuild();
  const { name } = useIdentity();
  const [editing, setEditing] = useState<Build | null | undefined>(undefined);

  const itemByUnique = useMemo(() => indexByUnique(items), [items]);
  const powerByUnique = useMemo(() => powerIndex(items), [items]);

  return (
    <AppLayout
      title="Builds"
      subtitle="Monte o conjunto, veja o IP médio e o custo atual no mercado"
      actions={
        <Button onClick={() => setEditing(null)}>
          <Plus />
          Nova build
        </Button>
      }
    >
      {builds.isError ? (
        <BuildsUnavailable error={builds.error} retry={() => void builds.refetch()} />
      ) : builds.isPending ? (
        <p className="text-sm text-muted-foreground">Carregando builds…</p>
      ) : builds.data.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {builds.data.map((build) => (
            <BuildCard
              key={build.id}
              build={build}
              itemByUnique={itemByUnique}
              powerByUnique={powerByUnique}
              items={items}
              prices={prices}
              onEdit={() => setEditing(build)}
              onDelete={() => remove.mutateAsync(build.id)}
              deleting={remove.isPending}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Nenhuma build salva"
          description="Monte uma build escolhendo uma peça para cada slot. O IP médio e o custo de mercado são calculados automaticamente."
          action={<Button onClick={() => setEditing(null)}><Swords />Criar primeira build</Button>}
        />
      )}

      {editing !== undefined && (
        <BuildForm
          key={editing?.id ?? "new"}
          open
          close={() => setEditing(undefined)}
          build={editing ?? undefined}
          fallbackOwner={name}
        />
      )}
    </AppLayout>
  );
}

function BuildsUnavailable({ error, retry }: { error: unknown; retry: () => void }) {
  const message = error instanceof Error ? error.message : "";
  return (
    <div className="rounded-lg border border-warning/40 bg-warning/10 p-5 text-sm">
      <h3 className="flex items-center gap-2 font-semibold text-warning">
        <Swords className="h-4 w-4" />
        Builds precisam da migration mais recente
      </h3>
      <p className="mt-2 text-muted-foreground">
        Aplique <code className="rounded bg-muted px-1">supabase/migrations/20261202130000_black_market_identidade_builds.sql</code>{" "}
        no banco para criar a tabela de builds e as colunas de autoria. Depois recarregue esta página.
      </p>
      {message && <p className="mt-2 text-xs text-muted-foreground">Detalhe do banco: {message}</p>}
      <Button variant="outline" size="sm" className="mt-4" onClick={retry}>
        <RefreshCw />
        Tentar novamente
      </Button>
    </div>
  );
}

function BuildCard({
  build,
  itemByUnique,
  powerByUnique,
  items,
  prices,
  onEdit,
  onDelete,
  deleting,
}: {
  build: Build;
  itemByUnique: Map<string, Item>;
  powerByUnique: Map<string, number | null>;
  items: Item[];
  prices: Price[];
  onEdit: () => void;
  onDelete: () => Promise<unknown>;
  deleting: boolean;
}) {
  const slots = parseBuildSlots(build.slots);
  const power = buildItemPower(slots, powerByUnique);
  const cost = buildMarketCost(slots, items, prices);
  const chosen = BUILD_SLOTS.flatMap((slot) => {
    const uniqueName = slots[slot.key];
    const item = uniqueName ? itemByUnique.get(uniqueName) : undefined;
    return item ? [{ slot, item }] : [];
  });

  return (
    <article className="card-ornate p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-semibold text-gold-gradient">{build.name}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><UserRound className="h-3 w-3" />{build.owner_name ?? build.created_by ?? "sem autor"}</span>
            <span>atualizada {timeAgo(build.updated_at)}</span>
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" title="Editar build" onClick={onEdit}><Pencil /></Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" title="Excluir build" disabled={deleting}><Trash2 /></Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir “{build.name}”?</AlertDialogTitle>
                <AlertDialogDescription>Essa ação remove a build para todo o grupo e não pode ser desfeita.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    void onDelete()
                      .then(() => toast.success("Build excluída."))
                      .catch(() => toast.error("Não foi possível excluir a build."));
                  }}
                >
                  Excluir
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {build.description && <p className="mt-3 text-sm text-muted-foreground">{build.description}</p>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">IP médio</div>
          <div className="num mt-1 text-2xl font-bold text-primary">{power.average ?? "—"}</div>
          <div className="text-[10px] text-muted-foreground">
            {power.pieces} peça{power.pieces === 1 ? "" : "s"}
            {power.twoHanded ? " · arma de 2 mãos" : ""}
          </div>
        </div>
        <div className="rounded-md border border-border bg-muted/20 p-3">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Custo no mercado</div>
          <div className="num mt-1 text-2xl font-bold">{cost.priced ? `${formatSilver(cost.total)} prata` : "—"}</div>
          <div className="text-[10px] text-muted-foreground">
            {cost.missing ? `${cost.missing} item(ns) sem cotação` : "menor anúncio de venda por item"}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {chosen.map(({ slot, item }) => (
          <div key={slot.key} className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5" title={`${slot.label} · ${item.name_pt}`}>
            <ItemIcon uniqueName={item.unique_name} size={32} />
            <div className="min-w-0">
              <div className="max-w-[10rem] truncate text-xs font-medium">{item.name_pt}</div>
              <div className="text-[10px] text-muted-foreground">{slot.label} · {item.item_power ?? "—"} IP</div>
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

function BuildForm({
  open,
  close,
  build,
  fallbackOwner,
}: {
  open: boolean;
  close: () => void;
  build?: Build | undefined;
  fallbackOwner: string | null;
}) {
  const { data: market } = useMarketFast();
  const items = market.items ?? [];
  const create = useCreateBuild();
  const update = useUpdateBuild();
  const [title, setTitle] = useState(build?.name ?? "");
  const [description, setDescription] = useState(build?.description ?? "");
  const [slots, setSlots] = useState<BuildSlots>(() => parseBuildSlots(build?.slots));

  const itemByUnique = useMemo(() => indexByUnique(items), [items]);
  const powerByUnique = useMemo(() => powerIndex(items), [items]);
  const bySlot = useMemo(() => itemsBySlot(items), [items]);
  const power = buildItemPower(slots, powerByUnique);
  const twoHanded = isTwoHandedWeapon(slots.mainhand);

  function setSlot(key: BuildSlotKey, uniqueName: string | undefined) {
    setSlots((current) => {
      const next = { ...current };
      if (uniqueName) next[key] = uniqueName;
      else delete next[key];
      if (key === "mainhand" && isTwoHandedWeapon(uniqueName)) delete next.offhand;
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("Dê um nome à build.");
      return;
    }
    if (!Object.keys(slots).length) {
      toast.error("Escolha ao menos um item para a build.");
      return;
    }

    const payload = {
      name: title.trim().slice(0, 80),
      description: description.trim() || null,
      owner_name: build?.owner_name ?? fallbackOwner,
      slots,
    };

    try {
      if (build) await update.mutateAsync({ id: build.id, patch: payload });
      else await create.mutateAsync(payload);
      toast.success(build ? "Build atualizada." : "Build criada.");
      close();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a build.");
    }
  }

  const saving = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={(value) => !value && close()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{build ? "Editar build" : "Nova build"}</DialogTitle>
          <DialogDescription>
            Escolha uma peça por slot, como no jogo. O IP médio usa apenas o equipamento, sem bônus de especialização.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <Label htmlFor="build-name">Nome da build</Label>
              <Input
                id="build-name"
                required
                maxLength={80}
                placeholder="Ex.: Bruxa de gelo T8"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="field">
              <Label htmlFor="build-description">Descrição (opcional)</Label>
              <Textarea
                id="build-description"
                rows={1}
                maxLength={280}
                placeholder="Objetivo, conteúdo, observações…"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
            <span className="text-muted-foreground">IP médio do equipamento</span>
            <span className="num text-lg font-bold text-primary">{power.average ?? "—"}</span>
            <span className="text-xs text-muted-foreground">
              {power.pieces} peça{power.pieces === 1 ? "" : "s"} no cálculo
              {power.twoHanded ? " · arma de 2 mãos ocupa os dois slots" : ""}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {BUILD_SLOTS.map((slot) => {
              const selectedName = slots[slot.key];
              const selected = selectedName ? itemByUnique.get(selectedName) : undefined;
              const hidden = slot.key === "offhand" && twoHanded;
              if (hidden) {
                return (
                  <div key={slot.key} className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                    Off-hand indisponível: a arma escolhida é de duas mãos.
                  </div>
                );
              }
              return (
                <div key={slot.key} className="space-y-1.5 rounded-md border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">{slot.label}</Label>
                    {selected && (
                      <span className="flex items-center gap-2">
                        <span className="num text-[11px] text-primary">{selected.item_power ?? "—"} IP</span>
                        <Button type="button" variant="ghost" size="icon" title="Remover" onClick={() => setSlot(slot.key, undefined)}>
                          <Trash2 />
                        </Button>
                      </span>
                    )}
                  </div>
                  <ItemPicker
                    items={bySlot.get(slot.key) ?? []}
                    value={selected?.id}
                    onChange={(id: number) => setSlot(slot.key, items.find((item: Item) => item.id === id)?.unique_name)}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex gap-2 border-t border-border pt-4">
            <Button type="submit" disabled={saving}>
              <Swords />
              {saving ? "Salvando…" : build ? "Salvar alterações" : "Criar build"}
            </Button>
            <Button type="button" variant="ghost" onClick={close} disabled={saving}>Cancelar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ItemPicker({ items, value, onChange }: { items: Item[]; value: number | undefined; onChange: (id: number) => void }) {
  const [term, setTerm] = useState("");
  const list = useMemo(() => {
    const search = term.trim().toLowerCase();
    const filtered = search
      ? items.filter((item) => item.name_pt.toLowerCase().includes(search) || item.unique_name.toLowerCase().includes(search))
      : items;
    return filtered.slice(0, 120);
  }, [items, term]);

  const selected = value ? items.find((item) => item.id === value) : undefined;

  return (
    <div className="space-y-2">
      <Input
        placeholder={selected ? `${selected.name_pt} (T${selected.tier}${selected.enchant ? "." + selected.enchant : ""})` : "Buscar item deste slot…"}
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        className="h-8 text-xs"
      />
      <div className="max-h-40 overflow-y-auto rounded-md border border-border">
        {list.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground">Nenhum item encontrado.</p>}
        {list.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => { onChange(item.id); setTerm(""); }}
            className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent ${item.id === value ? "bg-accent" : ""}`}
          >
            <ItemIcon uniqueName={item.unique_name} size={26} />
            <span className="min-w-0 flex-1 truncate">{item.name_pt}</span>
            <span className="num shrink-0 text-muted-foreground">
              T{item.tier}{item.enchant ? `.${item.enchant}` : ""} · {item.item_power ?? "—"} IP
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
