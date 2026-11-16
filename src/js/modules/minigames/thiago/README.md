# Missões 7 e 8: Grande Barreira de Coral e Cordilheira dos Andes

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 7: Microplástico na Grande Barreira (`modulo7.js`)

**Contexto:** o AIMS (Australian Institute of Marine Science) registra perda de cerca de 50% da cobertura de coral nas últimas três décadas. Microplásticos vindos de cidades costeiras se infiltram nos pólipos e bloqueiam o crescimento. (Falta a referência exata do estudo; esse texto não aparece no jogo.)

**Como funciona:** plástico e peixes atravessam o recife em direção aos corais durante 60 segundos. Tocar no plástico recolhe; plástico que chega aos corais tira 7% de saúde, e tocar num peixe tira 10% e quebra o combo. Peixe que passa não custa nada. Vence quem chega ao fim do tempo com os corais vivos; partida perfeita é não deixar nenhum plástico passar nem tocar em peixe. A dificuldade sobe com o tempo de partida. Deitado, o fluxo corre para a direita; de pé, desce. No teclado, as setas (ou A e D) passam o foco pelos itens, do mais perto dos corais para o mais longe, e Enter ou Espaço recolhe.

As classes usam o prefixo `.m7-`, porque o CSS da missão 8 redeclara classes `.thiago-7-*`.

**Sprites usados (`public/assets/sprites/`, recortes em `design/sprites-recortados/`):**
- `waste-plastic-pet`, `waste-plastic-bag`, `waste-microplastic`, `waste-styrofoam`

O peixe e os corais são desenhados em CSS.

## Missão 8: Trilhas e mineração nos Andes (`modulo8.js`)

**Contexto:** trilhas de altitude (Inca, Huayna Picchu) acumulam toneladas de resíduo turístico por temporada. Mineração na cordilheira deixa rejeitos que contaminam nascentes, incluindo as cabeceiras do rio Amazonas.

**Sprites disponíveis em `public/assets/sprites/` (recortes de origem em `design/sprites-recortados/`):**
- `waste-plastic-pet`, `waste-metal-can`, `waste-banana-peel`, `waste-blister`, `waste-glass-jar`
- `bin-paper`, `bin-plastic`, `bin-glass`, `bin-trash`

Mecânica, narrativa e dificuldade ficam a seu critério. Se quiser brainstorm, me chama.
