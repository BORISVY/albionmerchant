import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ItemSelect, CitySelect, QualitySelect, DangerNotice, ItemIcon } from '@/components/shared';
import { useMarket, useUpsertItem, useUpsertPrice, useCreateOrder, type Item } from '@/lib/queries';
import { classifyUniqueName, CATEGORIES, BLACK_MARKET_CATEGORIES } from '@/lib/albion';

export function Field({ label, children }: { label: string; children: ReactNode }) { return <div className="field"><Label>{label}</Label>{children}</div>; }
export function SelectField({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: [string, string][] }) { return <Field label={label}><select aria-label={label} value={value} onChange={e => set(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">{options.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></Field>; }
export function NumberField({ label, value, set, min = 0, max, step = 'any', required = true }: { label: string; value: string; set: (v: string) => void; min?: number; max?: number; step?: string; required?: boolean }) { return <Field label={label}><Input aria-label={label} type="number" min={min} max={max} step={step} required={required} value={value} onChange={e => set(e.target.value)} /></Field>; }

export function ItemForm({ open, close, item }: { open: boolean; close: () => void; item?: Item | undefined }) {
  const save = useUpsertItem();
  const [name, setName] = useState(item?.name_pt ?? '');
  const [unique, setUnique] = useState(item?.unique_name ?? '');
  const [category, setCategory] = useState(item?.category ?? 'bag');
  const inferred = classifyUniqueName(unique.toUpperCase());
  async function submit(e: FormEvent) {
    e.preventDefault();
    const code = unique.trim().toUpperCase().replace(/@0$/, '');
    if (!/^T[1-8]_[A-Z0-9_]+(?:@[1-3])?$/.test(code)) { toast.error('Use um identificador válido, como T4_BAG ou T4_BAG@1.'); return; }
    try { await save.mutateAsync({ ...(item ? { id: item.id } : {}), unique_name: code, name_pt: name.trim(), category, tier: inferred.tier, enchant: inferred.enchant }); toast.success('Item salvo no catálogo.'); close(); } catch { toast.error('Não foi possível salvar o item.'); }
  }
  return <Dialog open={open} onOpenChange={v => !v && close()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{item ? 'Editar item' : 'Adicionar item'}</DialogTitle><DialogDescription>Catálogo pessoal</DialogDescription></DialogHeader><form onSubmit={submit} className="space-y-4"><Field label="Identificador do item"><Input aria-label="Identificador do item" placeholder="T4_BAG@1" required value={unique} onChange={e => { setUnique(e.target.value); setCategory(classifyUniqueName(e.target.value.toUpperCase()).category); }} /></Field><Field label="Nome em português"><Input aria-label="Nome em português" required value={name} onChange={e => setName(e.target.value)} /></Field><SelectField label="Categoria" value={category} set={setCategory} options={Object.entries(CATEGORIES)} /><div className="flex items-center gap-3 text-sm text-muted-foreground"><ItemIcon uniqueName={unique.toUpperCase() || 'T4_BAG'} size={64} />Tier {inferred.tier} · Encantamento .{inferred.enchant}</div><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar item'}</Button></form></DialogContent></Dialog>;
}

export function PriceForm({ open, close, itemId }: { open: boolean; close: () => void; itemId?: number | undefined }) {
  const { data: { cities, items } } = useMarket();
  const save = useUpsertPrice();
  const [item, setItem] = useState(itemId);
  const [city, setCity] = useState(cities[0]?.id);
  const [quality, setQuality] = useState(1);
  const [sell, setSell] = useState(''); const [buy, setBuy] = useState(''); const [volume, setVolume] = useState('');
  const location = cities.find(c => c.id === city); const selected = items.find(i => i.id === item);
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!item || !city) { toast.error('Selecione item e cidade.'); return; }
    if (location?.is_black_market && selected && !BLACK_MARKET_CATEGORIES.has(selected.category)) { toast.error('O Black Market não compra essa categoria.'); return; }
    if ((!sell && !buy) || (sell && Number(sell) <= 0) || (buy && Number(buy) <= 0)) { toast.error('Informe ao menos um preço positivo.'); return; }
    try { await save.mutateAsync({ item_id: item, city_id: city, quality, sell_price: location?.is_black_market ? null : sell ? Number(sell) : null, buy_price: buy ? Number(buy) : null, volume: volume ? Number(volume) : null, source: 'manual' }); toast.success('Preço registrado e histórico atualizado.'); close(); } catch { toast.error('Não foi possível registrar o preço.'); }
  }
  return <Dialog open={open} onOpenChange={v => !v && close()}><DialogContent><DialogHeader><DialogTitle>Registrar preço</DialogTitle><DialogDescription>Cotação manual · horário registrado ao salvar</DialogDescription></DialogHeader><form onSubmit={submit} className="space-y-4"><Field label="Item"><ItemSelect items={items} value={item} onChange={setItem} /></Field><div className="grid grid-cols-2 gap-4"><Field label="Cidade"><CitySelect cities={cities} value={city} onChange={v => typeof v === 'number' && setCity(v)} /></Field><Field label="Qualidade"><QualitySelect value={quality} onChange={v => typeof v === 'number' && setQuality(v)} /></Field></div><div className="grid grid-cols-2 gap-4">{!location?.is_black_market && <NumberField label="Venda (ask)" value={sell} set={setSell} min={0.01} required={false} />}<NumberField label="Compra (bid)" value={buy} set={setBuy} min={0.01} required={false} /></div><NumberField label="Volume disponível" value={volume} set={setVolume} step="1" required={false} />{location?.is_dangerous && <DangerNotice>Caerleon e Black Market: risco de perda total da carga.</DangerNotice>}<Button type="submit" disabled={save.isPending}>Salvar preço</Button></form></DialogContent></Dialog>;
}

export function OrderForm({ open, close }: { open: boolean; close: () => void }) {
  const { data: { items, cities, settings } } = useMarket(); const save = useCreateOrder();
  const [type, setType] = useState('buy'); const [item, setItem] = useState<number>(); const [city, setCity] = useState(cities[0]?.id); const [quality, setQuality] = useState(1);
  const [qty, setQty] = useState('1'); const [price, setPrice] = useState(''); const [setup, setSetup] = useState('0'); const [tax, setTax] = useState(settings?.premium === false ? '8' : '4'); const [transport, setTransport] = useState('0'); const [basis, setBasis] = useState(''); const [notes, setNotes] = useState('');
  const location = cities.find(c => c.id === city); const bm = location?.is_black_market;
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!item || !city) { toast.error('Selecione item e cidade.'); return; }
    const selected = items.find(i => i.id === item);
    if (bm && (type !== 'sell' || !selected || !BLACK_MARKET_CATEGORIES.has(selected.category))) { toast.error('No Black Market, registre apenas vendas de equipamentos e consumíveis.'); return; }
    try { await save.mutateAsync({ type: type === 'buy' ? 'buy' : 'sell', item_id: item, city_id: city, quality, qty: Number(qty), unit_price: Number(price), setup_fee: bm ? 0 : Number(setup), market_tax_percent: Number(tax), transport_cost: Number(transport), cost_basis: type === 'sell' && basis ? Number(basis) : null, notes, risk_level: location?.transport_risk ?? 'baixo' }); toast.success('Pedido criado.'); close(); } catch { toast.error('Não foi possível criar o pedido.'); }
  }
  return <Dialog open={open} onOpenChange={v => !v && close()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Novo pedido</DialogTitle><DialogDescription>Compra ou venda de itens</DialogDescription></DialogHeader><form onSubmit={submit} className="space-y-4"><SelectField label="Tipo de pedido" value={type} set={setType} options={[["buy","Compra"],["sell","Venda"]]} /><Field label="Item"><ItemSelect items={items} value={item} onChange={setItem} /></Field><div className="grid grid-cols-2 gap-4"><Field label="Cidade"><CitySelect cities={cities} value={city} onChange={v => { if(typeof v === 'number') { setCity(v); const c = cities.find(c => c.id === v); setTax(String((c?.market_tax_rate ?? .04) * 100 * (settings?.premium === false ? 2 : 1))); } }} /></Field><Field label="Qualidade"><QualitySelect value={quality} onChange={v => typeof v === 'number' && setQuality(v)} /></Field><NumberField label="Quantidade" value={qty} set={setQty} min={1} step="1" /><NumberField label="Preço unitário" value={price} set={setPrice} min={0.01} />{!bm && <NumberField label="Setup total" value={setup} set={setSetup} />}<NumberField label="Taxa de mercado (%)" value={tax} set={setTax} max={100} /><NumberField label="Transporte total" value={transport} set={setTransport} />{type === 'sell' && <NumberField label="Custo de aquisição por unidade" value={basis} set={setBasis} required={false} />}</div><Field label="Notas"><Input aria-label="Notas" value={notes} onChange={e => setNotes(e.target.value)} /></Field>{location?.is_dangerous && <DangerNotice>Transporte perigoso: a carga pode ser perdida integralmente.</DangerNotice>}<Button type="submit" disabled={save.isPending}>Criar pedido</Button></form></DialogContent></Dialog>;
}
