import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Upload, Download, Search, Pencil, Coins } from 'lucide-react';
import Papa from 'papaparse';
import { toast } from 'sonner';
import { AppLayout } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ItemIcon, CategorySelect, TierSelect, EnchantSelect, CitySelect, QualitySelect, EmptyState } from '@/components/shared';
import { ItemForm, PriceForm } from '@/features/forms';
import { useMarket, useBulkUpsertItems, type Item } from '@/lib/queries';
import { classifyUniqueName, CATEGORIES, formatSilver, timeAgo } from '@/lib/albion';
import { pageHead } from '@/lib/meta';
export const Route = createFileRoute('/catalogo')({ head: () => pageHead('Catálogo', 'Catálogo de itens, recursos e refinados de Albion Online.'), component: Catalog });
function Catalog() {
 const { data: { items, cities, prices } } = useMarket(); const imp = useBulkUpsertItems();
 const [q,setQ]=useState(''); const [cat,setCat]=useState('all'); const [tier,setTier]=useState<number|'all'>('all'); const [ench,setEnch]=useState<number|'all'>('all'); const [city,setCity]=useState<number|'all'>(cities[0]?.id ?? 'all'); const [quality,setQuality]=useState<number|'all'>(1); const [page,setPage]=useState(0);
 const [form,setForm]=useState(false); const [edit,setEdit]=useState<Item>(); const [priceItem,setPriceItem]=useState<number>();
 const list=items.filter(i=>(i.name_pt.toLowerCase().includes(q.toLowerCase())||i.unique_name.toLowerCase().includes(q.toLowerCase()))&&(cat==='all'||i.category===cat)&&(tier==='all'||i.tier===tier)&&(ench==='all'||i.enchant===ench)); const pages=Math.max(1,Math.ceil(list.length/24)); const current=Math.min(page,pages-1);
 async function importCsv(file: File) {
  const parsed=Papa.parse<Record<string,string>>(await file.text(),{header:true,skipEmptyLines:true});
  const rows=parsed.data.flatMap(r=>{const u=(r['UniqueName']??r['unique_name']??'').trim().toUpperCase().replace(/@0$/,'');if(!/^T[1-8]_[A-Z0-9_]+(?:@[1-3])?$/.test(u))return [];const name=r['name_pt']??r['PT-BR']??r['pt-BR']??r['LocalizedNames.PT-BR']??r['LocalizedNames.pt-BR']??u;return [{unique_name:u,name_pt:name,...classifyUniqueName(u)}];});
  if(!rows.length){toast.error('Nenhum item válido. O CSV precisa da coluna UniqueName.');return;}
  try{const unique=[...new Map(rows.map(r=>[r.unique_name,r])).values()];await imp.mutateAsync(unique);toast.success(`${unique.length} itens processados; existentes preservados.`);}catch{toast.error('Não foi possível importar o catálogo.');}
 }
 return <AppLayout title="Catálogo" subtitle={`${items.length} itens · Seu inventário de oportunidades`} actions={<><Button variant="outline" size="sm" asChild><a href="/data/catalogo-seed.csv" download><Download />CSV seed</a></Button><Button variant="outline" size="sm" asChild><label className="cursor-pointer"><Upload />Importar catálogo<input type="file" accept=".csv,text/csv" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f)void importCsv(f);e.target.value='';}} disabled={imp.isPending} /></label></Button><Button size="sm" onClick={()=>{setEdit(undefined);setForm(true);}}><Plus />Adicionar item</Button></>}>
 <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6"><div className="relative"><Search size={16} className="absolute left-3 top-3 text-muted-foreground" /><Input placeholder="Buscar nome ou código…" value={q} onChange={e=>{setQ(e.target.value);setPage(0);}} className="pl-9" /></div><CategorySelect value={cat} onChange={v=>{setCat(v);setPage(0);}} /><TierSelect value={tier} onChange={v=>{setTier(v);setPage(0);}} /><EnchantSelect value={ench} onChange={v=>{setEnch(v);setPage(0);}} /><CitySelect cities={cities} value={city} onChange={setCity} /><QualitySelect value={quality} onChange={setQuality} /></div>
 <div className="flex justify-between text-xs text-muted-foreground"><span>{list.length} itens encontrados</span><span>{imp.isPending?'Importando catálogo…':'Cotações por cidade e qualidade'}</span></div>
 {list.length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.slice(current*24,current*24+24).map(i=>{const p=prices.find(p=>p.item_id===i.id&&p.city_id===city&&p.quality===quality);return <article key={i.id} className="item-tile"><ItemIcon uniqueName={i.unique_name} size={64} /><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{i.name_pt}</h3><p className="mt-1 text-[10px] text-muted-foreground">{CATEGORIES[i.category]} · T{i.tier}.{i.enchant}</p><div className="num mt-2 text-sm text-primary">{p ? formatSilver(p.sell_price ?? p.buy_price)+' prata' : '—'}</div><p className="text-[10px] text-muted-foreground">{p?timeAgo(p.updated_at):'Sem preço registrado'}</p></div><div className="flex flex-col gap-1"><Button size="icon" variant="ghost" title="Registrar preço" onClick={()=>setPriceItem(i.id)}><Coins /></Button><Button size="icon" variant="ghost" title="Editar item" onClick={()=>{setEdit(i);setForm(true);}}><Pencil /></Button></div></article>;})}</div>:<EmptyState title="Nenhum item encontrado" description="Nenhum item corresponde aos filtros selecionados." />}
 <div className="flex items-center justify-center gap-4"><Button variant="outline" size="sm" disabled={!current} onClick={()=>setPage(current-1)}>Anterior</Button><span className="text-xs text-muted-foreground">{current+1} / {pages}</span><Button variant="outline" size="sm" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Próxima</Button></div>
 {form&&<ItemForm key={edit?.id??'new'} open={form} close={()=>setForm(false)} item={edit} />}{priceItem!==undefined&&<PriceForm key={priceItem} open close={()=>setPriceItem(undefined)} itemId={priceItem} />}
 </AppLayout>;
}
