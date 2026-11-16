// Easter egg: minigame escondido de triagem rápida.
// Disparado pela sequência de teclas "ECO" em qualquer lugar fora de um input.
// Completar com pelo menos 60% de acertos desbloqueia a conquista "egg_triagem".

import { criarRelogio } from '../shell/relogio.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-demo.css';

const CATEGORIAS = {
  paper:    { bin: 'bin-paper',    nome: 'Papel',     cor: '#1976D2' },
  plastic:  { bin: 'bin-plastic',  nome: 'Plástico',  cor: '#D32F2F' },
  metal:    { bin: 'bin-metal',    nome: 'Metal',     cor: '#F1C40F' },
  glass:    { bin: 'bin-glass',    nome: 'Vidro',     cor: '#388E3C' },
  organic:  { bin: 'bin-organic',  nome: 'Orgânico',  cor: '#8D6E63' },
  trash:    { bin: 'bin-trash',    nome: 'Rejeito',   cor: '#9E9E9E' }
};

// Pilhas e eletrônicos ficam de fora: pela Política Nacional de Resíduos
// Sólidos eles voltam pela logística reversa, e nenhum destes coletores serve.
const ITENS = [
  { sprite: 'waste-paper-newspaper',  nome: 'Jornal',          categoria: 'paper'   },
  { sprite: 'waste-cardboard',        nome: 'Papelão',         categoria: 'paper'   },
  { sprite: 'waste-plastic-pet',      nome: 'Garrafa PET',     categoria: 'plastic' },
  { sprite: 'waste-plastic-bag',      nome: 'Sacola plástica', categoria: 'plastic' },
  { sprite: 'waste-metal-can',        nome: 'Lata',            categoria: 'metal'   },
  { sprite: 'waste-nail',             nome: 'Prego',           categoria: 'metal'   },
  { sprite: 'waste-glass-jar',        nome: 'Pote de vidro',   categoria: 'glass'   },
  { sprite: 'waste-banana-peel',      nome: 'Casca de banana', categoria: 'organic' },
  { sprite: 'waste-apple-core',       nome: 'Caroço de maçã',  categoria: 'organic' },
  { sprite: 'waste-coffee-grounds',   nome: 'Borra de café',   categoria: 'organic' },
  { sprite: 'waste-eggshell',         nome: 'Casca de ovo',    categoria: 'organic' },
  { sprite: 'waste-blister',          nome: 'Blíster',         categoria: 'trash'   },
  { sprite: 'waste-sponge',           nome: 'Esponja',         categoria: 'trash'   }
];

const RODADAS = 8;
const TEMPO_TOTAL = 60;

export const MANIFESTO = {
  essenciais: imagens([...Object.values(CATEGORIAS).map((c) => c.bin), ...ITENS.map((i) => i.sprite)]),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

export class TriagemEasterEgg {
  constructor(container, onGameEnd) {
    this.container = container;
    this.onGameEnd = onGameEnd;
    this.itemAtual = null;
    this.acertos = 0;
    this.erros = 0;
    this.rodada = 0;
    this.tempoRestante = TEMPO_TOTAL;
    this.timerId = null;
    this.fila = [];
    this.encerrado = false;
    // Fim de partida já decidido, à espera de mostrar o resultado.
    this.finalizando = false;
    // Tempo da partida: para na pausa, e os timers do jogo contam por ele.
    this.relogio = criarRelogio();
  }

  // Deixa os coletores e o primeiro resíduo na tela, sem contar tempo. O
  // shell chama antes de liberar o botão "Jogar".
  montar() {
    this.fila = this.embaralhar([...ITENS]).slice(0, RODADAS);
    this.renderShell();
    this.proximaRodada();
    this._montado = true;
  }

  start() {
    if (!this._montado) this.montar();
    this.iniciarTimer();
  }

  pause() { this.relogio.pausar(); }
  resume() { this.relogio.retomar(); }

  embaralhar(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  renderShell() {
    this.container.innerHTML = `
      <section class="demo-tri">
        <p class="demo-tri__tag">🥚 Easter egg desbloqueado</p>
        <header class="demo-tri__header">
          <div class="demo-tri__stat">
            <span class="demo-tri__stat-label">Tempo</span>
            <span class="demo-tri__timer" id="demo-timer">${TEMPO_TOTAL}s</span>
          </div>
          <div class="demo-tri__stat">
            <span class="demo-tri__stat-label">Acertos</span>
            <span class="demo-tri__score" id="demo-score">0/${RODADAS}</span>
          </div>
        </header>

        <div class="demo-tri__stage">
          <div class="demo-tri__item-wrap">
            <img class="demo-tri__item" id="demo-item" alt="" />
            <p class="demo-tri__item-name" id="demo-item-name"></p>
            <p class="demo-tri__hint">Onde este resíduo deve ir?</p>
          </div>
        </div>

        <div class="demo-tri__bins" id="demo-bins"></div>

        <p class="demo-tri__feedback" id="demo-feedback" aria-live="polite"></p>
      </section>
    `;

    const bins = this.container.querySelector('#demo-bins');
    Object.entries(CATEGORIAS).forEach(([key, cat]) => {
      const btn = document.createElement('button');
      btn.className = 'demo-tri__bin';
      btn.dataset.categoria = key;
      btn.style.setProperty('--demo-bin-color', cat.cor);
      btn.innerHTML = `
        <img src="${sprite(cat.bin)}" alt="" aria-hidden="true" />
        <span>${cat.nome}</span>
      `;
      btn.addEventListener('click', () => this.escolher(key));
      bins.appendChild(btn);
    });
  }

  proximaRodada() {
    if (this.encerrado || this.finalizando) return;
    if (this.rodada >= RODADAS) {
      this.terminar();
      return;
    }
    this.itemAtual = this.fila[this.rodada];
    const img = this.container.querySelector('#demo-item');
    const name = this.container.querySelector('#demo-item-name');
    img.src = sprite(this.itemAtual.sprite);
    img.classList.remove('demo-tri__item--enter');
    void img.offsetWidth;
    img.classList.add('demo-tri__item--enter');
    name.textContent = this.itemAtual.nome;
    this.feedback('');
  }

  escolher(categoria) {
    if (!this.itemAtual || this.encerrado || this.finalizando) return;
    const item = this.itemAtual;
    // Solta o item já na primeira escolha: sem isso, cliques repetidos durante
    // os 700 ms até a próxima rodada contavam o mesmo item várias vezes.
    this.itemAtual = null;
    const correto = categoria === item.categoria;
    if (correto) {
      this.acertos++;
      this.feedback('Correto!', 'sucesso');
    } else {
      this.erros++;
      const certo = CATEGORIAS[item.categoria].nome;
      this.feedback(`Vai pro ${certo}`, 'erro');
    }
    this.atualizarScore();
    this.rodada++;
    this.relogio.depois(() => this.proximaRodada(), 700);
  }

  feedback(msg, tipo) {
    const el = this.container.querySelector('#demo-feedback');
    if (!el) return;
    el.textContent = msg;
    el.className = 'demo-tri__feedback';
    if (tipo) el.classList.add(`demo-tri__feedback--${tipo}`);
  }

  atualizarScore() {
    const el = this.container.querySelector('#demo-score');
    if (el) el.textContent = `${this.acertos}/${RODADAS}`;
  }

  iniciarTimer() {
    this.timerId = this.relogio.aCada(() => {
      this.tempoRestante--;
      const el = this.container.querySelector('#demo-timer');
      if (el) el.textContent = `${this.tempoRestante}s`;
      if (this.tempoRestante <= 0) this.terminar();
    }, 1000);
  }

  terminar() {
    if (this.encerrado || this.finalizando) return;
    this.finalizando = true;
    this.itemAtual = null;
    if (this.timerId) this.relogio.cancelar(this.timerId);
    this.timerId = null;
    const taxa = this.acertos / RODADAS;
    const success = taxa >= 0.6;
    const perfect = this.acertos === RODADAS;
    this.mostrarResultado(success, perfect);
    this.relogio.depois(() => this.finishGame(success, this.acertos, perfect), 2400);
  }

  mostrarResultado(success, perfect) {
    const stage = this.container.querySelector('.demo-tri__stage');
    if (!stage) return;
    const titulo = perfect ? 'Triagem perfeita!' : success ? 'Bom trabalho!' : 'Não foi dessa vez';
    const subtitulo = perfect
      ? `Você acertou todos os ${RODADAS} itens.`
      : `${this.acertos} de ${RODADAS} corretas.`;
    stage.innerHTML = `
      <div class="demo-tri__result">
        <h3>${titulo}</h3>
        <p>${subtitulo}</p>
      </div>
    `;
  }

  finishGame(success, score, perfect) {
    if (this.encerrado) return;
    this.encerrado = true;
    this.relogio.limpar();
    this.onGameEnd({ success, finalScore: score, perfect: perfect === true });
  }

  // Chamado pelo shell quando o jogador sai no meio da partida. O resultado
  // fica agendado pra 2,4 segundos depois da última rodada, então sem isso ele
  // dispararia com o jogo já fechado e encerraria por engano a missão que o
  // jogador tivesse aberto nesse intervalo.
  destroy() {
    this.encerrado = true;
    this.relogio.limpar();
  }
}
