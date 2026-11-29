# Missões 5 e 6: Madagascar e Pantanal

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 5: Pesca-fantasma em Madagascar (`modulo5.js`)

**Contexto:** equipamento de pesca perdido ou abandonado continua prendendo animais por meses e até anos (FAO e UNEP, 2009).

**Como funciona:** mergulho com câmera lateral. Os 8 animais (4 tartarugas e 4 dugongos) estão presos em redes; o mergulhador fica perto de cada um por quase um segundo, com um anel mostrando quanto falta, até a rede soltar. O ar dura 22 s debaixo d'água e enche na superfície. No leito há 12 peças para recolher (rede de pesca, garrafa PET, sacola e isopor). Tiram vida: rede à deriva, água-viva e ouriço no leito. Tubarão aparece só ao longe, sem atacar. Vence quem solta os 8 antes de o ar, o tempo (90 s) ou as 3 vidas acabarem. A dificuldade sobe pelo relógio da partida: mais perigos aos 20, 40 e 60 s, e mais rápidos.

**Controles:** botões na tela em aparelho de toque (◀ ▶ e subir, um dedo por botão); no teclado, setas ou A e D para os lados e Espaço, ↑ ou W para subir. Soltar o "subir" faz afundar.

**Sprites usados:** `waste-fishing-net`, `waste-plastic-pet`, `waste-plastic-bag`, `waste-styrofoam`. Mergulhador, tartaruga, dugongo, redes e perigos são desenhados no canvas.

## Missão 6: Resíduos e fogo no Pantanal (`modulo6.js`)

**Contexto:** em 2020, cerca de 30% do Pantanal queimou (MapBiomas). Embalagem vazia de agrotóxico não se queima nem se enterra: volta para o posto de recebimento, pela logística reversa.

**Como é o jogo:** plataforma de tela única em 5 trechos. A lontra anda pelo aterro, pula nos troncos e nas pedras e recolhe todos os resíduos do trecho sem encostar nos focos de queimada. São 3 vidas para a partida inteira: encostar no fogo custa uma, e o tempo do trecho acabar também custa uma e recomeça o trecho. O trecho 1 não tem fogo; do 4 em diante há focos no chão que acendem e apagam num ritmo fixo, e esses só dá para passar esperando apagar.

**Regras de montagem dos trechos** (estão no comentário de `TRECHOS`, em `modulo6.js`):
- o mundo tem 160 × 100 unidades e só muda de escala com a tela, então o pulo e as distâncias são os mesmos em qualquer aparelho;
- os degraus ficam a 18 de altura um do outro, e toda plataforma alta tem outra embaixo com pelo menos 12 de sobra para subir pulando reto;
- resíduo nunca fica a menos de 22 de um foco na mesma superfície.

**Controles:** setas ou A e D andam; Espaço, W ou seta para cima pulam; Enter segue nas passagens entre trechos. No aparelho de toque aparecem três botões (esquerda, direita e pular), dos lados com o aparelho deitado e embaixo de pé, sempre fora do trecho.

**Sprites usados:** `waste-pesticide-bottle`, `waste-plastic-bag`, `waste-plastic-pet`, `waste-metal-can` e `waste-glass-jar`. O cenário, o fogo e a lontra são desenhados no canvas.

**Testes:** `tests/e2e/jogo-6-pantanal.spec.js`, com o jogador automático em `tests/e2e/apoio/partida-6.js`.
