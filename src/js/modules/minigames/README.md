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

- `success: true` → missão completa, jogador ganha as moedas e os pontos de impacto.
- `success: false` → missão falhou, energia gasta é devolvida.
- `perfect: true` → partida impecável, conta para as conquistas de triagem.

Quem estende `MinigameBase` não precisa calcular o `perfect`: o `finishGame` do gamekit já preenche sozinho, marcando true quando o jogador vence sem perder nenhuma vida. O critério sai do `LivesSystem` do próprio jogo, então cada minigame define a exigência pela dificuldade que já escolheu. Jogo que não usa `LivesSystem` nunca marca perfeito, o que é proposital: melhor não marcar do que marcar por engano.

Minigame que chama `onGameEnd` direto, sem passar pelo gamekit, manda o campo por conta própria. É o caso das missões 7 e 8: na 7, a partida perfeita é vencer sem deixar plástico chegar aos corais e sem tocar em peixe; na 8, é vencer sem errar nenhum coletor.

## Tela do jogo: o que o shell entrega pronto

O modelo de referência é a missão 1 (`andre/modulo1.js`). Um jogo reformado segue as mesmas cinco peças.

**1. Palco cheio.** No registro (`shell/registro.js`), `palcoCheio: true` faz o jogo ocupar a tela inteira abaixo da barra. A raiz do jogo usa as classes comuns:

```html
<div class="mg-jogo mN-jogo">
  <!-- o HUD-base entra aqui -->
  <div class="mg-jogo__area">
    <canvas></canvas>
  </div>
</div>
```

**2. Canvas que se ajusta.** `this._encaixarCanvas(canvas, { proporcaoMin, proporcaoMax })` faz o canvas ocupar a área, na densidade da tela, e acompanhar rotação, janela e tela cheia. O jogo desenha em pixels de CSS e lê `this.W` e `this.H`, nunca `canvas.width` e `canvas.height`. Quando o tamanho muda, o jogo recebe `aoRedimensionar(W, H)` para refazer geometria e caches. Texto no canvas nunca abaixo de 12 px.

**3. HUD-base.** `criarHud(raiz, { objetivo, itens, vidas })`, de `shell/hud.js`, é o mesmo componente em todos os jogos:

```js
this.hud = criarHud(this.raiz, {
  objetivo: 'Faça 60 pontos antes de o tempo acabar', // a meta de vitória fica sempre na tela
  itens: [{ id: 'tempo', rotulo: 'Tempo', valor: '45 s' }, { id: 'pontos', rotulo: 'Pontos', valor: '0' }],
  vidas: 5,
});
this.hud.definir('pontos', 20);
this.hud.progresso(20 / 60);
this.hud.vidas(4);
this.hud.alerta('tempo', true);                  // tempo acabando
this.hud.anunciar('Resíduo: Garrafa PET');       // leitor de tela
```

Só entra no HUD o que tem função. Pausa, sair e tela cheia já estão na barra do shell.

**4. Controles que não dependem de mira.** Alvo de toque com pelo menos 44 px e sem sobreposição. Tudo o que se faz com o dedo também se faz pelo teclado. Na missão 1, cada coletor é um `<button>` transparente por cima do desenho, o que dá toque, clique, Tab e leitor de tela de uma vez, e as teclas de 1 a 6 escolhem o coletor. O jogo expõe na raiz o que está acontecendo (`data-estado`, `data-vez`, o item da vez), e anuncia pelo HUD o item, o acerto e o erro.

**5. Abertura e resultado são do shell.** O jogo não desenha tela de início nem de fim. A abertura sai do registro (`objetivo`, `comoJogar`, `demo`, `orientacao`). `comoJogar` e `demo` podem vir em dois sabores, `{ toque, teclado }`: o shell mostra o de toque no celular e no tablet, e o outro no computador, para ninguém ler instrução de um controle que não tem. No fim, o jogo entrega o resultado com um resumo, e o shell mostra a tela comum:

```js
this.finishGame(venceu, pontos, {
  titulo: 'Rio mais limpo!',
  numeros: [['Pontos', 80], ['Acertos', '9 de 11']],
  consequencia: '9 resíduos foram para o coletor certo e não chegaram ao igarapé.',
  recorde: true,
});
```

A tela de resultado junta esse resumo com o `aprendizado` do registro (o problema, a saída e os ODS). "Jogar de novo" é do shell: ele destrói o jogo e cria outro, então o jogo não precisa de código de reinício. O melhor desfecho da sessão é o que vale: quem venceu e foi pior na revanche continua com a missão concluída.

Quem pediu menos movimento no sistema (`this.movimentoReduzido`) joga sem giros, tremores e piscadas. O jogo é o mesmo; só o enfeite sai.

## Jogo que não é de missão

Os oito jogos das missões ficam no registro fixo (`shell/registro.js`). Um módulo que só é baixado quando usado, como o EcoLab, apresenta os jogos dele em tempo de execução:

```js
MiniGames.registrar('ecolab_separacao', {
  titulo: 'Cada um no seu coletor',
  carregar: () => import('./experimento.js'),
  classe: 'Experimento',
  opcoes: { experimento: 'separacao' },   // chega ao jogo no terceiro argumento do construtor
  palcoCheio: true,
  objetivo: '…', comoJogar: '…', aprendizado: { problema: '…', saida: '…', ods: [12] }
});

MiniGames.open('ecolab_separacao', (success, perfect, { pontos }) => { /* pontos é o finalScore da melhor partida vencida */ });
```

O ciclo de vida, a pausa e a tela de resultado são os mesmos dos jogos das missões.

## Pausar e sair no meio da partida

No meio da partida, o botão Voltar e o Esc pausam o jogo, e a saída fica na tela de pausa: um esbarrão não joga a partida fora. Trocar de aba ou apagar a tela também pausa, e o jogo espera o jogador voltar. Antes de a partida começar (carregando, pronto ou erro), Voltar e Esc saem direto.

Sair não passa pelo fim de partida do jogo, então o shell chama `destroy()` antes de esconder a tela. Sem isso, o laço de animação continuaria rodando sobre um DOM já descartado e um resultado atrasado poderia encerrar por engano a missão aberta em seguida. O shell também ignora qualquer resultado que chegue de uma partida que já saiu da tela.

Quem estende `MinigameBase` já herda `pause()`, `resume()` e um `destroy()` que libera tudo o que foi registrado na base. Para isso, registre cada recurso com ciclo de vida pelo caminho da base, nunca direto:

| Recurso | Como criar |
|---|---|
| `setTimeout` / `setInterval` | `this._setTimeout(...)` / `this._setInterval(...)` |
| Prazo dentro da partida | `this.agora() + 3000`, no lugar de `Date.now() + 3000` |
| `GameTimer`, `WaveSystem`, `EventScheduler` | `this.timer = this._own(new GameTimer(...))` |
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
- Classes e ids com um prefixo único do módulo, para não colidir entre jogos. Os oito jogos usam `.m1-` a `.m8-`, a triagem usa `.demo-tri__` e o EcoLab, `.eco-`.
- Sem `window.<algo>` global. Use propriedades da classe ou `let`/`const` locais.
- Pointer events (`pointerdown`/`move`/`up`) ou botões de verdade cobrem mouse e toque: não use `mouse*` e `touch*` separados. Trate `pointercancel`, para nenhum controle ficar preso.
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
