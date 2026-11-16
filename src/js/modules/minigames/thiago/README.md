# Missões 7 e 8: Grande Barreira de Coral e Cordilheira dos Andes

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 7: Microplástico na Grande Barreira (`modulo7.js`)

**Contexto:** o AIMS (Australian Institute of Marine Science) registra perda de cerca de 50% da cobertura de coral nas últimas três décadas. Microplásticos vindos de cidades costeiras se infiltram nos pólipos e bloqueiam o crescimento. (Falta a referência exata do estudo; esse texto não aparece no jogo.)

**Como funciona:** plástico e peixes atravessam o recife em direção aos corais durante 60 segundos. Tocar no plástico recolhe; plástico que chega aos corais tira 7% de saúde, e tocar num peixe tira 10% e quebra o combo. Peixe que passa não custa nada. Vence quem chega ao fim do tempo com os corais vivos; partida perfeita é não deixar nenhum plástico passar nem tocar em peixe. A dificuldade sobe com o tempo de partida. Deitado, o fluxo corre para a direita; de pé, desce. No teclado, as setas (ou A e D) passam o foco pelos itens, do mais perto dos corais para o mais longe, e Enter ou Espaço recolhe.

As classes usam o prefixo `.m7-`, porque o CSS da missão 8 redeclara classes `.thiago-7-*`.

**Sprites usados (`public/assets/sprites/`, recortes em `design/sprites-recortados/`):**
- `waste-plastic-pet`, `waste-plastic-bag`, `waste-microplastic`, `waste-styrofoam`

O peixe e os corais são desenhados em CSS.

## Missão 8: Resíduos na trilha dos Andes (`modulo8.js`)

**Como funciona:** turistas sobem a trilha em ziguezague e deixam resíduos pelo caminho. O jogador leva cada um ao coletor certo: plástico (vermelho), metal (amarelo) ou orgânico (marrom). Resíduo parado no chão suja a montanha aos poucos; coletor errado suja de uma vez e o resíduo volta para o chão, para ser corrigido. Vence quem chega aos 60 segundos com a montanha viva. Sem nenhum coletor errado, é partida perfeita.

**Controles:** tocar no resíduo e depois no coletor, arrastar o resíduo até o coletor, ou, no teclado, setas (ou A e D) para escolher e 1, 2 e 3 para mandar. Sem resíduo escolhido, o coletor e as teclas agem sobre o que está há mais tempo no chão.

**Para o leitor de tela e os testes:** a raiz `.m8-jogo` expõe `data-estado`, `data-tempo`, `data-saude`, `data-no-chao`, `data-escolhido` e `data-alvo` (o sprite do resíduo sobre o qual as teclas vão agir). Cada resíduo é um botão com `data-id`, `data-residuo` e `data-estado`. O tempo aparece no item `tempo` do HUD-base.

**Sprites usados:** `waste-plastic-bag`, `waste-plastic-pet`, `waste-metal-can`, `waste-apple-core`, `waste-banana-peel`, `bin-plastic`, `bin-metal` e `bin-organic`. A montanha, a trilha, a neve e os turistas são desenhados em SVG e CSS, e a neve muda de cor com a saúde da montanha.
