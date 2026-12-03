import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Upload, Download, Search, Pencil, Coins, Database, Star } from 'lucide-react';
import Papa from 'papaparse';
import { toast } from 'sonner';
import { AppLayout } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ItemIcon, CategorySelect, TierSelect, EnchantSelect, CitySelect, QualitySelect, EmptyState } from '@/components/shared';
import { ItemForm, PriceForm } from '@/features/forms';
import { useMarketFast, useBulkUpsertItems, useSeedCatalog, useFavoriteItems, useToggleFavorite, type Item } from '@/lib/queries';
import { classifyUniqueName, CATEGORIES, formatSilver, formatWeight, timeAgo } from '@/lib/albion';
import { pageHead } from '@/lib/meta';
export const Route = createFileRoute('/catalogo')({ head: () => pageHead('Catálogo', 'Catálogo de itens, recursos e refinados de Albion Online.'), component: Catalog });
function Catalog() {
  const { data: market } = useMarketFast(); const items = market.items ?? []; const cities = market.cities ?? []; const prices = market.prices ?? []; const imp = useBulkUpsertItems(); const seed = useSeedCatalog();
  const { data: favorites } = useFavoriteItems();
  const toggleFavorite = useToggleFavorite();
  const [q,setQ]=useState(''); const [cat,setCat]=useState('all'); const [tier,setTier]=useState<number|'all'>('all'); const [ench,setEnch]=useState<number|'all'>('all'); const [city,setCity]=useState<number|'all'>(cities[0]?.id ?? 'all'); const [quality,setQuality]=useState<number|'all'>(1); const [page,setPage]=useState(0);
  const [form,setForm]=useState(false); const [edit,setEdit]=useState<Item>(); const [priceItem,setPriceItem]=useState<number>();
  const [userName, setUserName] = useState(localStorage.getItem('merchant_user') || '');
  const [showFavorites, setShowFavorites] = useState(false);
  const favItemIds = new Set(favorites?.map(f => f.item_id) ?? []);
  const list=items.filter(i=>(i.name_pt.toLowerCase().includes(q.toLowerCase())||i.unique_name.toLowerCase().includes(q.toLowerCase()))&&(cat==='all'||i.category===cat)&&(tier==='all'||i.tier===tier)&&(ench==='all'||i.enchant===ench)&&(!showFavorites || favItemIds.has(i.id))); const pages=Math.max(1,Math.ceil(list.length/24)); const current=Math.min(page,pages-1);
  async function importCsv(file: File) {
    const parsed=Papa.parse<Record<string,string>>(await file.text(),{header:true,skipEmptyLines:true});
    const rows=parsed.data.flatMap(r=>{const u=(r['UniqueName']??r['unique_name']??'').trim().toUpperCase().replace(/@0$/,'');if(!/^T[1-8]_[A-Z0-9_]+(?:@[1-4])?$/.test(u))return [];const name=r['name_pt']??r['PT-BR']??r['pt-BR']??r['LocalizedNames.PT-BR']??r['LocalizedNames.pt-BR']??u;const inferred=classifyUniqueName(u);const num=(key:string)=>{const value=Number(r[key]);return r[key]&&Number.isFinite(value)?value:null;};return [{unique_name:u,name_pt:name,category:r['category']||inferred.category,tier:num('tier')??inferred.tier,enchant:num('enchant')??inferred.enchant,item_power:num('item_power'),weight:num('weight'),max_quality:num('max_quality'),shop_category:r['shop_category']||null,shop_subcategory:r['shop_subcategory']||null,slot_type:r['slot_type']||null,crafting_category:r['crafting_category']||null}];});
    if(!rows.length){toast.error('Nenhum item válido. O CSV precisa da coluna UniqueName.');return;}
    try{const unique=[...new Map(rows.map(r=>[r.unique_name,r])).values()];await imp.mutateAsync(unique);toast.success(`${unique.length} itens processados; existentes preservados.`);}catch{toast.error('Não foi possível importar o catálogo.');}
  }
  async function toggleFavoriteItem(itemId: number, isFav: boolean) {
    if (!userName) {
      toast.error('Digite seu nome para adicionar favoritos.');
      return;
    }
    const { error } = await toggleFavorite.mutateAsync({ itemId, userName });
    if (error) toast.error('Não foi possível alterar o favorito.');
  }
  return <AppLayout title="Catálogo" subtitle={`${items.length} itens · Seu inventário de oportunidades`} actions={<><div className="flex items-center gap-2"><Input placeholder="Seu nome" value={userName} onChange={(e)=>{setUserName(e.target.value);localStorage.setItem('merchant_user',e.target.value);}} className="w-32" /><Button onClick={()=>setShowFavorites(!showFavorites)}>{showFavorites ? 'Ver todos' : 'Ver favoritos'}</Button></div><Button variant="outline" size="sm" asChild><a href="/data/catalogo-completo.csv" download><Download />CSV completo</a></Button><Button variant="outline" size="sm" onClick={async()=>{try{const result=await seed.mutateAsync();toast.success(result.degraded?`${result.saved} itens importados. Aplique a migration para incluir características e encantamento .4.`:`${result.saved} itens do catálogo completo processados.`);}catch(error){toast.error(error instanceof Error?error.message:'Não foi possível importar o catálogo completo.');}}} disabled={seed.isPending}><Database />{seed.isPending?'Importando catálogo…':'Catálogo completo'}</Button><Button variant="outline" size="sm" asChild><label className="cursor-pointer"><Upload />Importar CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f)void importCsv(f);e.target.value='';}} disabled={imp.isPending} /></label></Button><Button size="sm" onClick={()=>{setEdit(undefined);setForm(true);}}><Plus />Adicionar item</Button></>}>
  <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6"><div className="relative"><Search size={16} className="absolute left-3 top-3 text-muted-foreground" /><Input placeholder="Buscar nome ou código…" value={q} onChange={e=>{setQ(e.target.value);setPage(0);}} className="pl-9" /></div><CategorySelect value={cat} onChange={v=>{setCat(v);setPage(0);}} /><TierSelect value={tier} onChange={v=>{setTier(v);setPage(0);}} /><EnchantSelect value={ench} onChange={v=>{setEnch(v);setPage(0);}} /><CitySelect cities={cities} value={city} onChange={setCity} /><QualitySelect value={quality} onChange={setQuality} /></div>
  <div className="flex justify-between gap-4 text-xs text-muted-foreground"><span>{list.length} itens encontrados</span><span>{seed.isPending?'Importando o catálogo completo…':imp.isPending?'Importando catálogo…':items.length<8000?'Catálogo base · use “Catálogo completo” para incluir todos os itens.':'Cotações por cidade e qualidade'}</span></div>
  {list.length?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.slice(current*24,current*24+24).map(i=>{const p=prices.find(p=>p.item_id===i.id&&p.city_id===city&&p.quality===quality);const isFav=favItemIds.has(i.id);return <article key={i.id} className="item-tile"><ItemIcon uniqueName={i.unique_name} size={64} /><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{i.name_pt}</h3><p className="mt-1 text-[10px] text-muted-foreground">{CATEGORIES[i.category] ?? i.category} · T{i.tier}.{i.enchant} · {i.item_power ? `${i.item_power} IP` : 'IP —'} · {formatWeight(i.weight)}</p><div className="num mt-2 text-sm text-primary">{p ? formatSilver(p.sell_price ?? p.buy_price)+' prata' : '—'}</div><p className="text-[10px] text-muted-foreground">{p?timeAgo(p.source_updated_at ?? p.updated_at):'Sem preço registrado'}</p></div><div className="flex flex-col gap-1"><Button size="icon" variant="ghost" title="Registrar preço" onClick={()=>setPriceItem(i.id)}><Coins /></Button><Button size="icon" variant="ghost" title="Editar item" onClick={()=>{setEdit(i);setForm(true);}}><Pencil /></Button><Button size="icon" variant="ghost" title={isFav?'Remover favorito':'Favoritar'} onClick={()=>toggleFavoriteItem(i.id,isFav)}>{isFav ? <Star className="text-gold" /> : <Star className="text-muted-foreground" />}</Button></div></article>;})}</div>:<EmptyState title="Nenhum item encontrado" description="Nenhum item corresponde aos filtros selecionados." />}
  <div className="flex items-center justify-center gap-4"><Button variant="outline" size="sm" disabled={!current} onClick={()=>setPage(current-1)}>Anterior</Button><span className="text-xs text-muted-foreground">{current+1} / {pages}</span><Button variant="outline" size="sm" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Próxima</Button></div>
  {form&&<ItemForm key={edit?.id??'new'} open={form} close={()=>setForm(false)} item={edit} />}{priceItem!==undefined&&<PriceForm key={priceItem} open close={()=>setPriceItem(undefined)} itemId={priceItem} />}
  </AppLayout>;
}
