# Albionmerchant

# Sistema de Análise de Mercado e Trading do Albion Online

## 1. Visão geral

Crie um web app full-stack, em português (pt-BR), chamado "Albion Merchant", um painel pessoal de um jogador trader (vendedor/comprador de itens) do jogo Albion Online. O app é um centro de análise de mercado: catálogo de itens, preços por cidade, histórico de preços, pedidos de compra e venda, cálculo de lucro de transações, arbitragem entre cidades e recomendação da melhor rota de negócio (comprar, refinar, revender) considerando taxas, impostos e risco de transporte até a cidade perigosa Caerleon. Público: jogador solo, uso pessoal. Tema visual escuro, estilo mapa/jogo de fantasia.

## 2. Stack sugerida

- React + TypeScript + Tailwind CSS, tema dark.
- Supabase: Postgres para dados, Auth opcional (single user), Hosting.
- Recharts para gráficos de linha de histórico.
- Ícones de item pelo renderizador oficial usado pela comunidade: https://render.albiononline.com/v1/item/{UniqueName}.png (ex.: https://render.albiononline.com/v1/item/T4_BAG.png). Se um ícone não carregar, mostrar placeholder local; nunca quebrar a página.
- NÃO embutir catálogo estático gigante em código; usar importação (seção 6).

## 3. Entidades e modelo de dados

- cities: id, code (ex.: "Fort Sterling"), name_pt, is_dangerous (boolean), refining_bonus (recurso bonificado, ou null), crafting_bonus (lista de categorias que recebem +15%, ou null), market_tax_rate (default 0.04), transport_risk (enum: baixo|medio|alto).
  Seed obrigatório: Fort Sterling, Lymhurst, Bridgewatch, Martlock, Thetford (royals, risco baixo/medio), Caerleon (is_dangerous = true, risco alto) e Brecilien (extra, opcional). Importante: o Black Market é uma localização própria de mercado na API, separada do mercado comum de Caerleon; modelar como cidade/location adicional "Black Market".
- items: unique_name (ex.: "T4_BAG", "T4_BAG@1"), name_pt, category (resource, refined, weapon, armor, offhand, cape, bag, potion, food, mount, tool, gathering_gear), tier (1 a 8), enchant (0 a 3), icon_url. Um registro por combinação única de unique_name + tier + enchant.
- qualities: id 1 a 5 (1 Normal, 2 Good, 3 Outstanding, 4 Excellent, 5 Masterpiece). Qualidade é dimensão do preço, não do item.
- prices: item_id, city_id (inclui "Black Market"), quality (1-5), sell_price (melhor ordem de venda, ask), buy_price (melhor ordem de compra, bid), avg_price, volume, source (manual|api), updated_at. Único por (item_id, city_id, quality).
- price_history: item_id, city_id, quality, timestamp, sell_price, buy_price, volume.
- orders: id, type (buy|sell), item_id, city_id, quality, qty, unit_price, total, setup_fee, market_tax_percent, status (open|partial|filled|cancelled), transport_cost, risk_level, created_at, closed_at, realized_profit, notes.
- settings: premium (boolean, muda taxa padrão), daily_focus (0 a 10000), capital_disponivel, tolerancia_risco (margem mínima em % exigida para rotas perigosas, default 15).

## 4. Regras do jogo que o sistema DEVE codificar

Refino (especialidade +40% de retorno por recurso, cidade fixa):
- Minério -> Barras de metal: Thetford
- Fibra -> Tecido: Lymhurst
- Couro cru -> Couro curtido: Martlock
- Pedra -> Blocos: Bridgewatch
- Madeira -> Tábuas: Fort Sterling

Craft (especialidade +15% de retorno):
- Fort Sterling: robe de pano, elmo de placa, martelo, lança, cajado sagrado
- Lymhurst: arcos, espadas, cajado arcano, elmo de couro, sapatos de couro
- Bridgewatch: peitoral de placa, besta, adaga, cajado amaldiçoado, sapatos de pano
- Martlock: machado, quarterstaff, cajado de gelo, botas de placa, off-hands
- Thetford: maça, cajado de fogo, cajado da natureza, jaqueta de couro, capuz de pano
- Caerleon: comida cozida, gear de coleta, ferramentas de coleta, war gloves, cajados metamorfos
- Brecilien: capas, bolsas, poções

Taxa de retorno de recursos (RRR): a soma dos bônus vira retorno pela fórmula RRR = bonus_total / (1 + bonus_total). Base de toda cidade: +18% (retorno ~15%). Refino na cidade certa soma +40% (retorno ~36,7%). Bônus diário rotativo por cidade: dia de prata +10%, dia de ouro +20%. Foco (recurso diário do jogador) soma +59% quando usado (retorno ~54% no refino com cidade certa). Craft com especialidade soma +15% (retorno ~24,8%). Estações em ilha particular: taxa zero, mas NENHUM bônus.

Mercado e taxas: taxa de mercado padrão 4% com Premium, 8% sem Premium, configurável por cidade. Vender para o Black Market não cobra taxa de setup na ordem de compra. Caerleon é cercada de red zones: transporte tem risco real de morte (perda total da carga). O Black Market compra equipamentos e consumíveis (armas, armaduras, capas, bolsas, ferramentas, comida, poções) em todos os tiers, encantamentos e qualidades, mas NÃO compra recursos crus nem refinados.

Encantamento: cada nível soma 100 de Item Power. Upgrade X.0 -> X.1 usa runas, X.1 -> X.2 usa souls, X.2 -> X.3 usa relics.

## 5. Funcionalidades

5.1 Catálogo: listar/buscar/filtrar itens por nome, categoria, tier (1-8), encantamento (0-3), com ícone. Exibir preço atual por cidade selecionada, último valor registrado e tempo desde a última atualização. Botão "adicionar item manualmente" e "editar".

5.2 Preços: cadastro manual de preço por item + cidade + qualidade (sell, buy, volume), com data/hora. Validação: preço deve ser número positivo. Toda atualização grava um registro em price_history automaticamente.

5.3 Histórico: página de gráfico de linha por item + cidade + qualidade, com min, max e média do período, e alerta visual de variação (ex.: +>10% em 24h). Último valor registrado destacado.

5.4 Pedidos: registrar pedidos de compra e venda (item, cidade, qualidade, quantidade, preço unitário, taxas, custo de transporte). Tabela de pedidos com status, capital investido, lucro projetado (para ordens abertas) e lucro realizado (para preenchidas). Marcar pedido como preenchido/cancelado com um clique.

5.5 Calculadora de lucro, com três modos:
- Transação simples: comprar em uma cidade e vender em outra; entradas: item, qualidade, cidades de compra e venda, quantidades, taxas, custo de transporte; saídas: custo total, receita líquida (após taxas), lucro absoluto, margem % e aviso de risco se a rota envolver Caerleon/zona perigosa.
- Refino: entradas: recurso, tier, cidade, uso de foco (sim/não), bônus do dia (prata/ouro/nenhum), taxa da estação; calcula RRR, custo real por unidade = custo_bruto x (1 - RRR) + taxa da estação, compara com preço de venda do refinado e mostra margem.
- Arbitragem entre cidades: para cada par (cidadeA compra, cidadeB venda), mostrar preço de compra, preço de venda, taxas, lucro líquido por unidade e margem, ordenado do maior para o menor. Rotas para Caerleon/Black Market exibidas com flag de risco; só sugerir rota perigosa se a margem for >= tolerancia_risco configurada.

5.6 Recomendador ("melhor cidade para..."): três abas que respondem com números:
- Melhor cidade para COMPRAR o item (menor preço de compra, considerando disponibilidade).
- Melhor cidade para REFINAR (a cidade com bônus do recurso + bônus do dia + foco, mostrando RRR resultante).
- Melhor cidade para REVENDER (maior preço de venda líquido de taxas), incluindo Black Market quando aplicável, com aviso de risco.
Cada sugestão mostra o cálculo por trás, com última atualização dos preços.

5.7 Dashboard: capital investido, lucro realizado no período, lucro projetado em ordens abertas, top itens por lucro, top rotas por margem, alertas de variação forte de preço, contagem de itens sem atualização recente.

5.8 Configurações: Premium sim/não, foco diário, capital disponível, tolerância de risco, taxas por cidade, servidor (América/Leste/Europa, afeta host da API).

5.9 Importação: botão para importar catálogo (ver seção 6) e para importar/exportar preços em CSV.

## 6. Importação do catálogo (importante)

O jogo tem milhares de itens; não os embuta todos manualmente. Inclua: (a) um CSV seed embutido com as famílias de recursos e refinados T4-T8 (minério/barras, madeira/tábuas, fibra/tecido, couro cru/couro curtido, pedra/blocos) e exemplos conhecidos como T4_BAG até T8_BAG, todos com as variantes de encantamento @0/@1/@2/@3; (b) um botão "Importar catálogo" que aceite CSV no padrão do conjunto de dados aberto ao-bin-dumps (campos UniqueName, Index, nomes localizados) ou consulte a listagem pública de itens do Albion Data Project (https://www.albion-online-data.com/items). Heurística para classificar: extrair tier do prefixo (T1 a T8), encantamento do sufixo @1/@2/@3 (ausente = 0), e inferir categoria por padrões de nome (BAG, CAPE, CLOTH, LEATHER, PLATE, STAFF, BOW, AXE, SWORD, HAMMER, MACE, DAGGER, CROSSBOW, QUARTERSTAFF, TOOL, POTION, FOOD, ORE, WOOD, FIBER, HIDE, STONE, METALBAR, PLANK, CLOTH(tecido refinado), LEATHER(curtido), ROCK, e demais). Itens importados entram como não classificados se a heurística falhar, sem quebrar a importação.

## 7. Fórmulas exatas a implementar

- Receita líquida de venda por unidade = preco_venda x (1 - taxa_mercado) - setup_fee_por_unidade
- Custo total de compra = preco_compra x qtd + setup_fee + transporte
- Lucro bruto = receita_liquida_total - custo_total
- Margem % = lucro / custo_total x 100
- RRR: bonus_total = 0.18 + especialidade (0.40 refino ou 0.15 craft, se na cidade certa) + bonus_do_dia (0.10 prata ou 0.20 ouro) + foco (0.59 se usado). RRR = bonus_total / (1 + bonus_total). Custo real do refino por unidade = custo_bruto x (1 - RRR) + taxa_estacao.
- Arbitragem: ordenar pares por margem; rota perigosa (qualquer perna envolvendo Caerleon) só aparece se margem >= tolerancia_risco.

## 8. Páginas e navegação

Dashboard, Catálogo, Preços, Histórico, Pedidos, Calculadora, Recomendador, Configurações. Sidebar fixa, tema dark, visual coerente com o jogo. Filtros reutilizáveis (tier, encantamento, qualidade, cidade). Tudo em pt-BR, inclusive mensagens de estado vazio e erros.

## 9. Fases de implementação (construir nesta ordem, cada fase com UI navegável funcional)

Fase 1: modelo de dados, catálogo com seed, cadastro manual de preço, pedidos de compra/venda, lucro simples.
Fase 2: histórico com gráficos e alertas de variação, arbitragem entre cidades.
Fase 3: refino com RRR/bônus de cidade/foco/bônus do dia, recomendador completo.
Fase 4: sincronização opcional com API do Albion Data Project (pública da comunidade, não oficial), com toggle, cache e marcação de fonte/timestamp. Hosts por servidor: west.albion-online-data.com (Américas), east (Ásia), europe (Europa). Endpoints: /api/v2/stats/prices/{itemList}?locations=... e /api/v2/stats/history/{itemList}?time-scale=1&locations=... Respeitar limite aproximado de 60 requisições/minuto com debounce e intervalo entre chamadas.

## 10. Critérios de aceite

Usuário consegue: cadastrar item manualmente e ver o ícone; registrar preço por cidade e qualidade; criar pedido de compra e de venda e ver lucro projetado e realizado; consultar o recomendador e obter respostas objetivas (melhor cidade comprar/refinar/vender) com números e última atualização; ver histórico em gráfico. App roda sem erros de build, em pt-BR, tema dark, com dados de exemplo (seed) demonstrando tudo funcionando.

## 11. Proibições

Nunca inventar preços: todo valor exibido deve vir de cadastro manual ou da API, nunca de geração aleatória apresentada como dado real. Nunca simular histórico que não exista: se não há dados, mostrar estado vazio. Não usar XLOOKUP/FILTER dinâmicos fora de escopo; dados em Postgres. Não criar múltiplos mercados fictícios além dos listados.

## 12. Observação final

Confirme as escolhas de stack e prossiga com a Fase 1 na primeira execução, e avise ao final de cada fase o que foi entregue e o que falta para a próxima.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://albionmerchant.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/07707b67-6365-4ef6-aed4-ba54b9bad7e2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
