// Missão 7: Microplástico na Grande Barreira de Coral.
//
// Plástico e peixes atravessam o recife em direção aos corais. O jogador
// recolhe o plástico tocando nele e deixa os peixes passarem. Plástico que
// chega aos corais e toque em peixe custam saúde ao recife. Vence quem chega
// ao fim dos 60 segundos com o recife vivo.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import { criarRelogio } from '../shell/relogio.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-thiago-7.css';

const DURACAO_MS     = 60_000;
const DANO_PLASTICO  = 7;
const DANO_PEIXE     = 10;
const PONTOS_PLASTICO = 10;
const CHANCE_PEIXE   = 0.3;
// A dificuldade sobe com o tempo de partida: no começo um item leva 7 s para
// cruzar o recife e nasce um por segundo; no fim, 3,2 s e pouco mais de dois
// por segundo.
const TRAVESSIA_INICIO_MS = 7000;
const TRAVESSIA_FIM_MS    = 3200;
const INTERVALO_INICIO_MS = 1050;
const INTERVALO_FIM_MS    = 430;

const PLASTICOS = [
  { id: 'pet',    sprite: 'waste-plastic-pet',  nome: 'garrafa PET',   artigo: 'A' },
  { id: 'sacola', sprite: 'waste-plastic-bag',  nome: 'sacola',        artigo: 'A' },
  { id: 'micro',  sprite: 'waste-microplastic', nome: 'microplástico', artigo: 'O' },
  { id: 'isopor', sprite: 'waste-styrofoam',    nome: 'isopor',        artigo: 'O' },
];
const PEIXE = { id: 'peixe', nome: 'peixe' };
const CORES_DE_PEIXE = ['', 'm7-peixe--azul', 'm7-peixe--verde'];

export const MANIFESTO = {
  essenciais: imagens(PLASTICOS.map((p) => p.sprite)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const misturar = (a, b, t) => a + (b - a) * t;

export class Modulo7 {
  constructor(container, onGameEnd) {
    this.container = container;
    this.onGameEnd = onGameEnd;
    // Tempo da partida: para na pausa, e os timers do jogo contam por ele.
    this.relogio = criarRelogio();
    this.quadro = null;
    this.pausado = false;
    this.encerrado = false;
    this.laco = () => this._laco();
    this.aoTeclar = (e) => this._tecla(e);
    this._zerar();
  }

  get movimentoReduzido() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  _zerar() {
    this.itens = [];
    this.proximoId = 1;
    this.tempo = 0;
    this.ateNascer = INTERVALO_INICIO_MS * 0.5;
    this.ateBolha = 0;
    this.saude = 100;
    this.pontos = 0;
    this.combo = 0;
    this.multiplicador = 1;
    this.maiorCombo = 0;
    this.recolhidos = 0;
    this.chegaram = 0;
    this.peixesTocados = 0;
    this.foco = null;
    this.segundosNoHud = null;
  }

  // Deixa o recife, o placar e os controles prontos, sem contar tempo.
  montar() {
    this.relogio.limpar();
    this._zerar();
    this.encerrado = false;

    this.container.innerHTML = `
      <div class="mg-jogo m7-jogo" data-estado="pronto">
        <div class="mg-jogo__area m7-area">
          <div class="m7-decor" aria-hidden="true">
            <div class="m7-raios"></div>
            <div class="m7-areia"></div>
          </div>
          <div class="m7-campo" tabindex="-1" role="group" aria-label="Recife: plástico e peixes passando"></div>
          <div class="m7-recife">
            <div class="m7-recife__corais" aria-hidden="true">
              <span class="m7-coral m7-coral--1"></span>
              <span class="m7-coral m7-coral--2"></span>
              <span class="m7-coral m7-coral--3"></span>
              <span class="m7-coral m7-coral--4"></span>
              <span class="m7-coral m7-coral--5"></span>
            </div>
            <p class="m7-recife__rotulo" aria-hidden="true">Corais <strong>100%</strong></p>
          </div>
          <div class="m7-dano" aria-hidden="true"></div>
        </div>
      </div>`;

    this.raiz = this.container.querySelector('.m7-jogo');
    this.area = this.raiz.querySelector('.m7-area');
    this.campo = this.raiz.querySelector('.m7-campo');
    this.recife = this.raiz.querySelector('.m7-recife');
    this.rotuloSaude = this.raiz.querySelector('.m7-recife__rotulo strong');
    this.decor = this.raiz.querySelector('.m7-decor');
    this.dano = this.raiz.querySelector('.m7-dano');

    this.hud = criarHud(this.raiz, {
      objetivo: 'Proteja o recife até o tempo acabar',
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${DURACAO_MS / 1000} s` },
        { id: 'recife', rotulo: 'Corais', valor: '100%' },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
        { id: 'combo', rotulo: 'Combo', valor: '×1' },
      ],
    });
    this.raiz.insertBefore(this.hud.el, this.area);
    this._mostrarSaude();

    // Girar o aparelho ou mudar a janela refaz as faixas e o tamanho dos
    // itens; a posição de cada um ao longo do caminho é guardada em fração.
    this.observador?.disconnect();
    this.observador = new ResizeObserver(() => this._medir());
    this.observador.observe(this.area);
    this._medir();

    if (!this.movimentoReduzido) this._criarNeve();

    document.removeEventListener('keydown', this.aoTeclar);
    document.addEventListener('keydown', this.aoTeclar);
    this.relogio.pausar();
    this._montado = true;
  }

  start() {
    if (!this._montado) this.montar();
    this._montado = false;
    this.relogio.retomar();
    this.raiz.dataset.estado = 'jogando';
    this.ultimo = this.relogio.agora();
    this.quadro = requestAnimationFrame(this.laco);
  }

  pause() {
    if (this.pausado) return;
    this.pausado = true;
    this.relogio.pausar();
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
  }

  resume() {
    if (!this.pausado) return;
    this.pausado = false;
    this.relogio.retomar();
    this.ultimo = this.relogio.agora();
    if (!this.encerrado && this.raiz?.dataset.estado === 'jogando') this.quadro = requestAnimationFrame(this.laco);
  }

  destroy() {
    this.encerrado = true;
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
    this.relogio.limpar();
    this.observador?.disconnect();
    this.observador = null;
    document.removeEventListener('keydown', this.aoTeclar);
  }

  /* ── Encaixe na tela ────────────────────────────────────────────── */

  // Deitado, o fluxo corre da esquerda para os corais à direita. De pé, de
  // cima para os corais embaixo, para aproveitar a altura da tela.
  _medir() {
    if (!this.area) return;
    const w = this.area.clientWidth;
    const h = this.area.clientHeight;
    if (!w || !h) return;
    const vertical = h > w * 1.05;
    this.raiz.dataset.fluxo = vertical ? 'vertical' : 'horizontal';

    const cw = this.campo.clientWidth;
    const ch = this.campo.clientHeight;
    const caminho = vertical ? ch : cw;
    const travessa = vertical ? cw : ch;
    const tam = Math.round(Math.max(48, Math.min(travessa / 4.2, caminho / 4.5, 104)));
    const faixas = Math.max(2, Math.min(7, Math.floor(travessa / (tam * 1.15))));

    this.geo = { vertical, cw, ch, caminho, travessa, tam, faixas };
    this.campo.style.setProperty('--tam', `${tam}px`);
    this.area.style.setProperty('--altura', `${h}px`);
    for (const item of this.itens) this._posicionar(item);
  }

  // Coordenadas de um item na tela a partir do quanto ele já andou (p, de 0
  // a 1) e da faixa (f, o centro dela em fração da largura do caminho).
  _coordenadas(p, f) {
    const { vertical, cw, ch, tam } = this.geo;
    return vertical
      ? { x: f * cw - tam / 2, y: p * (ch - tam) }
      : { x: p * (cw - tam), y: f * ch - tam / 2 };
  }

  _posicionar(item) {
    const { x, y } = this._coordenadas(item.p, item.f);
    item.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (item.arte && !this.movimentoReduzido) item.arte.style.transform = `rotate(${item.giro.toFixed(1)}deg)`;
  }

  /* ── Laço ───────────────────────────────────────────────────────── */

  _laco() {
    if (this.encerrado || this.pausado) return;
    const agora = this.relogio.agora();
    const dt = Math.min(agora - this.ultimo, 100);
    this.ultimo = agora;
    this._passo(dt);
    if (!this.encerrado) this.quadro = requestAnimationFrame(this.laco);
  }

  _passo(dt) {
    this.tempo = Math.min(DURACAO_MS, this.tempo + dt);
    const dificuldade = this.tempo / DURACAO_MS;

    const segundos = Math.ceil((DURACAO_MS - this.tempo) / 1000);
    if (segundos !== this.segundosNoHud) {
      this.segundosNoHud = segundos;
      this.hud.definir('tempo', `${segundos} s`);
      this.hud.alerta('tempo', segundos <= 10);
      this.raiz.dataset.tempo = String(segundos);
    }

    this.ateNascer -= dt;
    // Se não há faixa livre, tenta de novo no próximo quadro.
    if (this.ateNascer <= 0 && this._nascer()) {
      this.ateNascer = misturar(INTERVALO_INICIO_MS, INTERVALO_FIM_MS, dificuldade) * (0.8 + Math.random() * 0.4);
    }

    const avanco = dt / misturar(TRAVESSIA_INICIO_MS, TRAVESSIA_FIM_MS, dificuldade);
    // Todos andam na mesma velocidade, então ninguém alcança quem vai na frente.
    for (const item of [...this.itens]) {
      item.p += avanco;
      item.giro += item.giroVel * dt;
      if (item.p >= 1) {
        this._chegou(item);
        if (this.encerrado) return;
      } else {
        this._posicionar(item);
      }
    }

    if (!this.movimentoReduzido) {
      this.ateBolha -= dt;
      if (this.ateBolha <= 0) { this._criarBolha(); this.ateBolha = 900 + Math.random() * 600; }
    }

    if (this.tempo >= DURACAO_MS) this._encerrar('tempo');
  }

  /* ── Itens ──────────────────────────────────────────────────────── */

  _nascer() {
    const { faixas, tam, travessa, caminho } = this.geo;
    const livres = [];
    for (let i = 0; i < faixas; i++) {
      const f = (i + 0.5) / faixas;
      const ocupada = this.itens.some((it) =>
        Math.abs(it.f - f) * travessa < tam * 1.05 && it.p * (caminho - tam) < tam * 1.4);
      if (!ocupada) livres.push(f);
    }
    if (!livres.length) return false;
    const f = livres[Math.floor(Math.random() * livres.length)];

    const peixe = Math.random() < CHANCE_PEIXE;
    const def = peixe ? PEIXE : PLASTICOS[Math.floor(Math.random() * PLASTICOS.length)];
    const id = this.proximoId++;

    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = `m7-item m7-item--${def.id}`;
    el.dataset.id = String(id);
    el.dataset.tipo = peixe ? 'peixe' : 'plastico';
    el.dataset.item = def.id;
    el.dataset.estado = 'nadando';
    el.setAttribute('aria-label', def.nome);

    let arte = null;
    if (peixe) {
      const corpo = document.createElement('span');
      const cor = CORES_DE_PEIXE[Math.floor(Math.random() * CORES_DE_PEIXE.length)];
      corpo.className = `m7-peixe ${cor}`.trim();
      el.append(corpo);
    } else {
      arte = document.createElement('img');
      arte.className = 'm7-item__arte';
      arte.src = sprite(def.sprite);
      arte.alt = '';
      arte.draggable = false;
      el.append(arte);
    }

    const item = {
      id, def, el, arte, f, p: 0,
      peixe,
      giro: Math.random() * 360,
      giroVel: (Math.random() - 0.5) * 0.12,
    };

    // pointerdown recolhe na hora: com o item andando, o dedo pode já não
    // estar em cima dele quando sobe. O click cobre Enter e Espaço.
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); this._recolher(item); });
    el.addEventListener('click', () => this._recolher(item));
    el.addEventListener('focus', () => { this.foco = id; this.raiz.dataset.foco = String(id); });
    el.addEventListener('blur', () => {
      if (this.foco === id) { this.foco = null; this.raiz.dataset.foco = ''; }
    });

    this.itens.push(item);
    this._posicionar(item);
    this.campo.append(el);
    return true;
  }

  _tirar(item) {
    const i = this.itens.indexOf(item);
    if (i !== -1) this.itens.splice(i, 1);
    item.fora = true;
    // O item em foco vai sair: o foco fica no recife, e a próxima seta
    // começa de novo pelo item mais perto dos corais.
    if (document.activeElement === item.el) this.campo.focus({ preventScroll: true });
  }

  _recolher(item) {
    if (this.encerrado || this.pausado || item.fora || this.raiz.dataset.estado !== 'jogando') return;
    this._tirar(item);
    const { x, y } = this._coordenadas(item.p, item.f);
    const meio = this.geo.tam / 2;
    item.el.dataset.estado = 'recolhido';

    if (item.peixe) {
      this.peixesTocados++;
      this._quebrarCombo();
      item.el.classList.add('m7-item--assustado');
      this._aviso(`✗ Peixe! −${DANO_PEIXE}%`, x + meio, y, 'ruim');
      this.hud.anunciar('Era um peixe! Os corais perderam saúde.');
      this._sumir(item.el, 450);
      this._ferir(DANO_PEIXE);
      return;
    }

    this.recolhidos++;
    this.combo++;
    this.maiorCombo = Math.max(this.maiorCombo, this.combo);
    this.multiplicador = Math.min(3, 1 + Math.floor(this.combo / 5) * 0.5);
    const ganho = Math.round(PONTOS_PLASTICO * this.multiplicador);
    this.pontos += ganho;
    this.hud.definir('pontos', this.pontos);
    this.hud.definir('combo', `×${this.multiplicador.toLocaleString('pt-BR')}`);
    item.el.classList.add('m7-item--recolhido');
    this._aviso(`+${ganho}`, x + meio, y, 'bom');
    const nome = item.def.nome.charAt(0).toUpperCase() + item.def.nome.slice(1);
    this.hud.anunciar(`${nome} ${item.def.artigo === 'A' ? 'recolhida' : 'recolhido'}. Mais ${ganho} pontos.`);
    this._sumir(item.el, 250);
  }

  // Chegou aos corais: peixe segue viagem, plástico machuca o recife.
  _chegou(item) {
    this._tirar(item);
    item.el.remove();
    if (item.peixe) return;

    this.chegaram++;
    this._quebrarCombo();
    const { x, y } = this._coordenadas(1, item.f);
    this._aviso(`−${DANO_PLASTICO}%`, x + this.geo.tam / 2, y, 'ruim');
    this.hud.anunciar(`${item.def.artigo} ${item.def.nome} chegou aos corais.`);
    if (!this.movimentoReduzido) {
      this.recife.classList.remove('m7-recife--ferido');
      void this.recife.offsetWidth;
      this.recife.classList.add('m7-recife--ferido');
    }
    this._ferir(DANO_PLASTICO);
  }

  _ferir(quanto) {
    this.saude = Math.max(0, this.saude - quanto);
    this._mostrarSaude();
    if (!this.movimentoReduzido) {
      this.dano.classList.add('m7-dano--ativo');
      this.relogio.depois(() => this.dano?.classList.remove('m7-dano--ativo'), 150);
    }
    if (this.saude <= 0) this._encerrar('saude');
  }

  _mostrarSaude() {
    const texto = `${this.saude}%`;
    this.hud.definir('recife', texto);
    this.hud.progresso(this.saude / 100);
    this.hud.alerta('recife', this.saude <= 30);
    this.rotuloSaude.textContent = texto;
    this.raiz.dataset.saude = String(this.saude);
    this.raiz.style.setProperty('--saude', String(this.saude / 100));
  }

  _quebrarCombo() {
    this.combo = 0;
    this.multiplicador = 1;
    this.hud.definir('combo', '×1');
  }

  _sumir(el, ms) {
    el.disabled = true;
    if (this.movimentoReduzido) { el.remove(); return; }
    this.relogio.depois(() => el.remove(), ms);
  }

  // Texto curto no lugar da ação: o resultado não depende só de cor.
  _aviso(texto, x, y, tipo) {
    const aviso = document.createElement('span');
    aviso.className = `m7-aviso m7-aviso--${tipo}`;
    aviso.setAttribute('aria-hidden', 'true');
    aviso.textContent = texto;
    const { cw, ch } = this.geo;
    aviso.style.left = `${Math.min(Math.max(x, 40), cw - 40)}px`;
    aviso.style.top = `${Math.min(Math.max(y, 8), ch - 32)}px`;
    this.campo.append(aviso);
    this.relogio.depois(() => aviso.remove(), 800);
  }

  /* ── Teclado ────────────────────────────────────────────────────── */

  // As setas passam o foco pelos itens, do mais perto dos corais para o mais
  // longe; Enter ou Espaço no item em foco recolhe (é um botão).
  _tecla(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (this.encerrado || this.pausado || this.raiz?.dataset.estado !== 'jogando') return;
    const tecla = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const passo = { ArrowRight: 1, ArrowDown: 1, d: 1, ArrowLeft: -1, ArrowUp: -1, a: -1 }[tecla];
    if (!passo) return;
    e.preventDefault();
    this._moverFoco(passo);
  }

  _moverFoco(passo) {
    const fila = [...this.itens].sort((a, b) => b.p - a.p);
    if (!fila.length) return;
    const atual = fila.findIndex((it) => it.id === this.foco);
    const proximo = atual === -1 ? 0 : (atual + passo + fila.length) % fila.length;
    fila[proximo].el.focus({ preventScroll: true });
  }

  /* ── Enfeite ────────────────────────────────────────────────────── */

  _criarNeve() {
    for (let i = 0; i < 14; i++) {
      const floco = document.createElement('span');
      floco.className = 'm7-neve';
      floco.style.left = `${Math.random() * 100}%`;
      floco.style.top = `${-Math.random() * 30}%`;
      floco.style.setProperty('--tx', `${(Math.random() - 0.5) * 160}px`);
      floco.style.setProperty('--d', `${10 + Math.random() * 18}s`);
      floco.style.animationDelay = `${-Math.random() * 20}s`;
      this.decor.append(floco);
    }
  }

  _criarBolha() {
    const bolha = document.createElement('span');
    bolha.className = 'm7-bolha';
    const tamanho = 8 + Math.random() * 18;
    const duracao = 4 + Math.random() * 5;
    bolha.style.width = bolha.style.height = `${tamanho}px`;
    bolha.style.left = `${Math.random() * 100}%`;
    bolha.style.setProperty('--x', `${(Math.random() - 0.5) * 90}px`);
    bolha.style.setProperty('--d', `${duracao}s`);
    this.decor.append(bolha);
    this.relogio.depois(() => bolha.remove(), duracao * 1000);
  }

  /* ── Fim de partida ─────────────────────────────────────────────── */

  _encerrar(motivo) {
    if (this.encerrado) return;
    this.encerrado = true;
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
    this.relogio.limpar();
    document.removeEventListener('keydown', this.aoTeclar);
    this.raiz.dataset.estado = 'fim';
    for (const item of this.itens) item.el.disabled = true;

    const venceu = motivo === 'tempo' && this.saude > 0;
    const perfeito = venceu && this.chegaram === 0 && this.peixesTocados === 0;
    const segundos = Math.floor(this.tempo / 1000);
    const numeros = [
      ['Pontos', this.pontos],
      ['Plástico recolhido', `${this.recolhidos} de ${this.recolhidos + this.chegaram}`],
      ['Saúde dos corais', `${this.saude}%`],
    ];
    if (!venceu) numeros.push(['Tempo', `${segundos} de ${DURACAO_MS / 1000} s`]);

    this.onGameEnd({
      success: venceu,
      finalScore: this.pontos,
      perfect: perfeito,
      resumo: {
        titulo: perfeito ? 'Recife intacto!' : venceu ? 'Recife protegido!' : 'Os corais ficaram sem saúde.',
        numeros,
        consequencia: this._consequencia(),
      },
    });
  }

  // O que as escolhas desta partida significaram, em até duas frases.
  _consequencia() {
    const pecas = (n) => (n === 1 ? '1 peça de plástico' : `${n} peças de plástico`);
    const passaram = this.chegaram === 0 ? 'nenhuma passou'
      : this.chegaram === 1 ? '1 passou' : `${this.chegaram} passaram`;
    let plastico;
    if (this.recolhidos > 0) {
      plastico = `Você recolheu ${pecas(this.recolhidos)} antes que ${this.recolhidos === 1 ? 'chegasse' : 'chegassem'} aos corais, e ${passaram}.`;
    } else if (this.chegaram > 0) {
      plastico = `Nenhum plástico foi recolhido: ${pecas(this.chegaram)} ${this.chegaram === 1 ? 'chegou' : 'chegaram'} aos corais.`;
    } else {
      plastico = 'Nenhum plástico chegou aos corais.';
    }
    const peixes = this.peixesTocados === 0
      ? 'Os peixes passaram em paz.'
      : this.peixesTocados === 1
        ? 'Você tocou em 1 peixe, e isso também custou saúde aos corais.'
        : `Você tocou em ${this.peixesTocados} peixes, e cada toque também custou saúde aos corais.`;
    return `${plastico} ${peixes}`;
  }
}
