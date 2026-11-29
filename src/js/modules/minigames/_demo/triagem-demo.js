// Triagem relâmpago: o minigame escondido. Abre digitando ECO fora de um
// campo de texto ou com três toques rápidos no contador de missões. Oito
// resíduos, um minuto, seis coletores nas cores da CONAMA 275. Acertar pelo
// menos cinco libera a conquista secreta.
//
// Também serve de exemplo mínimo do contrato: src/js/modules/minigames/README.md

import { criarRelogio } from '../shell/relogio.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-demo.css';

const COLETORES = [
  { id: 'paper',   src: 'bin-paper',   label: 'Papel',    nome: 'papel',    cor: 'azul' },
  { id: 'plastic', src: 'bin-plastic', label: 'Plástico', nome: 'plástico', cor: 'vermelho' },
  { id: 'metal',   src: 'bin-metal',   label: 'Metal',    nome: 'metal',    cor: 'amarelo' },
  { id: 'glass',   src: 'bin-glass',   label: 'Vidro',    nome: 'vidro',    cor: 'verde' },
  { id: 'organic', src: 'bin-organic', label: 'Orgânico', nome: 'orgânico', cor: 'marrom' },
  { id: 'trash',   src: 'bin-trash',   label: 'Rejeito',  nome: 'rejeito',  cor: 'cinza' },
];

// Pilhas e eletrônicos ficam de fora: pela Política Nacional de Resíduos
// Sólidos eles voltam pela logística reversa, e nenhum destes coletores serve.
const RESIDUOS = [
  { src: 'waste-paper-newspaper', nome: 'Jornal',          coletor: 'paper' },
  { src: 'waste-cardboard',       nome: 'Papelão',         coletor: 'paper' },
  { src: 'waste-plastic-pet',     nome: 'Garrafa PET',     coletor: 'plastic' },
  { src: 'waste-plastic-bag',     nome: 'Sacola plástica', coletor: 'plastic' },
  { src: 'waste-metal-can',       nome: 'Lata',            coletor: 'metal' },
  { src: 'waste-nail',            nome: 'Prego',           coletor: 'metal' },
  { src: 'waste-glass-jar',       nome: 'Pote de vidro',   coletor: 'glass' },
  { src: 'waste-banana-peel',     nome: 'Casca de banana', coletor: 'organic' },
  { src: 'waste-apple-core',      nome: 'Caroço de maçã',  coletor: 'organic' },
  { src: 'waste-coffee-grounds',  nome: 'Borra de café',   coletor: 'organic' },
  { src: 'waste-eggshell',        nome: 'Casca de ovo',    coletor: 'organic' },
  { src: 'waste-blister',         nome: 'Blíster',         coletor: 'trash' },
  { src: 'waste-sponge',          nome: 'Esponja',         coletor: 'trash' },
];

const RODADAS       = 8;
const PARA_VENCER   = 5;
const TEMPO_TOTAL   = 60;
const PAUSA_ENTRE_MS = 900;

export const MANIFESTO = {
  essenciais: imagens([...COLETORES, ...RESIDUOS].map((d) => d.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

export class TriagemEasterEgg {
  constructor(container, onGameEnd) {
    this.container = container;
    this.onGameEnd = onGameEnd;
    this.fila = [];
    this.residuo = null;
    this.rodada = 0;
    this.acertos = 0;
    this.erros = [];
    this.tempoRestante = TEMPO_TOTAL;
    this.encerrado = false;
    // Tempo da partida: para na pausa, e os timers do jogo contam por ele.
    this.relogio = criarRelogio();
    this.aoTeclar = (e) => this._tecla(e);
  }

  // Deixa os coletores e o primeiro resíduo na tela, sem contar tempo.
  montar() {
    this.fila = this._embaralhar([...RESIDUOS]).slice(0, RODADAS);

    this.container.innerHTML = `
      <div class="mg-jogo demo-tri">
        <div class="mg-jogo__area demo-tri__area">
          <div class="demo-tri__palco">
            <img class="demo-tri__item" alt="" />
            <p class="demo-tri__nome"></p>
            <p class="demo-tri__resposta" aria-hidden="true"></p>
          </div>
          <div class="demo-tri__coletores" role="group" aria-label="Coletores"></div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.demo-tri');
    this.imagem = this.raiz.querySelector('.demo-tri__item');
    this.nome = this.raiz.querySelector('.demo-tri__nome');
    this.resposta = this.raiz.querySelector('.demo-tri__resposta');

    this.hud = criarHud(this.raiz, {
      objetivo: `Acerte pelo menos ${PARA_VENCER} dos ${RODADAS} resíduos`,
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${TEMPO_TOTAL} s` },
        { id: 'acertos', rotulo: 'Acertos', valor: `0 de ${RODADAS}` },
      ],
    });
    this.raiz.insertBefore(this.hud.el, this.raiz.firstElementChild);

    const grupo = this.raiz.querySelector('.demo-tri__coletores');
    COLETORES.forEach((coletor, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'demo-tri__coletor';
      botao.dataset.coletor = coletor.id;
      botao.setAttribute('aria-label', `Coletor de ${coletor.nome}, ${coletor.cor}. Tecla ${i + 1}`);
      const img = document.createElement('img');
      img.src = sprite(coletor.src);
      img.alt = '';
      const rotulo = document.createElement('span');
      rotulo.textContent = coletor.label;
      botao.append(img, rotulo);
      botao.addEventListener('click', () => this._escolher(coletor.id));
      grupo.append(botao);
    });

    document.addEventListener('keydown', this.aoTeclar);
    this.relogio.pausar();
    this._proximaRodada();
    this._montado = true;
  }

  start() {
    if (!this._montado) this.montar();
    this.relogio.retomar();
    this.relogio.aCada(() => this._passarSegundo(), 1000);
    this.hud.anunciar(`Resíduo: ${this.residuo.nome}`);
  }

  pause() { this.relogio.pausar(); }
  resume() { this.relogio.retomar(); }

  destroy() {
    this.encerrado = true;
    this.relogio.limpar();
    document.removeEventListener('keydown', this.aoTeclar);
  }

  _embaralhar(lista) {
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
  }

  _tecla(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const coletor = COLETORES[Number(e.key) - 1];
    if (!coletor) return;
    e.preventDefault();
    this._escolher(coletor.id);
  }

  _passarSegundo() {
    this.tempoRestante--;
    this.hud.definir('tempo', `${this.tempoRestante} s`);
    this.hud.alerta('tempo', this.tempoRestante <= 10);
    if (this.tempoRestante <= 0) this._terminar();
  }

  _proximaRodada() {
    if (this.encerrado) return;
    if (this.rodada >= RODADAS) { this._terminar(); return; }

    this.residuo = this.fila[this.rodada];
    this.imagem.src = sprite(this.residuo.src);
    this.imagem.classList.remove('demo-tri__item--entra');
    void this.imagem.offsetWidth;
    this.imagem.classList.add('demo-tri__item--entra');
    this.nome.textContent = this.residuo.nome;
    this.resposta.textContent = '';
    this.resposta.className = 'demo-tri__resposta';

    // Estado legível de fora: leitor de tela e testes sabem o resíduo da vez.
    this.raiz.dataset.estado = 'escolhendo';
    this.raiz.dataset.rodada = String(this.rodada + 1);
    this.raiz.dataset.residuo = this.residuo.src;
    if (!this.relogio.pausado) this.hud.anunciar(`Resíduo: ${this.residuo.nome}`);
  }

  _escolher(coletorId) {
    if (this.encerrado || this.relogio.pausado || this.raiz.dataset.estado !== 'escolhendo') return;
    const residuo = this.residuo;
    const certo = COLETORES.find((c) => c.id === residuo.coletor);
    this.raiz.dataset.estado = 'resposta';

    if (coletorId === residuo.coletor) {
      this.acertos++;
      this.resposta.textContent = '✓ Certo!';
      this.resposta.classList.add('demo-tri__resposta--certo');
      this.hud.anunciar(`Certo: ${residuo.nome} vai no coletor de ${certo.nome}.`);
    } else {
      this.erros.push({ residuo: residuo.nome, coletor: certo.nome });
      this.resposta.textContent = `✗ Vai no coletor de ${certo.nome}`;
      this.resposta.classList.add('demo-tri__resposta--errado');
      this.hud.anunciar(`Errado. ${residuo.nome} vai no coletor de ${certo.nome}, o ${certo.cor}.`);
    }

    this.hud.definir('acertos', `${this.acertos} de ${RODADAS}`);
    this.hud.progresso(this.acertos / PARA_VENCER);
    this.rodada++;
    this.relogio.depois(() => this._proximaRodada(), PAUSA_ENTRE_MS);
  }

  _terminar() {
    if (this.encerrado) return;
    this.encerrado = true;
    this.relogio.limpar();
    document.removeEventListener('keydown', this.aoTeclar);
    this.raiz.dataset.estado = 'fim';

    const venceu = this.acertos >= PARA_VENCER;
    const perfeito = this.acertos === RODADAS;
    const lembretes = this.erros.slice(0, 3).map((e) => `${e.residuo.toLowerCase()} vai no coletor de ${e.coletor}`);
    this.onGameEnd({
      success: venceu,
      finalScore: this.acertos,
      perfect: perfeito,
      resumo: {
        titulo: perfeito ? 'Triagem perfeita!' : venceu ? 'Boa triagem!' : this.tempoRestante <= 0 ? 'O tempo acabou.' : 'Faltou pouco.',
        numeros: [
          ['Acertos', `${this.acertos} de ${RODADAS}`],
          ['Tempo que sobrou', `${Math.max(0, this.tempoRestante)} s`],
        ],
        consequencia: lembretes.length
          ? `Para lembrar: ${lembretes.join('; ')}.`
          : 'Cada um dos oito resíduos foi para o coletor certo.',
      },
    });
  }
}
