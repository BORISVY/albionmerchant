import { createFileRoute, Link } from '@tanstack/react-router';
import { AppLayout } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared';
import { pageHead } from '@/lib/meta';
export const Route=createFileRoute('/recomendador')({head:()=>pageHead('Recomendador','Melhores cidades de compra, refino e revenda — próxima fase.'),component:Recommender});
function Recommender(){return <AppLayout title="Recomendador" subtitle="Planejado para a Fase 3"><EmptyState title="Melhor cidade para o seu próximo negócio" description="O recomendador será implementado após o histórico e a arbitragem da Fase 2." action={<Button asChild><Link to="/calculadora">Abrir calculadora de lucro</Link></Button>} /></AppLayout>;}
