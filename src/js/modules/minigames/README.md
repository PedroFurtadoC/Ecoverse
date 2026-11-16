# Minigames

Cada missão do globo dispara um minigame temático sobre o problema de resíduos daquele bioma. As classes ficam separadas em pastas só pra evitar colisão de código durante o desenvolvimento. Em tempo de execução o jogo roda como um único produto.

## Divisão por pasta

| Pasta | Missões |
|---|---|
| `andre/` | 1 (Amazônia) e 2 (Bacia do Congo) |
| `felipe/` | 3 (Mata Atlântica) e 4 (Bornéu) |
| `pedro_borges/` | 5 (Madagascar) e 6 (Pantanal) |
| `thiago/` | 7 (Grande Barreira) e 8 (Cordilheira dos Andes) |

Contexto e sprites disponíveis de cada missão estão no `README.md` dentro da pasta correspondente.

A infraestrutura compartilhada (`MinigameBase`, `CanvasMinigame`, sistemas de vidas, pontuação, partículas etc.) fica em `gamekit.js`, na raiz desta pasta, e não na pasta de nenhum dev: é usada pelos módulos 1 a 6. Importe com `from '../gamekit.js'`. A pasta `shell/` guarda o que vale para todos os jogos: ciclo de vida, carregador, relógio da partida, registro e a interface comum.

## Contrato técnico

O shell (`../minigames.js` e a pasta `shell/`) cuida de tudo o que é igual para todos os jogos: baixa o código do jogo só quando a missão abre, carrega os recursos, mostra o carregamento e o botão "Jogar", pausa, trata erro e saída. O jogo cuida só do jogo.

Cada jogo é um arquivo que exporta a classe e, se usar imagens ou outros arquivos, um manifesto:

```js
import { imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-<pasta>-<n>.css';

export const MANIFESTO = {
  essenciais: imagens(['bin-paper', 'waste-plastic-pet']), // sem eles o jogo não abre
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }], // se faltar, o jogo abre mesmo assim
};

export class Modulo1 {
  constructor(container, onGameEnd) { /* guarda as referências */ }

  montar()  { /* monta a tela, liga os controles, deixa o estado inicial. Sem contar tempo. */ }
  start()   { /* a partida começa: relógio, laço, ondas */ }
  pause()   { /* congela tudo */ }
  resume()  { /* continua de onde parou */ }
  destroy() { /* solta laços, timers e listeners */ }
}
```

A ordem das chamadas é sempre a do ciclo de vida em `shell/ciclo.js`:

```
idle → loading → ready → starting → playing ⇄ paused → completed
```

| Estado | O que acontece |
|---|---|
| `loading` | O shell baixa o arquivo do jogo e tudo o que está no `MANIFESTO`. Imagem só conta como pronta depois de decodificada. A barra anda um passo por recurso concluído. |
| `ready` | O shell cria o jogo, entrega os recursos em `this.recursos`, chama `montar()` e mostra o botão "Jogar". Nada se mexe ainda. |
| `starting` → `playing` | O jogador apertou "Jogar": o shell chama `start()`. Um segundo clique é ignorado. |
| `paused` | Botão de pausa, Voltar, Esc ou aba escondida. O shell chama `pause()` e, para continuar, `resume()`. |
| `completed` | O jogo chamou `onGameEnd({ success, finalScore, perfect })`. |
| `error` | Um recurso essencial falhou ou o código não chegou. O jogo não começa, e o shell oferece "Tentar de novo". |
| `cancelled` | O jogador saiu. O shell chama `destroy()`. |

Regras que valem para todo jogo:

- **Nada de tempo real.** Use o relógio da partida no lugar de `setTimeout`, `setInterval` e `Date.now()`: ele para na pausa e leva junto tudo o que foi agendado. Quem estende `MinigameBase` já tem `this._setTimeout`, `this._setInterval`, `this.agora()` e os sistemas registrados com `this._own(...)`. Quem não estende cria o seu com `criarRelogio()` de `shell/relogio.js`.
- **Imagens vêm do shell.** `this.recursos.imagem(sprite('bin-paper'))` devolve a imagem já decodificada. Não crie `new Image()` no meio da partida.
- **`montar()` não começa nada.** Depois dele a tela está completa e os controles respondem, mas o relógio está parado.
- **O laço dos jogos em canvas é de passo fixo.** `CanvasMinigame` chama `update()` 60 vezes por segundo de jogo, não importa a taxa da tela, e `draw()` no máximo uma vez por quadro. As constantes em quadros continuam valendo.

O resultado que o jogo entrega em `onGameEnd`:

- `success: true` → missão completa, jogador ganha as moedas/CO₂.
- `success: false` → missão falhou, energia gasta é devolvida.
- `perfect: true` → partida impecável, conta para as conquistas de triagem.

Quem estende `MinigameBase` não precisa calcular o `perfect`: o `finishGame` do gamekit já preenche sozinho, marcando true quando o jogador vence sem perder nenhuma vida. O critério sai do `LivesSystem` do próprio jogo, então cada minigame define a exigência pela dificuldade que já escolheu. Jogo que não usa `LivesSystem` nunca marca perfeito, o que é proposital: melhor não marcar do que marcar por engano.

As missões 7 e 8 são de sobrevivência: só terminam quando a barra de vida zera, então nunca reportam partida perfeita. Não é esquecimento, é o formato delas. As outras seis e a triagem relâmpago cobrem essas conquistas de sobra.

Se um minigame chamar `onGameEnd` direto, sem passar pelo gamekit, aí sim precisa mandar o campo por conta própria.

### Resultado depois de "Jogar novamente"

O `success` enviado é sempre o da partida que acabou de terminar, mesmo que o jogador tenha usado o "Jogar novamente" antes. Perdeu a revanche: `success: false` e a energia volta. Ganhou a revanche: `success: true` e a missão conclui. Use `GameOverlay.continueButton(id, success, onClick)`: o rótulo ("Continuar" ou "Voltar ao Mapa") sai do resultado, então fica igual em todos os jogos feitos com o gamekit (missões 1 a 6). Os jogos 7 e 8 montam os próprios botões, Finalizar e Tentar Novamente.

## Pausar e sair no meio da partida

No meio da partida, o botão Voltar e o Esc pausam o jogo, e a saída fica na tela de pausa: um esbarrão não joga a partida fora. Trocar de aba ou apagar a tela também pausa, e o jogo espera o jogador voltar. Antes de a partida começar (carregando, pronto ou erro), Voltar e Esc saem direto.

Sair não passa pelo fim de partida do jogo, então o shell chama `destroy()` antes de esconder a tela. Sem isso, o laço de animação continuaria rodando sobre um DOM já descartado e um resultado atrasado poderia encerrar por engano a missão aberta em seguida. O shell também ignora qualquer resultado que chegue de uma partida que já saiu da tela.

Quem estende `MinigameBase` já herda `pause()`, `resume()` e um `destroy()` que libera tudo o que foi registrado na base. Para isso, registre cada recurso com ciclo de vida pelo caminho da base, nunca direto:

| Recurso | Como criar |
|---|---|
| `setTimeout` / `setInterval` | `this._setTimeout(...)` / `this._setInterval(...)` |
| Prazo dentro da partida | `this.agora() + 3000`, no lugar de `Date.now() + 3000` |
| `GameTimer`, `WaveSystem`, `EventScheduler`, `InputController` | `this.timer = this._own(new GameTimer(...))` |
| Listener em `window` ou `document` | `this._listen(window, 'keydown', handler)` |

Listeners em elementos dentro do `container` não precisam disso: somem junto com o DOM do jogo.

Quem monta o jogo por fora do gamekit escreve o seu `pause()`, `resume()` e `destroy()` em cima de um relógio próprio (`criarRelogio()`), como fazem as missões 7 e 8.

## Padrão visual

Pra que os 8 minigames tenham coerência entre si:

- Fundo: verde escuro `#0B2E1A`: cor base do app, definida em `src/css/variables.css`.
- Container do jogo: centralizado com `max-width` pra ficar bom em desktop.
- Pode haver textura ou overlay temático sutil sobre o fundo, sem comprometer legibilidade.

## Boas práticas

- CSS em arquivo próprio: `src/css/components/minigame-<pasta>-<n>.css`, importado no próprio arquivo do jogo. Assim o estilo desce junto com o código, só quando a missão abre. Nada de `<style>` dentro do `innerHTML`: ele é reinserido e reprocessado a cada partida.
- Classes e ids com um prefixo único do módulo, para não colidir entre jogos. Os módulos atuais usam `.m1-` a `.m6-`, `.thiago-7-`/`.thiago-8-`/`.t8-` e `.demo-tri__`. Exceção conhecida: o `minigame-thiago-8.css` também declara `.thiago-7-bag` e `.thiago-7-jug`.
- Sem `window.<algo>` global. Use propriedades da classe ou `let`/`const` locais.
- Pointer events (`pointerdown`/`move`/`up`) cobrem mouse e touch, então não use `mouse*`/`touch*` separados em código novo. Os módulos 1 a 4 ainda usam os dois separados.
- Touch targets ≥ 44×44 px.
- Respeite `prefers-reduced-motion: reduce` nas animações.

## Como rodar e testar

1. `npm run dev` na raiz.
2. Abra `http://localhost:3000/?dev=free` (energia liberada, não precisa Pomodoro).
3. Clique no marcador da missão no globo → "Testar missão" (fora do modo dev, o botão é "Iniciar Missão").
4. A tela do minigame aparece por cima do globo, carrega e mostra o botão "Jogar".
5. Edite o arquivo do módulo e salve. O Vite recarrega sozinho.

Os oito minigames estão implementados. Este guia serve pra quem for dar manutenção ou criar um novo módulo seguindo o mesmo contrato.

## Sprites

O jogo carrega os sprites de `public/assets/sprites/`, em WebP e em dois tamanhos: `256/` para telas comuns e `512/` para telas densas. Use `sprite('nome')` de `shell/sprites.js`, que escolhe a pasta certa.

Esses arquivos são gerados. O material de origem são os recortes em PNG de 1024 px, com fundo transparente, em `design/sprites-recortados/`. Para mudar ou acrescentar um sprite, mexa no recorte e rode `python ferramentas/gerar-sprites.py`. Os originais com fundo branco ficam em `design/sprites-originais/`.

Tudo o que está dentro de `public/` vai junto no deploy, então só entra ali o que o jogo realmente carrega.

Se precisar de um sprite que ainda não existe, sinalize no canal do projeto.

## Antes do PR

Veja o checklist em [`.github/PULL_REQUEST_TEMPLATE.md`](../../../../.github/PULL_REQUEST_TEMPLATE.md): aparece automaticamente quando o PR é aberto.
