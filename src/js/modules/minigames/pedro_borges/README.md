# Missões 5 e 6: Madagascar e Pantanal

> Setup, contrato técnico, padrão visual e boas práticas: [`../README.md`](../README.md).

## Missão 5: Pesca-fantasma em Madagascar (`modulo5.js`)

**Contexto:** estimativas da Global Ghost Gear Initiative apontam cerca de 640 mil toneladas de redes de pesca abandonadas no oceano por ano. No Canal de Moçambique, tartarugas, dugongos e tubarões em estado crítico ficam presos.

**Sprites disponíveis em `public/assets/sprites/` (recortes de origem em `design/sprites-recortados/`):**
- `waste-fishing-net`, `waste-microplastic`, `waste-plastic-pet`
- `bin-plastic`, `bin-trash`

Se precisar de fauna marinha (tartaruga, dugongo, peixes etc.) ou cenário, me avisa.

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
