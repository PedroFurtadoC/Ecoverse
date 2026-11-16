# Missões 3 e 4: Mata Atlântica e Bornéu

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 3: Encostas da Mata Atlântica (`modulo3.js`)

**Contexto:** a Mata Atlântica perdeu cerca de 88% da cobertura original (SOS Mata Atlântica). O que é descartado na encosta desce com a chuva até a nascente e o rio.

**O jogo:** resíduos e animais descem o rio. O jogador leva a rede até o resíduo e lança; animal na rede tira 5 pontos e quebra o combo. Resíduo que passa desce a encosta e custa uma vida (são 5). Vence quem chega ao fim dos 45 segundos com pelo menos uma vida; os pontos servem para o recorde. Sem vidas, a partida acaba na hora.

- **Ondas:** 10 s cada, com 3 s de respiro. O rio acelera e traz mais itens a cada onda.
- **Chuva:** de vez em quando, por 9 s, desce um item a mais por segundo.
- **Power-ups que boiam no rio:** rede gigante (8 s), câmera lenta (6 s), ímã (puxa todos os resíduos da tela) e tempo extra (mais 10 s no relógio).
- **Saúde do rio:** sobe com cada resíduo tirado e cai com escape e animal na rede. A água fica mais barrenta quando ela cai.
- **Deitado ou de pé:** deitado, o rio corre da direita para a esquerda; de pé, desce de cima para baixo. A velocidade conta em fração do rio, então o ritmo é o mesmo em qualquer tela.

**Controles:** a rede segue o ponteiro e um toque ou clique lança a rede ali mesmo. No teclado, setas ou WASD movem a rede e espaço ou Enter lançam.

**Estado na raiz (`.m3-jogo`), para testes:** `data-estado` (`pronto`, `jogando`, `intervalo`, `fim`), `data-onda`, `data-rede` e `data-raio` (posição e raio da rede), `data-residuos` e `data-animais` (posições em % do canvas, o resíduo mais perto de escapar primeiro). O jogador automático fica em `tests/e2e/apoio/partida-3.js`.

**Sprites usados:** `waste-plastic-pet`, `waste-plastic-bag`, `waste-styrofoam`, `waste-metal-can`, `waste-glass-jar`, `waste-cardboard` e `waste-oil-can` (a lata de óleo vale 25 pontos). Os animais e os power-ups continuam em emoji.

**Recorde:** `m3_best_score` e `m3_completed` no `localStorage`.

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
