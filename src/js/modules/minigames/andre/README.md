# Missões 1 e 2: Amazônia e Bacia do Congo

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 1: Plásticos no rio Amazonas (`modulo1.js`)

**Contexto:** comunidades ribeirinhas convivem com plástico que desce com as cheias e ameaça botos, pirarucus e a pesca artesanal. O rio Amazonas e seus afluentes recebem toneladas de resíduo vindas de centros urbanos como Manaus.

**Sprites disponíveis em `public/assets/sprites/` (recortes de origem em `design/sprites-recortados/`):**
- `waste-plastic-pet`, `waste-paper-newspaper`, `waste-cardboard`, `waste-fishing-net`, `waste-microplastic`
- `bin-paper`, `bin-plastic`, `bin-trash`

Se precisar de algo que não existe (canoa, peixes, fundo do rio etc.), me avisa.

## Missão 2: Resíduos eletrônicos no Congo (`modulo2.js`)

**Contexto:** o Global E-waste Monitor 2024 (UNITAR/ITU) reporta 62 milhões de toneladas de resíduos eletrônicos gerados em 2022, com apenas 22% formalmente reciclados. Na África, menos de 1% foi reciclado formalmente.

**Como funciona:** um resíduo cai do alto e o jogador escolhe um dos três coletores do rodapé antes que ele toque o solo: Metal (amarelo), Eletrônico (`bin-ewaste`, azul-petróleo) ou Perigoso (laranja). Os coletores são botões de verdade por cima do canvas; no teclado, as teclas 1, 2 e 3.

- A partida tem 5 ondas de 4 resíduos. A queda leva de 400 quadros (onda 1) a 150 (onda 5), medida em fração da tela, então a pressa é a mesma em qualquer aparelho.
- Entre as ondas há uma pausa de verdade com um fato do GEM 2024: nada cai, os coletores não respondem. Ela acaba sozinha em 9 s, ou no "Continuar" (ou Enter).
- Acerto vale 10 pontos, com combo ×2 a partir de 3 seguidos e ×3 a partir de 6. Erro de coletor e resíduo que toca o solo custam uma vida e contam como erro.
- Vitória: chegar ao fim da onda 5 com pelo menos uma das 5 vidas. Sem vidas, a derrota é na hora. Os pontos servem para o recorde.
- Depois de cada acerto, a faixa do alto mostra o aviso daquele resíduo; depois de um erro, diz onde ele vai e contorna o coletor certo.
- A raiz expõe `data-estado` (`caindo`, `voando`, `resultado`, `intervalo`, `fim`), `data-item`, `data-vez` e `data-onda`. O jogador automático dos testes fica em `tests/e2e/apoio/partida-2.js`.
- Save: `m2_best_score` e `m2_completed`.

**Sprites usados** (em `public/assets/sprites/`, recortes de origem em `design/sprites-recortados/`): `waste-smartphone`, `waste-tv`, `waste-headphones`, `waste-charger`, `waste-keyboard`, `waste-battery`, `waste-pesticide-bottle`, `waste-metal-can`, `waste-nail`, `bin-metal`, `bin-ewaste`, `bin-hazard`.
