import React, { useMemo, useState } from "react";
import { AlertTriangle, PackageOpen } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CATEGORIES, QUALITIES, RISK_LABEL, iconUrl } from "@/lib/albion";
import type { City, Item } from "@/lib/queries";
import { cn } from "@/lib/utils";

const ItemIconInner = ({ uniqueName, size = 40, className }: { uniqueName: string; size?: number; className?: string }) => {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div
        className={cn("flex items-center justify-center rounded-md border border-border bg-muted text-muted-foreground", className)}
        style={{ width: size, height: size }}
        title={uniqueName}
      >
        <PackageOpen style={{ width: size * 0.5, height: size * 0.5 }} />
      </div>
    );
  }
  return (
    <img
      src={iconUrl(uniqueName)}
      alt={uniqueName}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setBroken(true)}
      className={cn("shrink-0 rounded-md", className)}
    />
  );
};

export const ItemIcon = React.memo(ItemIconInner);

export function itemLabel(i: Item) {
  return `${i.name_pt} (T${i.tier}${i.enchant ? "." + i.enchant : ""})`;
}

export function ItemSelect({ items, value, onChange, placeholder = "Selecione um item", filter }: {
  items: Item[]; value?: number | undefined; onChange: (id: number) => void; placeholder?: string; filter?: (i: Item) => boolean;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const base = filter ? items.filter(filter) : items;
    const term = q.trim().toLowerCase();
    const filtered = term
      ? base.filter((i) => i.name_pt.toLowerCase().includes(term) || i.unique_name.toLowerCase().includes(term))
      : base;
    return filtered.slice(0, 200);
  }, [items, q, filter]);
  const selected = items.find((i) => i.id === value);
  return (
    <Select value={value ? String(value) : ""} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder}>
          {selected && (
            <span className="flex items-center gap-2">
              <ItemIcon uniqueName={selected.unique_name} size={20} />
              {itemLabel(selected)}
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <div className="p-2">
          <Input
            placeholder="Buscar item…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            className="h-8"
          />
        </div>
        {list.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground">Nenhum item encontrado</div>}
        {list.map((i) => (
          <SelectItem key={i.id} value={String(i.id)}>
            <span className="flex items-center gap-2">
              <ItemIcon uniqueName={i.unique_name} size={20} />
              {itemLabel(i)}
              <span className="text-xs text-muted-foreground">{CATEGORIES[i.category] ?? i.category}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CitySelect({ cities, value, onChange, placeholder = "Cidade", allowAll, exclude }: {
  cities: City[]; value?: number | "all" | undefined; onChange: (id: number | "all") => void; placeholder?: string; allowAll?: boolean; exclude?: (c: City) => boolean;
}) {
  return (
    <Select value={value === undefined ? "" : String(value)} onValueChange={(v) => onChange(v === "all" ? "all" : Number(v))}>
      <SelectTrigger><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {allowAll && <SelectItem value="all">Todas as cidades</SelectItem>}
        {cities.filter((c) => !exclude?.(c)).map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            <span className="flex items-center gap-2">
              {c.name_pt}
              {c.is_dangerous && <AlertTriangle className="h-3 w-3 text-danger" />}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function QualitySelect({ value, onChange, allowAll }: { value?: number | "all" | undefined; onChange: (q: number | "all") => void; allowAll?: boolean }) {
  return (
    <Select value={value === undefined ? "" : String(value)} onValueChange={(v) => onChange(v === "all" ? "all" : Number(v))}>
      <SelectTrigger><SelectValue placeholder="Qualidade" /></SelectTrigger>
      <SelectContent>
        {allowAll && <SelectItem value="all">Todas</SelectItem>}
        {Object.entries(QUALITIES).map(([k, v]) => (
          <SelectItem key={k} value={k}>{k} · {v}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function TierSelect({ value, onChange }: { value: number | "all"; onChange: (v: number | "all") => void }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(v === "all" ? "all" : Number(v))}>
      <SelectTrigger><SelectValue placeholder="Tier" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Todos os tiers</SelectItem>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((t) => <SelectItem key={t} value={String(t)}>Tier {t}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function EnchantSelect({ value, onChange }: { value: number | "all"; onChange: (v: number | "all") => void }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(v === "all" ? "all" : Number(v))}>
      <SelectTrigger><SelectValue placeholder="Encantamento" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Todos os encant.</SelectItem>
        {[0, 1, 2, 3, 4].map((e) => <SelectItem key={e} value={String(e)}>.{e}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Todas as categorias</SelectItem>
        {Object.entries(CATEGORIES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function RiskBadge({ level, dangerous }: { level?: string | null; dangerous?: boolean }) {
  const l = dangerous ? "alto" : (level ?? "baixo");
  const cls = l === "alto" ? "border-danger/50 bg-danger/15 text-danger" : l === "medio" ? "border-warning/50 bg-warning/15 text-warning" : "border-profit/40 bg-profit/10 text-profit";
  return (
    <Badge variant="outline" className={cn("gap-1 font-normal", cls)}>
      {l === "alto" && <AlertTriangle className="h-3 w-3" />}
      Risco {RISK_LABEL[l] ?? l}
    </Badge>
  );
}

export function QualityBadge({ quality, className }: { quality: number; className?: string }) {
  const colors = {
    1: "bg-gray-500/20 text-gray-300 border-gray-500/30",
    2: "bg-green-500/20 text-green-300 border-green-500/30",
    3: "bg-blue-500/20 text-blue-300 border-blue-500/30",
    4: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    5: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  };
  const cls = colors[quality as keyof typeof colors] ?? "bg-muted text-muted-foreground border-border";
  return (
    <span className={cn("inline-flex h-5 w-5 items-center justify-center rounded border text-[10px] font-bold", cls, className)}>
      {quality}
    </span>
  );
}

export function ProfitText({ value, suffix = "", className }: { value: number | null | undefined; suffix?: string; className?: string }) {
  if (value == null || !Number.isFinite(value)) return <span className="text-muted-foreground">—</span>;
  const cls = value > 0 ? "text-profit" : value < 0 ? "text-loss" : "text-muted-foreground";
  return <span className={cn("num font-semibold", cls, className)}>{value > 0 ? "+" : ""}{new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value)}{suffix}</span>;
}

export function StatCard({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "profit" | "loss" | "gold" | "muted" }) {
  const toneCls = tone === "profit" ? "text-profit" : tone === "loss" ? "text-loss" : tone === "gold" ? "text-gold" : "text-foreground";
  return (
    <Card className="card-ornate">
      <CardContent className="p-5">
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</div>
        <div className={cn("num mt-2 text-2xl font-bold", toneCls)}>{value}</div>
        {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-14 text-center">
      <PackageOpen className="h-10 w-10 text-muted-foreground/60" />
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function DangerNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
