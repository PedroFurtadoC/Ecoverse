# Missões 3 e 4: Mata Atlântica e Bornéu

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 3: Encostas da Mata Atlântica (`modulo3.js`)

**Contexto:** a Mata Atlântica perdeu cerca de 88% da cobertura original (SOS Mata Atlântica) e abastece de água ~70% da população brasileira. Encostas urbanas com descarte irregular contaminam nascentes e contribuem para deslizamentos na temporada de chuva.

**Sprites disponíveis em `public/assets/sprites/` (recortes de origem em `design/sprites-recortados/`):**
- `waste-plastic-pet`, `waste-cardboard`, `waste-glass-jar`, `waste-banana-peel`
- `bin-paper`, `bin-plastic`, `bin-glass`, `bin-organic`, `bin-trash`

Se precisar de algo que não existe (encosta, nascente, indicador de chuva etc.), me avisa.

## Missão 4: Fogo e resíduos nas florestas de Bornéu (`modulo4.js`)

**Contexto:** o orangotango-de-bornéu está criticamente ameaçado, e os incêndios nas florestas de turfa estão entre as causas (Lista Vermelha da IUCN, 2016). No jogo, o resíduo largado na mata serve de combustível: a célula com resíduo pega fogo mais fácil e ajuda a espalhar. O jogador apaga os focos, recolhe os resíduos e resgata os orangotangos. Até outubro de 2026 o card desta missão falava de manguezais sufocados por plástico, e o jogo nunca tratou disso.

**Como o jogo funciona (reformado em novembro de 2026, no padrão da missão 1):**
- A floresta é uma grade lógica de 9 × 5. Deitado, o fogo entra pela esquerda; de pé, a grade é desenhada girada (5 × 9) e o fogo entra por cima. A partida continua igual quando o aparelho gira.
- O fogo se espalha para as vizinhas a cada tique, mais fácil onde tem resíduo (+0,15 na célula, +0,10 se houver resíduo em volta) e só a favor do vento. Quando pega numa célula com resíduo, a tela diz que o resíduo alimentou o fogo.
- 60 s, em ondas que apertam (tique mais curto, mais focos). Entre as ondas há uma trégua curta.
- Vence quem termina com 40% ou mais da floresta de pé. Floresta de pé é mata, mata molhada e muda; resíduo, fogo, queimada e barreira não contam. A barra do HUD mostra a floresta de pé agora, com um traço nos 40%.
- 5 vidas, uma por orangotango: o fogo que alcança um orangotango tira uma vida. Orangotango com fogo ao lado fica marcado com "!" e um toque o leva para longe.
- Ferramentas (botões, ou teclas 1 a 4): Mão (apaga e recolhe, sem limite), Balde 3×3 (3; cada 3 resíduos recolhidos dão mais um), Barreira (4, não conta como floresta nem dá ponto, não vai em cima de resíduo), Fertilizante (2, na terra queimada).
- Cada célula é um botão transparente por cima do canvas. Teclado: setas movem o cursor, Enter ou espaço agem, 1 a 4 trocam a ferramenta, H liga o mapa de risco.
- Para testes e leitor de tela, a raiz expõe `data-estado`, `data-floresta`, `data-ferramenta`, `data-vento` e `data-cursor`; cada célula, `data-linha`, `data-coluna`, `data-estado` e `data-orangotango`.
- Recorde e conclusão continuam em `m4_best_score` e `m4_completed`.

**Sprites usados:** `waste-plastic-pet`, `waste-plastic-bag`, `waste-metal-can`, `waste-styrofoam`, `waste-glass-jar` (os resíduos na mata). O resto é emoji desenhado no canvas.
