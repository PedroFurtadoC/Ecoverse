// Missão 3: Encostas e nascentes da Mata Atlântica.
//
// Resíduos e animais descem o rio. O jogador leva a rede até o resíduo e
// lança; animal na rede tira pontos. Resíduo que passa desce a encosta e
// custa uma vida. A chuva traz mais resíduo, as ondas apertam o ritmo e os
// power-ups que boiam no rio ajudam por alguns segundos. Vence quem chega ao
// fim do tempo com pelo menos uma vida.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import {
  CanvasMinigame,
  PersistenceStore,
  ScoreSystem,
  ComboSystem,
  LivesSystem,
  ParticleSystem,
  GameTimer,
  PowerUpSystem,
  EcosystemMeter,
  EventScheduler,
  WaveSystem,
  emojiSprite,
} from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-felipe-3.css';

/* ── Regras da partida ──────────────────────────────────────────────────── */
const TOTAL_SECONDS  = 45;
const VIDAS          = 5;
const PONTOS_RESIDUO = 10;
const PONTOS_OLEO    = 25;
const PERDA_ANIMAL   = 5;
const TEMPO_EXTRA_S  = 10;
// Intervalo mínimo entre dois lançamentos (quadros), para a rede não virar metralhadora.
const RECARGA_REDE   = 12;
// Segundos que um item leva para atravessar o rio na velocidade 1. Conta em
// fração do rio, não em pixels: o ritmo é o mesmo no celular e no monitor.
const TRAVESSIA_MIN  = 6.5;
const TRAVESSIA_MAX  = 10;

// Ondas de 10 s com 3 s de respiro. extra: itens a mais por segundo.
const ONDAS = [
  { velocidade: 0.80, extra: 0 },
  { velocidade: 1.00, extra: 0 },
  { velocidade: 1.20, extra: 1 },
  { velocidade: 1.40, extra: 1 },
  { velocidade: 1.65, extra: 2 },
];

const RESIDUOS = [
  { src: 'waste-plastic-pet', nome: 'garrafa PET' },
  { src: 'waste-plastic-bag', nome: 'sacola plástica' },
  { src: 'waste-styrofoam',   nome: 'isopor' },
  { src: 'waste-metal-can',   nome: 'lata' },
  { src: 'waste-glass-jar',   nome: 'pote de vidro' },
  { src: 'waste-cardboard',   nome: 'papelão' },
];
// Vale mais e brilha em laranja, como o barril do jogo original.
const OLEO = { src: 'waste-oil-can', nome: 'lata de óleo' };

const ANIMAIS = [
  { emoji: '🐟', nome: 'peixe' },
  { emoji: '🐸', nome: 'sapo' },
  { emoji: '🦆', nome: 'pato' },
  { emoji: '🦦', nome: 'lontra' },
  { emoji: '🐊', nome: 'jacaré' },
];

const BONUS = {
  rede_gigante: { emoji: '🌀', nome: 'Rede gigante', quadros: 480 },
  camera_lenta: { emoji: '🐢', nome: 'Câmera lenta', quadros: 360 },
  tempo_extra:  { emoji: '⏰', nome: 'Tempo extra',  quadros: 0 },
  ima:          { emoji: '🧲', nome: 'Ímã',          quadros: 0 },
};

export const MANIFESTO = {
  essenciais: imagens([...RESIDUOS, OLEO].map((r) => r.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const FONTE = '"Outfit", system-ui, sans-serif';
const TECLAS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const ehResiduo = (it) => it.tipo === 'residuo' || it.tipo === 'oleo';

export class Modulo3 extends CanvasMinigame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);

    this.itens        = [];
    this.gotas        = [];
    this.chovendo     = false;
    this.intervalo    = false;
    this.velocidade   = ONDAS[0].velocidade;
    // A rede guarda a posição em fração do canvas: girar a tela não a perde.
    this.rede         = { fx: 0.5, fy: 0.5 };
    this.pulso        = 0;
    this.recarga      = 0;
    this.teclas       = new Set();
    this.tempo        = 0;
    this.quadro       = 0;

    this.duracao      = TOTAL_SECONDS;
    this.capturados   = 0;
    this.escapes      = 0;
    this.animaisPegos = 0;

    this.geo          = null;
    this.fundo        = null;
    this.fundoChave   = '';
    this._store       = new PersistenceStore('m3');
  }

  _imagem(src) {
    return this.recursos?.imagem(sprite(src)) ?? null;
  }

  /* ── Encaixe na tela ────────────────────────────────────────────────── */

  // Deitado, o rio corre da direita para a esquerda, com mata em cima e
  // embaixo. De pé, desce de cima para baixo, com mata dos lados.
  _calcularGeometria() {
    const { W, H } = this;
    const deitado = W >= H * 1.05;
    const menor = Math.min(W, H);
    const margem = Math.round(deitado ? H * 0.12 : W * 0.09);
    const rio = deitado
      ? { x: 0, y: margem, w: W, h: H - margem * 2 }
      : { x: margem, y: 0, w: W - margem * 2, h: H };
    const item = Math.round(limitar(menor * 0.095, 42, 68));
    this.geo = {
      deitado,
      margem,
      rio,
      item,
      raio: Math.round(limitar(menor * 0.1, 30, 62)),
      texto: Math.round(limitar(W * 0.022, 13, 20)),
      folga: item * 0.6,
      passoTeclado: Math.max(W, H) / 90,
    };
  }

  aoRedimensionar() {
    this._calcularGeometria();
    this.fundo = null;
    this._expor();
  }

  // Centro de um item na tela, a partir do quanto ele já desceu (u) e de
  // onde está na largura do rio (v).
  _posicao(it) {
    const { deitado, rio, item, folga } = this.geo;
    const tam = it.tamanho * item;
    const balanco = this.movimentoReduzido || it.pego ? 0 : Math.sin(this.tempo * 2 + it.fase) * item * 0.08;
    if (deitado) {
      return {
        x: this.W + tam / 2 - it.u * (this.W + tam),
        y: rio.y + folga + it.v * (rio.h - folga * 2) + balanco,
        tam,
      };
    }
    return {
      x: rio.x + folga + it.v * (rio.w - folga * 2) + balanco,
      y: -tam / 2 + it.u * (this.H + tam),
      tam,
    };
  }

  _raioDaRede() {
    return this.geo.raio * (this.bonus?.isActive('rede_gigante') ? 1.7 : 1);
  }

  /* ── Montagem ───────────────────────────────────────────────────────── */
  // Deixa a tela, a rede e os controles prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m3-jogo" data-estado="pronto">
        <div class="mg-jogo__area m3-area">
          <canvas class="m3-canvas" aria-hidden="true"></canvas>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m3-jogo');

    const area = this.container.querySelector('.m3-area');
    this.hud = criarHud(this.raiz, {
      objetivo: `Segure o rio: só ${VIDAS - 1} resíduos podem descer`,
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${TOTAL_SECONDS} s` },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
        { id: 'combo', rotulo: 'Combo', valor: '×1' },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, area);

    this.lives = new LivesSystem(VIDAS);
    this.combo = new ComboSystem(
      [{ min: 6, multiplier: 3 }, { min: 3, multiplier: 2 }, { min: 0, multiplier: 1 }],
      180,
    );
    this.score       = new ScoreSystem(this._store, 'best_score', this.combo);
    this.parts       = new ParticleSystem();
    this.bonus       = new PowerUpSystem();
    this.ecossistema = new EcosystemMeter(60);
    this.timer       = this._own(new GameTimer(TOTAL_SECONDS));
    this.chuva       = this._own(new EventScheduler([
      { id: 'chuva', minDelay: 15000, maxDelay: 30000, duration: 9000 },
    ]));
    this.ondas       = this._own(new WaveSystem(ONDAS, { waveDuration: 10000, breakDuration: 3000 }));
    this._ligarEventos();

    this.canvas = this.container.querySelector('.m3-canvas');
    this._encaixarCanvas(this.canvas);
    this._ligarControles();

    this._montado = true;
    this.draw();
  }

  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this.raiz.dataset.estado = 'jogando';
    this.timer.start();
    this.chuva.start();
    this.ondas.start();
    for (let i = 0; i < 3; i++) this._setTimeout(() => this._soltarItem(), i * 500);
    this._setInterval(() => {
      if (this.intervalo) return;
      const quantos = 1 + (this.ondas.currentDef?.extra ?? 0) + (this.chovendo ? 1 : 0);
      for (let i = 0; i < quantos; i++) this._soltarItem();
    }, 1000);
    this._agendarBonus();
    this.hud.anunciar('Valendo! Tire os resíduos do rio.');
    this.gameLoop();
  }

  pause() {
    super.pause();
    // Tecla solta enquanto a pausa estava na tela não chega aqui.
    this.teclas.clear();
  }

  _ligarEventos() {
    this.score.on('changed', (pontos) => this.hud.definir('pontos', pontos));
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));
    this.combo.on('increment', () => this.hud.definir('combo', `×${this.combo.getMultiplier()}`));
    this.combo.on('broken', () => this.hud.definir('combo', '×1'));
    this.bonus.on('expired', (id) => this.hud.anunciar(`${BONUS[id].nome} acabou.`));

    this.timer.on('tick', (resto) => {
      this.hud.definir('tempo', `${resto} s`);
      this.hud.alerta('tempo', resto <= 10);
      this.hud.progresso(1 - resto / this.duracao);
    });
    this.timer.on('expired', () => this._encerrar());

    this.ondas.on('waveStart', (num, def) => {
      this.velocidade = def.velocidade;
      this.intervalo = false;
      if (this.gameActive) this.raiz.dataset.estado = 'jogando';
      this.raiz.dataset.onda = String(num);
      if (num > 1) {
        this._aviso(`Onda ${num}: o rio ficou mais rápido!`, '#4dd0e1');
        this.hud.anunciar(`Onda ${num}. O rio ficou mais rápido.`);
      }
    });
    this.ondas.on('breakStart', () => {
      this.intervalo = true;
      this.raiz.dataset.estado = 'intervalo';
    });

    this.chuva.on('start', () => {
      this.chovendo = true;
      this._aviso('Chuva: desce mais resíduo da encosta!', '#a0d8ef');
      this.hud.anunciar('Começou a chover. Desce mais resíduo da encosta.');
    });
    this.chuva.on('end', () => {
      this.chovendo = false;
      this.gotas = [];
    });
  }

  /* ── Controles ──────────────────────────────────────────────────────── */

  _ligarControles() {
    // A rede segue o ponteiro; um toque ou clique lança a rede ali mesmo,
    // sem precisar arrastar antes.
    const mirar = (e) => {
      const { x, y } = this._canvasCoords(e);
      this.rede.fx = limitar(x / this.W, 0, 1);
      this.rede.fy = limitar(y / this.H, 0, 1);
    };
    this.canvas.addEventListener('pointermove', (e) => {
      mirar(e);
      if (!this.gameActive && !this.pausado) this.draw();
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      mirar(e);
      this._lancar();
    });

    this._listen(window, 'keydown', (e) => {
      if (!this.gameActive || this.pausado || e.ctrlKey || e.altKey || e.metaKey) return;
      // Espaço e Enter num botão da barra são do botão, não da rede.
      if (e.target instanceof Element && e.target.closest('button, input, select, textarea, a')) return;
      if (TECLAS[e.code]) {
        e.preventDefault();
        this.teclas.add(e.code);
      } else if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) this._lancar();
      }
    });
    this._listen(window, 'keyup', (e) => this.teclas.delete(e.code));
    this._listen(window, 'blur', () => this.teclas.clear());
  }

  _moverPeloTeclado() {
    if (!this.teclas.size) return;
    let dx = 0;
    let dy = 0;
    for (const code of this.teclas) {
      dx += TECLAS[code][0];
      dy += TECLAS[code][1];
    }
    if (!dx && !dy) return;
    const passo = this.geo.passoTeclado / Math.hypot(dx, dy);
    this.rede.fx = limitar(this.rede.fx + (dx * passo) / this.W, 0, 1);
    this.rede.fy = limitar(this.rede.fy + (dy * passo) / this.H, 0, 1);
  }

  /* ── Itens no rio ───────────────────────────────────────────────────── */

  _soltarItem() {
    if (!this.gameActive) return;
    const sorte = Math.random();
    if (sorte < 0.10) this._novoItem('oleo', OLEO, 1.15);
    else if (sorte < 0.65) this._novoItem('residuo', RESIDUOS[Math.floor(Math.random() * RESIDUOS.length)], 1);
    else this._novoItem('animal', ANIMAIS[Math.floor(Math.random() * ANIMAIS.length)], 1);
  }

  _novoItem(tipo, def, tamanho, travessia = TRAVESSIA_MIN + Math.random() * (TRAVESSIA_MAX - TRAVESSIA_MIN)) {
    this.itens.push({
      tipo,
      def,
      tamanho,
      u: 0,
      v: 0.05 + Math.random() * 0.9,
      passo: 1 / (travessia * 60),
      fase: Math.random() * Math.PI * 2,
      pego: false,
      solto: false,
      alfa: 1,
    });
  }

  _agendarBonus() {
    this._setTimeout(() => {
      if (!this.gameActive) return;
      const ids = Object.keys(BONUS);
      const id = ids[Math.floor(Math.random() * ids.length)];
      this._novoItem('bonus', { id, ...BONUS[id] }, 1, 5 + Math.random() * 2);
      this._agendarBonus();
    }, 18000 + Math.random() * 10000);
  }

  /* ── Rede ───────────────────────────────────────────────────────────── */

  _lancar() {
    if (!this.gameActive || this.pausado || this.recarga > 0) return;
    this.recarga = RECARGA_REDE;
    this.pulso = 1;

    const rx = this.rede.fx * this.W;
    const ry = this.rede.fy * this.H;
    const raio = this._raioDaRede();
    for (const it of this.itens) {
      if (it.pego) continue;
      const p = this._posicao(it);
      if (Math.hypot(p.x - rx, p.y - ry) > raio + p.tam * 0.25) continue;
      this._pegar(it, p);
    }
    this._expor();
  }

  _pegar(it, p) {
    it.pego = true;
    const { texto } = this.geo;

    if (it.tipo === 'bonus') {
      this._ativarBonus(it.def.id);
      if (!this.movimentoReduzido) this.parts.spawnRadial(p.x, p.y, '#a78bfa', 10, 2, 5, 3, 6);
      return;
    }

    if (it.tipo === 'animal') {
      // Não era para pegar: o bicho sai da rede e segue o rio, mas fica
      // apagado para não ser pego de novo.
      it.solto = true;
      this.animaisPegos++;
      this.combo.breakCombo();
      this.score.subtract(PERDA_ANIMAL);
      this.ecossistema.lose(8);
      this.parts.spawnFloat(p.x, p.y - p.tam * 0.6, `✗ Era um ${it.def.nome}! −${PERDA_ANIMAL}`, '#ff8a80', texto);
      this.hud.anunciar(`Era um ${it.def.nome}. Menos ${PERDA_ANIMAL} pontos.`);
      return;
    }

    this.combo.increment();
    const oleo = it.tipo === 'oleo';
    const pontos = this.score.add(oleo ? PONTOS_OLEO : PONTOS_RESIDUO, true);
    this.capturados++;
    this.ecossistema.gain(oleo ? 6 : 4);
    const cor = oleo ? '#ffb74d' : '#7df0c8';
    if (!this.movimentoReduzido) this.parts.spawnRadial(p.x, p.y, cor, 8, 2, 4, 3, 6);
    this.parts.spawnFloat(p.x, p.y - p.tam * 0.6, `✓ +${pontos}`, cor, texto + 2);
    this.hud.anunciar(`Pegou: ${it.def.nome}. Mais ${pontos} pontos.`);
  }

  _ativarBonus(id) {
    const def = BONUS[id];
    const alto = this.H * 0.35;
    if (id === 'ima') {
      let pegos = 0;
      for (const it of this.itens) {
        if (it.pego || !ehResiduo(it)) continue;
        const p = this._posicao(it);
        if (p.x < 0 || p.x > this.W || p.y < 0 || p.y > this.H) continue;
        this._pegar(it, p);
        pegos++;
      }
      const frase = pegos === 1 ? 'puxou 1 resíduo' : `puxou ${pegos} resíduos`;
      this._aviso(`🧲 O ímã ${frase}!`, '#ffd600', alto);
      this.hud.anunciar(`O ímã ${frase}.`);
    } else if (id === 'tempo_extra') {
      this.timer.timeLeft += TEMPO_EXTRA_S;
      this.duracao += TEMPO_EXTRA_S;
      this.hud.definir('tempo', `${this.timer.timeLeft} s`);
      this.hud.alerta('tempo', this.timer.timeLeft <= 10);
      this._aviso(`⏰ Mais ${TEMPO_EXTRA_S} segundos no relógio!`, '#7df0c8', alto);
      this.hud.anunciar(`Tempo extra: mais ${TEMPO_EXTRA_S} segundos.`);
    } else {
      this.bonus.activate(id, def.quadros);
      const segundos = Math.round(def.quadros / 60);
      this._aviso(`${def.emoji} ${def.nome} por ${segundos} s!`, '#c4b5fd', alto);
      this.hud.anunciar(`${def.nome} por ${segundos} segundos.`);
    }
  }

  _aviso(texto, cor, y = this.H * 0.3) {
    this.parts.spawnFloat(this.W / 2, y, texto, cor, Math.round(this.geo.texto * 1.1), -0.6);
  }

  /* ── Update ─────────────────────────────────────────────────────────── */
  update() {
    this.tempo += 1 / 60;
    this.quadro++;
    this.combo.tick();
    this.bonus.tick();
    this.parts.update();
    if (this.recarga > 0) this.recarga--;
    if (this.pulso > 0) this.pulso = Math.max(0, this.pulso - 0.06);
    this._moverPeloTeclado();

    if (this.chovendo && !this.movimentoReduzido) {
      if (Math.random() < 0.4) {
        this.gotas.push({ x: Math.random(), y: -0.05, len: 12 + Math.random() * 18, vel: 0.02 + Math.random() * 0.012 });
      }
      for (const g of this.gotas) g.y += g.vel;
      this.gotas = this.gotas.filter((g) => g.y < 1.05);
    }

    const ritmo = (this.intervalo ? 0.5 : this.velocidade) * (this.bonus.isActive('camera_lenta') ? 0.4 : 1);
    const restantes = [];
    const escaparam = [];
    for (const it of this.itens) {
      if (it.pego && !it.solto) {
        it.alfa -= 0.09;
        if (it.alfa > 0) restantes.push(it);
        continue;
      }
      it.u += it.passo * ritmo;
      if (it.u < 1) restantes.push(it);
      else if (ehResiduo(it)) escaparam.push(it);
    }
    this.itens = restantes;

    // Cada escape custa uma vida; a última encerra na hora, e os escapes
    // seguintes do mesmo quadro já não contam.
    for (const it of escaparam) {
      if (!this.gameActive) return;
      this._escapou(it);
    }
    if (this.gameActive && (escaparam.length || this.quadro % 5 === 0)) this._expor();
  }

  _escapou(it) {
    this.escapes++;
    this.combo.breakCombo();
    this.ecossistema.lose(6);
    const { deitado, texto } = this.geo;
    const p = this._posicao({ ...it, u: 1 });
    const x = deitado ? texto * 7 : limitar(p.x, texto * 7, this.W - texto * 7);
    const y = deitado ? limitar(p.y, texto * 2, this.H - texto * 2) : this.H - texto * 3;
    this.parts.spawnFloat(x, y, '✗ Desceu a encosta!', '#ffb74d', texto);
    this.lives.lose();
    const vidas = this.lives.lives;
    this.hud.anunciar(vidas > 0
      ? `Um resíduo desceu a encosta. ${vidas === 1 ? 'Resta 1 vida' : `Restam ${vidas} vidas`}.`
      : 'Um resíduo desceu a encosta. As vidas acabaram.');
    // Sem vidas, a derrota é na hora: o tempo não pode decidir depois.
    if (this.lives.isDepleted()) this._encerrar();
  }

  // Estado legível de fora do canvas, para testes e ferramentas: onde está
  // a rede (e o raio dela) e onde estão os resíduos e os animais visíveis,
  // em % do canvas, com o resíduo mais perto de escapar primeiro.
  _expor() {
    if (!this.raiz || !this.geo) return;
    const pct = (p) => `${((p.x / this.W) * 100).toFixed(1)},${((p.y / this.H) * 100).toFixed(1)}`;
    const visiveis = this.itens
      .filter((it) => !it.pego)
      .map((it) => ({ it, p: this._posicao(it) }))
      .filter(({ p }) => p.x >= 0 && p.x <= this.W && p.y >= 0 && p.y <= this.H)
      .sort((a, b) => b.it.u - a.it.u);
    const d = this.raiz.dataset;
    d.residuos = visiveis.filter(({ it }) => ehResiduo(it)).map(({ p }) => pct(p)).join(' ');
    d.animais = visiveis.filter(({ it }) => it.tipo === 'animal').map(({ p }) => pct(p)).join(' ');
    d.rede = pct({ x: this.rede.fx * this.W, y: this.rede.fy * this.H });
    d.raio = String(Math.round(this._raioDaRede()));
  }

  /* ── Desenho ────────────────────────────────────────────────────────── */

  // Mata e rio só mudam com a chuva, com a saúde do rio e com o tamanho da
  // tela: são desenhados uma vez e guardados.
  _desenharFundo(ctx) {
    const { W, H } = this;
    const { deitado, margem, rio, texto } = this.geo;
    const saude = Math.round(this.ecossistema.fraction * 4);
    const chave = `${W}x${H}:${this._dpr}:${this.chovendo}:${saude}`;

    if (!this.fundo || this.fundoChave !== chave) {
      const tela = document.createElement('canvas');
      tela.width = Math.round(W * this._dpr);
      tela.height = Math.round(H * this._dpr);
      const c = tela.getContext('2d');
      c.scale(this._dpr, this._dpr);

      c.fillStyle = '#1a6b3c';
      c.fillRect(0, 0, W, H);

      // Rio saudável é azul; quanto mais resíduo passa, mais barrenta a água.
      const limpo = this.chovendo ? ['#1a5080', '#0d2a60'] : ['#1b6fa0', '#1040a0'];
      const turvo = ['#5b6b4a', '#3d4a2e'];
      const t = (1 - saude / 4) * 0.7;
      const agua = deitado
        ? c.createLinearGradient(0, rio.y, 0, rio.y + rio.h)
        : c.createLinearGradient(rio.x, 0, rio.x + rio.w, 0);
      agua.addColorStop(0, misturar(limpo[0], turvo[0], t));
      agua.addColorStop(1, misturar(limpo[1], turvo[1], t));
      c.fillStyle = agua;
      c.fillRect(rio.x, rio.y, rio.w, rio.h);

      // Margens com mata
      c.fillStyle = '#14532d';
      if (deitado) {
        c.fillRect(0, 0, W, margem);
        c.fillRect(0, H - margem, W, margem);
      } else {
        c.fillRect(0, 0, margem, H);
        c.fillRect(W - margem, 0, margem, H);
      }
      // Copas vistas de cima, em três tons. As posições saem de uma conta
      // fixa, para a mata não mudar a cada redesenho.
      const copa = Math.max(9, margem * 0.42);
      const comprimento = deitado ? W : H;
      const largura = deitado ? H : W;
      const tons = ['#0f4a27', '#1c6a38', '#2b8a4a'];
      for (let i = 0, ao = 0; ao < comprimento + copa; i++, ao += copa * 1.15) {
        for (const lado of [0, 1]) {
          const n = i * 2 + lado;
          const fora = margem * (0.18 + ((n * 37) % 10) / 16);
          const raio = copa * (0.75 + ((n * 53) % 10) / 28);
          const atraves = lado === 0 ? fora : largura - fora;
          const x = deitado ? ao : atraves;
          const y = deitado ? atraves : ao;
          c.fillStyle = tons[n % 3];
          c.beginPath();
          c.arc(x, y, raio, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = 'rgba(255, 255, 255, 0.07)';
          c.beginPath();
          c.arc(x - raio * 0.25, y - raio * 0.25, raio * 0.5, 0, Math.PI * 2);
          c.fill();
        }
      }

      // Saída do rio: é por ali que o resíduo desce a encosta.
      const faixa = (deitado ? W : H) * 0.12;
      const sombra = deitado
        ? c.createLinearGradient(faixa, 0, 0, 0)
        : c.createLinearGradient(0, H - faixa, 0, H);
      sombra.addColorStop(0, 'rgba(60, 30, 0, 0)');
      sombra.addColorStop(1, 'rgba(60, 30, 0, 0.55)');
      c.fillStyle = sombra;
      if (deitado) c.fillRect(0, rio.y, faixa, rio.h);
      else c.fillRect(rio.x, H - faixa, rio.w, faixa);

      c.fillStyle = 'rgba(255, 255, 255, 0.85)';
      c.font = `600 ${Math.max(12, texto - 2)}px ${FONTE}`;
      c.textBaseline = 'middle';
      if (deitado) {
        c.textAlign = 'left';
        c.fillText('← encosta abaixo', 8, H - margem / 2);
      } else {
        c.textAlign = 'center';
        c.fillText('↓ encosta abaixo', W / 2, H - texto);
      }

      this.fundo = tela;
      this.fundoChave = chave;
    }
    ctx.drawImage(this.fundo, 0, 0, W, H);

    // Ondinhas na direção da correnteza
    ctx.save();
    ctx.beginPath();
    ctx.rect(rio.x, rio.y, rio.w, rio.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    const fase = this.movimentoReduzido ? 0 : this.tempo * 1.8;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      if (deitado) {
        const y = rio.y + (rio.h / 4) * (i + 0.5);
        for (let x = 0; x <= W; x += 12) {
          const sy = y + Math.sin(x * 0.025 + fase + i * 0.9) * 3;
          if (x === 0) ctx.moveTo(x, sy); else ctx.lineTo(x, sy);
        }
      } else {
        const x = rio.x + (rio.w / 4) * (i + 0.5);
        for (let y = 0; y <= H; y += 12) {
          const sx = x + Math.sin(y * 0.025 - fase + i * 0.9) * 3;
          if (y === 0) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _desenharChuva(ctx) {
    if (!this.chovendo) return;
    ctx.save();
    if (this.movimentoReduzido) {
      ctx.fillStyle = 'rgba(160, 216, 239, 0.08)';
      ctx.fillRect(0, 0, this.W, this.H);
    } else {
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#a0d8ef';
      ctx.lineWidth = 1;
      for (const g of this.gotas) {
        const x = g.x * this.W;
        const y = g.y * this.H;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2, y + g.len);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _desenharItens(ctx) {
    for (const it of this.itens) {
      const p = this._posicao(it);
      const lado = p.tam;
      ctx.save();
      ctx.globalAlpha = it.solto ? 0.45 : it.alfa;

      if (it.tipo === 'oleo' || it.tipo === 'bonus') {
        const cor = it.tipo === 'oleo' ? '#ff9800' : '#a78bfa';
        const brilho = this.movimentoReduzido ? 0.25 : 0.22 + Math.sin(this.tempo * 4) * 0.08;
        ctx.save();
        ctx.globalAlpha *= brilho;
        ctx.fillStyle = cor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, lado * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (it.tipo === 'bonus') {
          ctx.strokeStyle = cor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, lado * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (ehResiduo(it)) {
        const img = this._imagem(it.def.src);
        if (img) ctx.drawImage(img, p.x - lado / 2, p.y - lado / 2, lado, lado);
      } else {
        const glifo = emojiSprite(it.def.emoji, lado * 0.8);
        ctx.drawImage(glifo, p.x - glifo.width / 2, p.y - glifo.height / 2);
      }
      ctx.restore();
    }
  }

  _desenharRede(ctx) {
    const x = this.rede.fx * this.W;
    const y = this.rede.fy * this.H;
    const pulso = this.movimentoReduzido ? 0 : this.pulso;
    const raio = this._raioDaRede() + pulso * 10;
    const mult = this.combo.getMultiplier();
    const cor = this.bonus.isActive('rede_gigante') ? '#c4b5fd'
      : mult >= 3 ? '#ff8a50' : mult >= 2 ? '#ffd600' : '#d4f04a';

    ctx.save();
    // O lançamento acende a rede; o tamanho só pulsa para quem não pediu
    // menos movimento.
    if (this.pulso > 0) {
      ctx.globalAlpha = 0.3 * this.pulso;
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.arc(x, y, raio, 0, Math.PI * 2);
      ctx.fill();
    }
    // Contorno escuro por baixo: a rede aparece sobre água clara e escura.
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, raio, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = cor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * raio, y + Math.sin(a) * raio);
      ctx.lineTo(x - Math.cos(a) * raio, y - Math.sin(a) * raio);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, raio * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();

    // Tempo que falta para o combo cair
    if (this.combo.isActive() && this.combo.comboTimer > 0) {
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, raio + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.combo.getTimerProgress());
      ctx.stroke();
    }
    ctx.restore();
  }

  // Saúde do rio no alto e, logo abaixo, os power-ups ativos.
  _desenharPainel(ctx) {
    const { texto } = this.geo;
    const fonte = Math.max(12, texto - 2);
    const largura = limitar(this.W * 0.36, 160, 260);
    const altura = fonte + 8;
    const x = (this.W - largura) / 2;
    const y = 6;
    const e = this.ecossistema;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    ctx.roundRect(x, y, largura, altura, altura / 2);
    ctx.fill();
    ctx.fillStyle = e.color;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(altura, largura * e.fraction), altura, altura / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 3;
    ctx.font = `700 ${fonte}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Saúde do rio ${Math.round(e.health)}%`, this.W / 2, y + altura / 2 + 1);

    this.bonus.getActiveIds().forEach((id, i) => {
      const def = BONUS[id];
      const segundos = Math.ceil(this.bonus.remaining(id) / 60);
      ctx.fillText(`${def.emoji} ${def.nome}: ${segundos} s`, this.W / 2, y + altura * (i + 1.6));
    });
    ctx.restore();
  }

  _desenharIntervalo(ctx) {
    if (!this.intervalo || !this.gameActive) return;
    const { rio, texto } = this.geo;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(rio.x, rio.y, rio.w, rio.h);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 5;
    ctx.font = `800 ${Math.round(texto * 1.3)}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // No alto do rio, longe de onde a rede costuma estar.
    const y = this.geo.deitado ? rio.y + rio.h * 0.2 : this.H * 0.22;
    ctx.fillText(`Próxima onda em ${this.ondas.breakSecondsLeft} s`, this.W / 2, y);
    ctx.restore();
  }

  draw() {
    if (!this.geo) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    this._desenharFundo(ctx);
    this._desenharItens(ctx);
    this._desenharChuva(ctx);
    this.parts.draw(ctx);
    this._desenharIntervalo(ctx);
    this._desenharRede(ctx);
    this._desenharPainel(ctx);
  }

  /* ── Fim de partida ─────────────────────────────────────────────────── */

  endGame() { this._encerrar(); }

  _encerrar() {
    // Dois resíduos escapando no mesmo quadro, ou o tempo acabando junto
    // com a última vida, chegam aqui duas vezes: só a primeira vale.
    if (!this.gameActive) return;
    this.gameActive = false;
    this.timer.stop();
    this.chuva.stop();
    this.ondas.stop();
    this._clearAllTimers();
    this.stopLoop();
    this.teclas.clear();
    this.intervalo = false;
    this.raiz.dataset.estado = 'fim';
    this.draw();

    const pontos   = this.score.score;
    const semVidas = this.lives.isDepleted();
    const venceu   = !semVidas;
    const recorde  = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);

    this.finishGame(venceu, pontos, {
      titulo: venceu ? 'Rio limpo!' : 'As vidas acabaram.',
      numeros: [
        ['Pontos', pontos],
        ['Resíduos tirados', this.capturados],
        ['Desceram a encosta', this.escapes],
        ['Animais na rede', this.animaisPegos],
      ],
      consequencia: this._consequencia(),
      recorde,
    });
  }

  // O que as escolhas desta partida significaram, em uma ou duas frases.
  _consequencia() {
    const frases = [];
    if (this.capturados > 0) {
      frases.push(this.capturados === 1
        ? 'Você tirou 1 resíduo do rio antes que ele descesse a encosta.'
        : `Você tirou ${this.capturados} resíduos do rio antes que eles descessem a encosta.`);
    } else {
      frases.push('Nenhum resíduo saiu do rio nesta partida.');
    }
    if (this.escapes > 0) {
      frases.push(this.escapes === 1 ? '1 escapou rio abaixo.' : `${this.escapes} escaparam rio abaixo.`);
    }
    if (this.animaisPegos > 0) {
      frases.push(this.animaisPegos === 1
        ? '1 animal foi parar na rede: da próxima vez, mire só no resíduo.'
        : `${this.animaisPegos} animais foram parar na rede: da próxima vez, mire só no resíduo.`);
    }
    return frases.join(' ');
  }
}

// Mistura duas cores #rrggbb; t vai de 0 (só a primeira) a 1 (só a segunda).
function misturar(a, b, t) {
  const canais = (cor) => [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  const [x, y] = [canais(a), canais(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
