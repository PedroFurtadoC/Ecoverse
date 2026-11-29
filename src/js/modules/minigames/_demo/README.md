# Triagem relâmpago

Minigame escondido. Não aparece no globo nem no menu. Abre quando a pessoa digita **`ECO`** em qualquer tela da aplicação (fora de um campo de texto) ou toca três vezes rápido no contador de missões.

Também é o exemplo mais curto do contrato dos minigames: um jogo em DOM, sem o gamekit, com relógio próprio, HUD-base e resultado do shell.

## Mecânica

- 8 rodadas em até 60 segundos.
- A cada rodada, um resíduo aparece no centro.
- O jogador escolhe um dos 6 coletores nas cores da CONAMA 275 (Papel, Plástico, Metal, Vidro, Orgânico, Rejeito), com toque, clique ou as teclas de 1 a 6.
- A resposta vem na hora, por escrito: "Certo!" ou "Vai no coletor de papel".
- Acertar 5 ou mais vence e libera a conquista `egg_triagem`. Acertar os 8 conta como partida perfeita.
- Pilhas e eletrônicos ficam de fora de propósito: pela PNRS eles voltam pela logística reversa, e nenhum dos 6 coletores serve.

## Arquivos

- `triagem-demo.js`: o jogo.
- `src/css/components/minigame-demo.css`: o estilo, com prefixo `.demo-tri`.
- Registro em `shell/registro.js`, na entrada `egg_triagem`.
