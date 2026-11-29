// Missão 5: Madagascar, "Mergulho nas Redes".
//
// Mergulho de plataforma com câmera lateral. Tartarugas e dugongos estão
// presos em redes de pesca abandonadas: o mergulhador fica perto de cada um
// até a rede soltar. O ar acaba debaixo d'água e volta na superfície. No
// fundo há equipamento de pesca perdido e plástico para recolher. Redes à
// deriva e águas-vivas tiram vida; ouriços no leito também. Vence quem solta
// os 8 animais antes de o ar, o tempo ou as vidas acabarem.
//
// O mundo é medido em unidades próprias (MUNDO_L × MUNDO_A) e desenhado na
// escala da altura do canvas, então o leito e todos os animais ficam sempre
// à vista, em qualquer tela.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import {
  CanvasMinigame,
  PersistenceStore,
  ScoreSystem,
  LivesSystem,
} from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-pedro_borges-5.css';

/* ── Regras da partida ──────────────────────────────────────────────────── */
const VIDAS          = 3;
const TEMPO_TOTAL    = 90;              // segundos
const AR_MAX         = 100;
const AR_GASTO       = AR_MAX / (22 * 60); // debaixo d'água o ar dura 22 s
const AR_RECARGA     = AR_MAX / (4 * 60);  // na superfície enche em 4 s
const AR_POUCO       = 30;
const PASSOS_SOLTAR  = 48;              // 0,8 s perto do animal
const RAIO_SOLTAR    = 40;
const RAIO_RECOLHER  = 24;
const INVULNERAVEL   = 90;              // 1,5 s depois de um dano
const PONTOS_ANIMAL  = 100;
const PONTOS_ITEM    = 20;

/* ── Mundo, em unidades ─────────────────────────────────────────────────── */
const MUNDO_L    = 1500;
const MUNDO_A    = 300;
const FUNDO_Y    = 284;                 // topo do leito
const SUPERFICIE = 10;                  // com a cabeça aqui em cima, respira

/* ── Mergulhador ────────────────────────────────────────────────────────── */
const MERG_L      = 30;
const MERG_A      = 20;
const AFUNDAR     = 0.13;
const NADO        = 0.42;
const SUBIDA_MAX  = -3.2;
const DESCIDA_MAX = 2.6;
const ACEL_LADO   = 0.5;
const VEL_LADO    = 2.6;

const PLATAFORMAS = [
  { x: 110,  y: 205, w: 130, tipo: 'coral' },
  { x: 300,  y: 125, w: 120, tipo: 'rocha' },
  { x: 490,  y: 232, w: 140, tipo: 'casco' },
  { x: 690,  y: 95,  w: 130, tipo: 'coral' },
  { x: 880,  y: 185, w: 130, tipo: 'rocha' },
  { x: 1080, y: 115, w: 130, tipo: 'coral' },
  { x: 1260, y: 215, w: 130, tipo: 'rocha' },
];

const TAMANHO = { tartaruga: { w: 34, h: 20 }, dugongo: { w: 50, h: 22 } };
const NOME = { tartaruga: 'Tartaruga', dugongo: 'Dugongo' };

// Um animal em cada plataforma e um dugongo no leito, longe dos ouriços.
const ANIMAIS = [
  { plataforma: 0, especie: 'tartaruga' },
  { plataforma: 1, especie: 'dugongo' },
  { plataforma: 2, especie: 'tartaruga' },
  { plataforma: 3, especie: 'dugongo' },
  { plataforma: 4, especie: 'tartaruga' },
  { plataforma: 5, especie: 'dugongo' },
  { plataforma: 6, especie: 'tartaruga' },
  { x: 1440, especie: 'dugongo' },
];

// O que está largado no leito: equipamento de pesca perdido e plástico.
const ITENS = {
  rede:    { src: 'waste-fishing-net', nome: 'Rede de pesca',   recolhido: 'recolhida' },
  garrafa: { src: 'waste-plastic-pet', nome: 'Garrafa PET',     recolhido: 'recolhida' },
  sacola:  { src: 'waste-plastic-bag', nome: 'Sacola plástica', recolhido: 'recolhida' },
  isopor:  { src: 'waste-styrofoam',   nome: 'Isopor',          recolhido: 'recolhido' },
};
// Cada um fica a pelo menos 45 unidades de um ouriço: dá para recolher sem se
// espetar.
const ITENS_NO_LEITO = [
  [60, 'rede'], [160, 'garrafa'], [250, 'sacola'], [410, 'rede'], [520, 'isopor'], [590, 'garrafa'],
  [730, 'rede'], [920, 'sacola'], [980, 'garrafa'], [1130, 'rede'], [1310, 'isopor'], [1490, 'sacola'],
];
const TOTAL_ITENS = ITENS_NO_LEITO.length;
const OURICOS = [320, 640, 820, 1040, 1240, 1380];

export const MANIFESTO = {
  essenciais: imagens(Object.values(ITENS).map((i) => i.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const FONTE = '"Outfit", system-ui, sans-serif';

// Sorteio com semente: a partida tem sempre o mesmo começo, e as redes que
// voltam pela borda seguem uma sequência fixa.
function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function caixasSeTocam(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function retanguloRedondo(ctx, x, y, w, h, r) {
  const raio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + raio, y);
  ctx.arcTo(x + w, y, x + w, y + h, raio);
  ctx.arcTo(x + w, y + h, x, y + h, raio);
  ctx.arcTo(x, y + h, x, y, raio);
  ctx.arcTo(x, y, x + w, y, raio);
  ctx.closePath();
}

export class Modulo5 extends CanvasMinigame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);
    this._store = new PersistenceStore('m5');
    this.estado = 'pronto';
    this.escala = 1;
    this.camX = 0;
    this.passo = 0;

    this.teclas = new Set();
    this.toques = { esquerda: new Set(), direita: new Set(), nadar: new Set() };
    // Um toque rápido (aperta e solta antes do próximo passo) ainda conta
    // alguns passos, para o tap mover o mergulhador.
    this.pulsos = { esquerda: 0, direita: 0, nadar: 0 };

    this.livres = 0;
    this.recolhidos = 0;
    this.redesRecolhidas = 0;
    this.ar = AR_MAX;
    this.invulneravel = 0;
    this.ultimoDano = null;
    this.danos = { rede: 0, aguaViva: 0, ourico: 0 };
    this.restante = TEMPO_TOTAL;
    this.fluxo = [];
    this.bolhas = [];
  }

  _imagem(src) {
    return this.recursos?.imagem(sprite(src)) ?? null;
  }

  /* ── Montagem ───────────────────────────────────────────────────────── */

  // Deixa o recife, o mergulhador e os controles prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m5-jogo">
        <div class="mg-jogo__area m5-area">
          <div class="m5-palco"><canvas class="m5-canvas" aria-hidden="true"></canvas></div>
          <div class="m5-controles m5-controles--esq" role="group" aria-label="Nadar para os lados">
            <button type="button" class="m5-botao" data-acao="esquerda" aria-label="Nadar para a esquerda" tabindex="-1">◀</button>
            <button type="button" class="m5-botao" data-acao="direita" aria-label="Nadar para a direita" tabindex="-1">▶</button>
          </div>
          <div class="m5-controles m5-controles--dir" role="group" aria-label="Subir">
            <button type="button" class="m5-botao m5-botao--nadar" data-acao="nadar" aria-label="Subir. Solte para afundar" tabindex="-1">▲<span class="m5-botao__texto">subir</span></button>
          </div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m5-jogo');
    const area = this.container.querySelector('.m5-area');

    this.hud = criarHud(this.raiz, {
      objetivo: 'Liberte os 8 animais presos nas redes',
      itens: [
        { id: 'livres', rotulo: 'Livres', valor: `0 de ${ANIMAIS.length}` },
        { id: 'recolhidos', rotulo: 'Recolhidos', valor: `0 de ${TOTAL_ITENS}` },
        { id: 'ar', rotulo: 'Ar', valor: '100%' },
        { id: 'tempo', rotulo: 'Tempo', valor: `${TEMPO_TOTAL} s` },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, area);

    this.lives = new LivesSystem(VIDAS);
    this.score = new ScoreSystem(this._store, 'best_score');
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));

    this._ligarControles();
    this._criarMundo();
    this._encaixarCanvas(this.container.querySelector('.m5-canvas'), { proporcaoMin: 0.36, proporcaoMax: 1.1 });

    this._mudarEstado('pronto');
    this._expor();
    this._montado = true;
    this.draw();
  }

  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this.inicio = this.agora();
    this._mudarEstado('jogando');
    this.hud.anunciar('Nade até um animal preso e fique perto dele até a rede soltar.');
    this.gameLoop();
  }

  aoRedimensionar(W, H) {
    this.escala = H / MUNDO_A;
    this._seguirCamera();
  }

  pause() {
    this._soltarTudo();
    super.pause();
  }

  resume() {
    this._soltarTudo();
    super.resume();
  }

  _mudarEstado(estado) {
    this.estado = estado;
    this.raiz.dataset.estado = estado;
  }

  /* ── Controles ──────────────────────────────────────────────────────── */

  // Teclado no documento inteiro; botões na tela com pointer events, um dedo
  // por botão, para dar para segurar "direita" e "subir" juntos.
  _ligarControles() {
    const acaoDaTecla = {
      ArrowLeft: 'esquerda', KeyA: 'esquerda',
      ArrowRight: 'direita', KeyD: 'direita',
      ArrowUp: 'nadar', KeyW: 'nadar', Space: 'nadar',
    };
    const jogando = () => this.gameActive && !this.pausado;

    this._listen(window, 'keydown', (e) => {
      const acao = acaoDaTecla[e.code];
      if (!acao || e.ctrlKey || e.altKey || e.metaKey || !jogando()) return;
      e.preventDefault();
      if (!e.repeat) this.pulsos[acao] = 8;
      this.teclas.add(e.code);
    });
    this._listen(window, 'keyup', (e) => {
      if (!acaoDaTecla[e.code]) return;
      this.teclas.delete(e.code);
      if (jogando()) e.preventDefault();
    });
    this._listen(window, 'blur', () => this._soltarTudo());
    this.acaoDaTecla = acaoDaTecla;

    this.botoes = [...this.container.querySelectorAll('.m5-botao')];
    for (const botao of this.botoes) {
      const acao = botao.dataset.acao;
      const soltar = (e) => {
        if (!this.toques[acao].delete(e.pointerId)) return;
        if (!this.toques[acao].size) botao.classList.remove('m5-botao--ativo');
      };
      botao.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this._marcarToque(e);
        if (!jogando()) return;
        try { botao.setPointerCapture(e.pointerId); } catch (erro) { /* evento sem ponteiro ativo */ }
        this.toques[acao].add(e.pointerId);
        this.pulsos[acao] = 8;
        botao.classList.add('m5-botao--ativo');
      });
      botao.addEventListener('pointerup', soltar);
      botao.addEventListener('pointercancel', soltar);
      botao.addEventListener('lostpointercapture', soltar);
      botao.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Os botões aparecem em aparelho de toque. Quem tem mouse e teclado joga
    // com a tela inteira; um toque no jogo também traz os botões.
    const toque = window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(any-pointer: coarse)').matches;
    this.raiz.classList.toggle('m5-jogo--toque', toque);
    this.container.querySelector('.m5-palco').addEventListener('pointerdown', (e) => this._marcarToque(e));
  }

  _marcarToque(e) {
    if (e.pointerType === 'touch') this.raiz.classList.add('m5-jogo--toque');
  }

  _soltarTudo() {
    this.teclas.clear();
    for (const conjunto of Object.values(this.toques)) conjunto.clear();
    for (const acao of Object.keys(this.pulsos)) this.pulsos[acao] = 0;
    this.botoes?.forEach((b) => b.classList.remove('m5-botao--ativo'));
  }

  _segurando(acao) {
    if (this.toques[acao].size || this.pulsos[acao] > 0) return true;
    for (const codigo of this.teclas) if (this.acaoDaTecla[codigo] === acao) return true;
    return false;
  }

  /* ── Mundo ──────────────────────────────────────────────────────────── */

  _criarMundo() {
    const rnd = sorteio(5);
    this.rnd = sorteio(55);

    this.mergulhador = { x: 30, y: 2, vx: 0, vy: 0, w: MERG_L, h: MERG_A, dir: 1, noChao: false };
    this.plataformas = PLATAFORMAS.map((p) => ({ ...p, h: 12 }));

    this.animais = ANIMAIS.map((def) => {
      const { w, h } = TAMANHO[def.especie];
      const plat = def.plataforma !== undefined ? this.plataformas[def.plataforma] : null;
      const x = plat ? plat.x + plat.w / 2 : def.x;
      const base = plat ? plat.y : FUNDO_Y;
      return {
        especie: def.especie, x, y: base - h / 2, w, h,
        dir: x < MUNDO_L / 2 ? 1 : -1,
        progresso: 0, avisado: false, livre: false, saida: 0,
      };
    });

    this.itens = ITENS_NO_LEITO.map(([x, tipo], i) => ({
      x, y: FUNDO_Y - 10, tipo, def: ITENS[tipo], recolhido: false, giro: (i % 2 ? -1 : 1) * 0.25,
    }));

    this.ouricos = OURICOS.map((x) => ({ x: x - 12, y: FUNDO_Y - 13, w: 24, h: 13 }));

    // Começa calmo: uma rede à deriva e duas águas-vivas, longe da largada.
    this.perigos = [];
    this._novaRede(900, 150, 0.55);
    this._novaAguaViva(560, 170);
    this._novaAguaViva(1180, 120);
    this.ondasLiberadas = 0;

    this.tubaroes = [
      { x: 300, y: 70, vx: 0.35, tam: 0.8 },
      { x: 1200, y: 200, vx: -0.28, tam: 0.65 },
    ];

    this.algas = Array.from({ length: 34 }, () => ({
      x: rnd() * MUNDO_L, altura: 16 + rnd() * 40, fase: rnd() * Math.PI * 2, cor: rnd() < 0.55 ? '#1a6b3a' : '#2d8b55',
    }));
    this.corais = Array.from({ length: 18 }, () => ({
      x: 20 + rnd() * (MUNDO_L - 40), tam: 0.5 + rnd() * 0.8, cor: `hsl(${330 + rnd() * 50}, 60%, 50%)`,
    }));
    this.peixes = Array.from({ length: 10 }, () => ({
      x: rnd() * MUNDO_L, y: 30 + rnd() * 200, vel: 0.25 + rnd() * 0.6,
      dir: rnd() < 0.5 ? 1 : -1, tam: 4 + rnd() * 6, cor: `hsl(${Math.floor(rnd() * 360)}, 60%, 58%)`,
    }));
  }

  _novaRede(x, baseY, vx) {
    this.perigos.push({ tipo: 'rede', x, baseY, y: baseY, w: 46, h: 34, vx, fase: this.rnd() * 6 });
  }

  _novaAguaViva(x, baseY) {
    const vx = (this.rnd() < 0.5 ? -1 : 1) * (0.18 + this.rnd() * 0.15);
    this.perigos.push({ tipo: 'aguaViva', x, baseY, y: baseY, w: 18, h: 24, vx, fase: this.rnd() * 6 });
  }

  // Perigo novo entra pela borda mais longe do mergulhador.
  _reforcar(tipo) {
    const daEsquerda = this.mergulhador.x > MUNDO_L / 2;
    const x = daEsquerda ? -50 : MUNDO_L + 10;
    const baseY = 80 + this.rnd() * 140;
    if (tipo === 'rede') this._novaRede(x, baseY, (daEsquerda ? 1 : -1) * (0.5 + this.rnd() * 0.3));
    else this._novaAguaViva(daEsquerda ? 30 : MUNDO_L - 50, baseY);
  }

  /* ── Atualização ────────────────────────────────────────────────────── */

  update() {
    if (!this.gameActive) return;
    this.passo++;
    const decorrido = (this.agora() - this.inicio) / 1000;

    this._mover();
    this._moverPerigos(decorrido);
    this._moverEnfeites();

    // A vitória vem antes de tudo: soltou o oitavo, acabou, e nada mais conta.
    this._soltarAnimais();
    if (!this.gameActive) return;
    this._recolherItens();
    this._respirar();
    if (!this.gameActive) return;
    this._verificarDanos();
    if (!this.gameActive) return;

    const restante = Math.max(0, Math.ceil(TEMPO_TOTAL - decorrido));
    if (restante !== this.restante) {
      this.restante = restante;
      this.hud.definir('tempo', `${restante} s`);
      this.hud.alerta('tempo', restante <= 15);
    }
    if (decorrido >= TEMPO_TOTAL) { this._encerrar('tempo'); return; }

    this._expor();
  }

  _mover() {
    const m = this.mergulhador;
    const esq = this._segurando('esquerda');
    const dir = this._segurando('direita');
    const nadando = this._segurando('nadar');
    for (const acao of Object.keys(this.pulsos)) if (this.pulsos[acao] > 0) this.pulsos[acao]--;
    this.nadando = nadando;

    if (esq && !dir) { m.vx = Math.max(m.vx - ACEL_LADO, -VEL_LADO); m.dir = -1; }
    else if (dir && !esq) { m.vx = Math.min(m.vx + ACEL_LADO, VEL_LADO); m.dir = 1; }
    else m.vx *= 0.86;

    if (nadando) m.vy = Math.max(m.vy - NADO, SUBIDA_MAX);
    m.vy = Math.min(m.vy + AFUNDAR, DESCIDA_MAX);

    const baseAntes = m.y + m.h;
    m.x = Math.max(0, Math.min(m.x + m.vx, MUNDO_L - m.w));
    m.y += m.vy;
    m.noChao = false;

    if (m.y < 0) { m.y = 0; m.vy = Math.max(0, m.vy); }
    if (m.y + m.h >= FUNDO_Y) { m.y = FUNDO_Y - m.h; m.vy = Math.min(0, m.vy); m.noChao = true; }

    // Plataformas só seguram por cima: dá para subir através delas.
    if (m.vy >= 0) {
      for (const p of this.plataformas) {
        const sobre = m.x + m.w - 4 > p.x && m.x + 4 < p.x + p.w;
        if (sobre && baseAntes <= p.y + 0.01 && m.y + m.h >= p.y) {
          m.y = p.y - m.h;
          m.vy = 0;
          m.noChao = true;
          break;
        }
      }
    }

    if (nadando && !this.movimentoReduzido && this.passo % 8 === 0 && this.bolhas.length < 30) {
      this.bolhas.push({ x: m.x + (m.dir > 0 ? m.w - 4 : 4), y: m.y + 4, r: 1.5 + Math.random() * 1.5, vida: 70 });
    }
    this._seguirCamera();
  }

  _seguirCamera() {
    if (!this.mergulhador || !this.W) return;
    const largura = this.W / this.escala;
    const centro = this.mergulhador.x + this.mergulhador.w / 2;
    this.camX = largura >= MUNDO_L
      ? (MUNDO_L - largura) / 2
      : Math.max(0, Math.min(centro - largura / 2, MUNDO_L - largura));
  }

  // A dificuldade sobe com o tempo de jogo: mais perigos e mais rápidos.
  _moverPerigos(decorrido) {
    const ondas = [[20, 'rede'], [40, 'aguaViva'], [60, 'rede']];
    while (this.ondasLiberadas < ondas.length && decorrido >= ondas[this.ondasLiberadas][0]) {
      this._reforcar(ondas[this.ondasLiberadas][1]);
      this.ondasLiberadas++;
    }
    const pressa = 1 + 0.6 * Math.min(1, decorrido / TEMPO_TOTAL);

    for (const p of this.perigos) {
      p.x += p.vx * pressa;
      if (p.tipo === 'rede') {
        p.y = p.baseY + Math.sin(this.passo * 0.02 + p.fase) * 14;
        if (p.vx > 0 && p.x > MUNDO_L + 60) { p.x = -60 - p.w; p.baseY = 80 + this.rnd() * 140; }
        if (p.vx < 0 && p.x < -60 - p.w) { p.x = MUNDO_L + 60; p.baseY = 80 + this.rnd() * 140; }
      } else {
        p.y = p.baseY + Math.sin(this.passo * 0.015 + p.fase) * 20;
        if ((p.x < 20 && p.vx < 0) || (p.x > MUNDO_L - 20 - p.w && p.vx > 0)) p.vx = -p.vx;
      }
    }
  }

  _moverEnfeites() {
    for (const t of this.tubaroes) {
      t.x += t.vx;
      if (t.x > MUNDO_L + 120) t.x = -120;
      if (t.x < -120) t.x = MUNDO_L + 120;
    }
    for (const f of this.peixes) {
      f.x += f.vel * f.dir;
      if (f.x > MUNDO_L + 30) f.x = -30;
      if (f.x < -30) f.x = MUNDO_L + 30;
    }
    for (const b of this.bolhas) { b.y -= 0.7; b.vida--; }
    this.bolhas = this.bolhas.filter((b) => b.vida > 0 && b.y > SUPERFICIE);
    for (const a of this.animais) if (a.livre && a.saida < 1) a.saida = Math.min(1, a.saida + 1 / 90);
    for (const f of this.fluxo) {
      if (!this.movimentoReduzido) f.y -= 0.35;
      f.vida--;
    }
    this.fluxo = this.fluxo.filter((f) => f.vida > 0);
  }

  _centro() {
    const m = this.mergulhador;
    return { x: m.x + m.w / 2, y: m.y + m.h / 2 };
  }

  _soltarAnimais() {
    const c = this._centro();
    for (const a of this.animais) {
      if (a.livre) continue;
      const perto = Math.hypot(c.x - a.x, c.y - a.y) <= RAIO_SOLTAR;
      if (!perto) {
        a.progresso = Math.max(0, a.progresso - 1 / 24);
        if (a.progresso === 0) a.avisado = false;
        continue;
      }
      a.progresso = Math.min(1, a.progresso + 1 / PASSOS_SOLTAR);
      if (!a.avisado) {
        a.avisado = true;
        this.hud.anunciar(`Soltando ${a.especie === 'dugongo' ? 'o dugongo' : 'a tartaruga'}. Fique perto.`);
      }
      if (a.progresso < 1) continue;

      a.livre = true;
      this.livres++;
      this.score.add(PONTOS_ANIMAL);
      this._flutuar(a.x, a.y - a.h, `${NOME[a.especie]} livre! +${PONTOS_ANIMAL}`, '#ffe066');
      this.hud.definir('livres', `${this.livres} de ${ANIMAIS.length}`);
      this.hud.progresso(this.livres / ANIMAIS.length);
      this.hud.anunciar(`${NOME[a.especie]} livre! Faltam ${ANIMAIS.length - this.livres}.`);
      if (this.livres >= ANIMAIS.length) { this._encerrar('vitoria'); return; }
    }
  }

  _recolherItens() {
    const c = this._centro();
    for (const item of this.itens) {
      if (item.recolhido || Math.hypot(c.x - item.x, c.y - item.y) > RAIO_RECOLHER) continue;
      item.recolhido = true;
      this.recolhidos++;
      if (item.tipo === 'rede') this.redesRecolhidas++;
      this.score.add(PONTOS_ITEM);
      const texto = `${item.def.nome} ${item.def.recolhido}`;
      this._flutuar(item.x, item.y - 18, `${texto} +${PONTOS_ITEM}`, '#9be7ff');
      this.hud.definir('recolhidos', `${this.recolhidos} de ${TOTAL_ITENS}`);
      this.hud.anunciar(`${texto}.`);
    }
  }

  _respirar() {
    this.respirando = this.mergulhador.y <= SUPERFICIE;
    const antes = this.ar;
    this.ar = this.respirando
      ? Math.min(AR_MAX, this.ar + AR_RECARGA)
      : Math.max(0, this.ar - AR_GASTO);

    if (Math.ceil(antes) !== Math.ceil(this.ar)) this.hud.definir('ar', `${Math.ceil(this.ar)}%`);
    const pouco = this.ar < AR_POUCO;
    if (pouco !== this.arPouco) {
      this.arPouco = pouco;
      this.hud.alerta('ar', pouco);
      if (pouco) this.hud.anunciar('Pouco ar! Suba para respirar.');
    }
    if (this.ar <= 0) this._encerrar('ar');
  }

  _verificarDanos() {
    if (this.invulneravel > 0) { this.invulneravel--; return; }
    const m = this.mergulhador;
    const corpo = { x: m.x + 3, y: m.y + 3, w: m.w - 6, h: m.h - 6 };

    for (const p of this.perigos) {
      const folga = p.tipo === 'rede' ? 5 : 3;
      const caixa = { x: p.x + folga, y: p.y + folga, w: p.w - folga * 2, h: p.h - folga * 2 };
      if (caixasSeTocam(corpo, caixa)) { this._dano(p.tipo, p.x + p.w / 2); return; }
    }
    for (const o of this.ouricos) {
      if (caixasSeTocam(corpo, o)) { this._dano('ourico', o.x + o.w / 2); return; }
    }
  }

  _dano(causa, deOndeX) {
    const m = this.mergulhador;
    this.invulneravel = INVULNERAVEL;
    this.ultimoDano = causa;
    this.danos[causa]++;
    const lado = m.x + m.w / 2 >= deOndeX ? 1 : -1;
    m.vx = lado * 3;
    m.vy = causa === 'ourico' ? -3 : -1.5;
    const texto = { rede: 'Preso na rede! -1 vida', aguaViva: 'Água-viva! -1 vida', ourico: 'Ouriço! -1 vida' }[causa];
    this._flutuar(m.x + m.w / 2, m.y - 6, texto, '#ff8a80');
    this.lives.lose();
    this.hud.anunciar(`${texto.replace('-1 vida', 'Perdeu uma vida.')}`);
    if (this.lives.isDepleted()) this._encerrar('vidas');
  }

  _flutuar(x, y, texto, cor) {
    this.fluxo.push({ x, y, texto, cor, vida: 80 });
  }

  // Estado legível de fora do canvas, para leitor de tela e testes: onde o
  // mergulhador está, o animal preso mais perto e o perigo mais perto.
  _expor() {
    const c = this._centro();
    const d = this.raiz.dataset;
    const definir = (chave, valor) => { if (d[chave] !== valor) d[chave] = valor; };

    let alvo = null;
    for (const a of this.animais) {
      if (a.livre) continue;
      if (!alvo || Math.hypot(c.x - a.x, c.y - a.y) < Math.hypot(c.x - alvo.x, c.y - alvo.y)) alvo = a;
    }
    const maisPerto = (lista) => {
      let melhor = null;
      let menor = Infinity;
      for (const p of lista) {
        const dist = Math.hypot(c.x - (p.x + p.w / 2), c.y - (p.y + p.h / 2));
        if (dist < menor) { menor = dist; melhor = p; }
      }
      return melhor;
    };
    const centro = (p) => (p ? `${Math.round(p.x + p.w / 2)},${Math.round(p.y + p.h / 2)}` : '');
    const perigo = maisPerto(this.perigos);
    const rede = maisPerto(this.perigos.filter((p) => p.tipo === 'rede'));

    definir('livres', String(this.livres));
    definir('recolhidos', String(this.recolhidos));
    definir('ar', String(Math.ceil(this.ar)));
    definir('tempo', String(this.restante));
    definir('mergulhador', `${Math.round(c.x)},${Math.round(c.y)}`);
    definir('alvo', alvo ? `${Math.round(alvo.x)},${Math.round(alvo.y)}` : '');
    definir('alvoNome', alvo ? alvo.especie : '');
    definir('soltando', String(Math.round((alvo?.progresso ?? 0) * 100)));
    definir('perigo', centro(perigo));
    definir('perigoTipo', perigo ? perigo.tipo : '');
    definir('rede', centro(rede));
  }

  /* ── Desenho ────────────────────────────────────────────────────────── */

  draw() {
    const { ctx, W, H } = this;
    if (!ctx || !W) return;
    const s = this.escala;
    ctx.clearRect(0, 0, W, H);
    this._desenharAgua(ctx);

    ctx.save();
    ctx.scale(s, s);
    ctx.translate(-this.camX, 0);
    this._desenharFundoDoMar(ctx);
    for (const t of this.tubaroes) this._desenharTubarao(ctx, t);
    this._desenharPeixes(ctx);
    for (const p of this.plataformas) this._desenharPlataforma(ctx, p);
    for (const o of this.ouricos) this._desenharOurico(ctx, o);
    this._desenharItens(ctx);
    for (const a of this.animais) this._desenharAnimal(ctx, a);
    for (const p of this.perigos) {
      if (p.tipo === 'rede') this._desenharRedeADeriva(ctx, p);
      else this._desenharAguaViva(ctx, p);
    }
    this._desenharMergulhador(ctx);
    this._desenharBolhas(ctx);
    ctx.restore();

    this._desenharNomes(ctx);
    this._desenharFlutuantes(ctx);
    this._desenharAvisos(ctx);
  }

  _tela(x, y) {
    return { x: (x - this.camX) * this.escala, y: y * this.escala };
  }

  _desenharAgua(ctx) {
    const { W, H } = this;
    const s = this.escala;
    if (this._gradienteH !== H) {
      this._gradiente = ctx.createLinearGradient(0, 0, 0, H);
      this._gradiente.addColorStop(0, '#0d5a7e');
      this._gradiente.addColorStop(0.35, '#0b4566');
      this._gradiente.addColorStop(1, '#061c2e');
      this._gradienteH = H;
    }
    ctx.fillStyle = this._gradiente;
    ctx.fillRect(0, 0, W, H);

    // Raios de luz vindos da superfície
    const t = this.movimentoReduzido ? 0 : this.passo * 0.008;
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#9be7ff';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const rx = W * (0.12 + i * 0.26) + Math.sin(t + i * 1.3) * 14;
      ctx.moveTo(rx - 12, 0); ctx.lineTo(rx + 12, 0);
      ctx.lineTo(rx + 70, H); ctx.lineTo(rx - 70, H);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();

    // Superfície: acima dela é onde se respira
    const linha = SUPERFICIE * s;
    ctx.save();
    ctx.fillStyle = 'rgba(155, 231, 255, 0.16)';
    ctx.fillRect(0, 0, W, linha);
    ctx.strokeStyle = 'rgba(155, 231, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.moveTo(0, linha); ctx.lineTo(W, linha); ctx.stroke();
    ctx.restore();
  }

  _visivel(x, margem = 60) {
    const largura = this.W / this.escala;
    return x > this.camX - margem && x < this.camX + largura + margem;
  }

  _desenharFundoDoMar(ctx) {
    const t = this.movimentoReduzido ? 0 : this.passo;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const cor of ['#1a6b3a', '#2d8b55']) {
      ctx.strokeStyle = cor;
      ctx.beginPath();
      for (const a of this.algas) {
        if (a.cor !== cor || !this._visivel(a.x)) continue;
        const balanco = Math.sin(t * 0.04 + a.fase) * 5;
        ctx.moveTo(a.x, FUNDO_Y);
        ctx.quadraticCurveTo(a.x + balanco, FUNDO_Y - a.altura * 0.5, a.x + balanco * 0.6, FUNDO_Y - a.altura);
      }
      ctx.stroke();
    }
    for (const c of this.corais) {
      if (!this._visivel(c.x)) continue;
      ctx.fillStyle = c.cor;
      ctx.beginPath();
      ctx.arc(c.x, FUNDO_Y - c.tam * 8, c.tam * 8, Math.PI, Math.PI * 2);
      ctx.arc(c.x - c.tam * 7, FUNDO_Y - c.tam * 15, c.tam * 5, Math.PI, Math.PI * 2);
      ctx.arc(c.x + c.tam * 7, FUNDO_Y - c.tam * 12, c.tam * 6, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Leito de areia
    const inicio = Math.max(-200, this.camX - 20);
    const fim = this.camX + this.W / this.escala + 20;
    ctx.fillStyle = '#3b3a26';
    ctx.fillRect(inicio, FUNDO_Y, fim - inicio, MUNDO_A - FUNDO_Y + 4);
    ctx.fillStyle = '#5a5636';
    ctx.fillRect(inicio, FUNDO_Y, fim - inicio, 3);
  }

  _desenharPlataforma(ctx, p) {
    if (!this._visivel(p.x + p.w / 2, p.w)) return;
    const cores = {
      coral: ['#7b3b12', '#c06030'],
      rocha: ['#3a4556', '#5c6e84'],
      casco: ['#252e3c', '#3c4e62'],
    }[p.tipo];
    ctx.save();
    ctx.fillStyle = cores[0];
    retanguloRedondo(ctx, p.x, p.y + 3, p.w, p.h - 3, 3);
    ctx.fill();
    ctx.fillStyle = cores[1];
    retanguloRedondo(ctx, p.x + 2, p.y, p.w - 4, 6, 3);
    ctx.fill();
    if (p.tipo === 'casco') {
      // Casco de barco afundado: rebites na chapa
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      for (let x = p.x + 10; x < p.x + p.w - 6; x += 16) {
        ctx.beginPath(); ctx.arc(x, p.y + 8, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  _desenharOurico(ctx, o) {
    if (!this._visivel(o.x)) return;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h - 5;
    ctx.save();
    ctx.strokeStyle = '#2b1240';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const ang = Math.PI + (i / 10) * Math.PI;
      ctx.moveTo(cx + Math.cos(ang) * 5, cy + Math.sin(ang) * 5);
      ctx.lineTo(cx + Math.cos(ang) * 13, cy + Math.sin(ang) * 10);
    }
    ctx.stroke();
    ctx.fillStyle = '#4a1d6b';
    ctx.beginPath(); ctx.ellipse(cx, cy, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7b3fa3';
    ctx.beginPath(); ctx.ellipse(cx - 2, cy - 2, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _desenharItens(ctx) {
    for (const item of this.itens) {
      if (item.recolhido || !this._visivel(item.x)) continue;
      const img = this._imagem(item.def.src);
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.giro);
      if (img) ctx.drawImage(img, -12, -12, 24, 24);
      ctx.restore();
    }
  }

  _desenharAnimal(ctx, a) {
    if (!this._visivel(a.x)) return;
    const t = this.movimentoReduzido ? 0 : this.passo;
    if (a.livre) {
      // Solto, nada para longe e some.
      if (a.saida >= 1) return;
      ctx.save();
      ctx.globalAlpha = 1 - a.saida;
      const sobe = this.movimentoReduzido ? 0 : a.saida * 60;
      this._desenharEspecie(ctx, a, a.x + a.dir * sobe, a.y - sobe * 0.6);
      ctx.restore();
      return;
    }

    const balanco = Math.sin(t * 0.05 + a.x) * 1.5;
    this._desenharEspecie(ctx, a, a.x, a.y + balanco);

    // A rede em volta do animal
    const rx = a.w / 2 + 8;
    const ry = a.h / 2 + 8;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(a.x, a.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(214, 170, 100, 0.16)';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(232, 196, 130, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let k = -rx - ry; k <= rx + ry; k += 6) {
      ctx.moveTo(a.x + k - ry, a.y - ry); ctx.lineTo(a.x + k + ry, a.y + ry);
      ctx.moveTo(a.x + k + ry, a.y - ry); ctx.lineTo(a.x + k - ry, a.y + ry);
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = '#d9a35b';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(a.x, a.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    // Boias da rede
    ctx.fillStyle = '#ff8c2b';
    for (const dx of [-rx * 0.55, rx * 0.5]) {
      ctx.beginPath(); ctx.arc(a.x + dx, a.y - ry * 0.86, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Anel de progresso: o quanto falta para a rede soltar
    const c = this._centro();
    const perto = Math.hypot(c.x - a.x, c.y - a.y) < RAIO_SOLTAR * 2.2;
    if (perto || a.progresso > 0) {
      const r = rx + 6;
      ctx.save();
      ctx.lineWidth = 3.5 / this.escala;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, Math.PI * 2); ctx.stroke();
      if (a.progresso > 0) {
        ctx.strokeStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(a.x, a.y, r, -Math.PI / 2, -Math.PI / 2 + a.progresso * Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _desenharEspecie(ctx, a, x, y) {
    if (a.especie === 'dugongo') this._desenharDugongo(ctx, x, y, a.dir);
    else this._desenharTartaruga(ctx, x, y, a.dir);
  }

  // Tartaruga-marinha de lado: casco em domo, cabeça e nadadeiras.
  _desenharTartaruga(ctx, x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#8fae6a';
    ctx.beginPath(); ctx.ellipse(-12, 6, 7, 3, 0.5, 0, Math.PI * 2); ctx.fill();          // nadadeira de trás
    ctx.beginPath(); ctx.ellipse(8, 6, 11, 3.4, -0.45, 0, Math.PI * 2); ctx.fill();       // nadadeira da frente
    ctx.beginPath(); ctx.ellipse(16, -1, 5.5, 4.2, 0, 0, Math.PI * 2); ctx.fill();        // cabeça
    ctx.fillStyle = '#1d2b16';
    ctx.beginPath(); ctx.arc(18, -2, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b6b2f';
    ctx.beginPath(); ctx.ellipse(-1, 0, 14, 9, 0, Math.PI, Math.PI * 2); ctx.fill();      // casco
    ctx.fillStyle = '#d8c98e';
    ctx.fillRect(-15, 0, 28, 3);                                                          // plastrão
    ctx.strokeStyle = '#3e4a1f';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-8, -7); ctx.lineTo(-5, 0); ctx.moveTo(1, -9); ctx.lineTo(1, 0); ctx.moveTo(8, -7); ctx.lineTo(6, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Dugongo: corpo cinza arredondado, focinho largo virado para baixo e cauda
  // em meia-lua, como a de uma baleia.
  _desenharDugongo(ctx, x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#7f8c96';
    // Cauda em meia-lua
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.quadraticCurveTo(-27, -2, -30, -9);
    ctx.quadraticCurveTo(-27, -1, -24, 0);
    ctx.quadraticCurveTo(-27, 1, -30, 9);
    ctx.quadraticCurveTo(-27, 2, -19, 2);
    ctx.closePath();
    ctx.fill();
    // Corpo
    ctx.fillStyle = '#98a5ae';
    ctx.beginPath(); ctx.ellipse(-2, 0, 19, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    // Cabeça com o focinho largo para baixo
    ctx.beginPath(); ctx.ellipse(15, 1.5, 8, 7, 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a979f';
    retanguloRedondo(ctx, 17, 3, 8, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#c4ccd2';
    ctx.beginPath(); ctx.ellipse(-1, 4.5, 14, 3.5, 0, 0, Math.PI * 2); ctx.fill();         // barriga
    ctx.fillStyle = '#7f8c96';
    ctx.beginPath(); ctx.ellipse(7, 7, 5, 2.2, 0.7, 0, Math.PI * 2); ctx.fill();          // nadadeira
    ctx.fillStyle = '#1f2a30';
    ctx.beginPath(); ctx.arc(16, -1.5, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _desenharRedeADeriva(ctx, p) {
    if (!this._visivel(p.x, 80)) return;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const raios = [1, 0.82, 0.95, 0.75, 1, 0.86, 0.92, 0.78];
    const contorno = new Path2D();
    raios.forEach((r, i) => {
      const ang = (i / raios.length) * Math.PI * 2;
      const px = cx + Math.cos(ang) * (p.w / 2) * r;
      const py = cy + Math.sin(ang) * (p.h / 2) * r;
      if (i === 0) contorno.moveTo(px, py); else contorno.lineTo(px, py);
    });
    contorno.closePath();
    ctx.save();
    ctx.fillStyle = 'rgba(110, 125, 70, 0.5)';
    ctx.fill(contorno);
    ctx.save();
    ctx.clip(contorno);
    ctx.strokeStyle = 'rgba(215, 222, 160, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let k = -p.w; k <= p.w * 2; k += 6) {
      ctx.moveTo(p.x + k, p.y); ctx.lineTo(p.x + k - p.h, p.y + p.h);
      ctx.moveTo(p.x + k - p.h, p.y); ctx.lineTo(p.x + k, p.y + p.h);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#c9c28a';
    ctx.lineWidth = 1.6;
    ctx.stroke(contorno);
    // Corda solta e boias
    ctx.beginPath();
    ctx.moveTo(p.x + p.w * 0.85, cy + 6);
    ctx.quadraticCurveTo(p.x + p.w + 6, cy + 14, p.x + p.w + 2, cy + 22);
    ctx.stroke();
    ctx.fillStyle = '#ff6b3d';
    ctx.beginPath(); ctx.arc(p.x + p.w * 0.25, p.y + 3, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x + p.w * 0.7, p.y + 2, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _desenharAguaViva(ctx, p) {
    if (!this._visivel(p.x)) return;
    const t = this.movimentoReduzido ? 0 : this.passo;
    const cx = p.x + p.w / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(214, 170, 255, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const tx = p.x + 2 + i * ((p.w - 4) / 4);
      ctx.moveTo(tx, p.y + 9);
      ctx.quadraticCurveTo(tx + Math.sin(t * 0.1 + i) * 3, p.y + 16, tx + Math.sin(t * 0.07 + i) * 2, p.y + p.h);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 150, 255, 0.85)';
    ctx.beginPath(); ctx.arc(cx, p.y + 9, p.w / 2, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath(); ctx.ellipse(cx - 3, p.y + 4, 3, 2, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Tubarão ao longe: só passa, não ataca ninguém.
  _desenharTubarao(ctx, t) {
    if (!this._visivel(t.x, 120)) return;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.translate(t.x, t.y);
    ctx.scale((t.vx >= 0 ? 1 : -1) * t.tam, t.tam);
    ctx.fillStyle = '#9fb3c2';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-42, -12); ctx.lineTo(-38, 0); ctx.lineTo(-42, 10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(4, -20); ctx.lineTo(10, -7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  _desenharPeixes(ctx) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    for (const f of this.peixes) {
      if (!this._visivel(f.x)) continue;
      ctx.fillStyle = f.cor;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.dir, 1);
      ctx.beginPath(); ctx.ellipse(0, 0, f.tam, f.tam * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-f.tam * 0.8, 0); ctx.lineTo(-f.tam * 1.5, -f.tam * 0.5); ctx.lineTo(-f.tam * 1.5, f.tam * 0.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Mergulhador de lado, com cilindro nas costas, máscara e nadadeiras.
  _desenharMergulhador(ctx) {
    const m = this.mergulhador;
    const reduzido = this.movimentoReduzido;
    const ferido = this.invulneravel > 0;
    ctx.save();
    if (ferido && !reduzido && Math.floor(this.invulneravel / 8) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.translate(m.x + m.w / 2, m.y + m.h / 2);
    ctx.scale(m.dir, 1);
    if (!reduzido) ctx.rotate(Math.max(-0.35, Math.min(0.35, m.vy * 0.08)));

    const batida = reduzido ? 0 : Math.sin(this.passo * (this.nadando || Math.abs(m.vx) > 0.5 ? 0.35 : 0.08)) * 3;
    // Pernas e nadadeiras
    ctx.fillStyle = '#16324a';
    ctx.fillRect(-14, -1 + batida * 0.3, 9, 3.4);
    ctx.fillRect(-14, 2 - batida * 0.3, 9, 3.4);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.moveTo(-14, 0 + batida * 0.5); ctx.lineTo(-21, -3 + batida); ctx.lineTo(-21, 3 + batida); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, 4 - batida * 0.5); ctx.lineTo(-21, 1 - batida); ctx.lineTo(-21, 7 - batida); ctx.closePath(); ctx.fill();
    // Cilindro
    ctx.fillStyle = '#ffb703';
    retanguloRedondo(ctx, -6, -8.5, 13, 4.5, 2);
    ctx.fill();
    // Corpo
    ctx.fillStyle = '#1f4e79';
    retanguloRedondo(ctx, -7, -4.5, 17, 9, 4);
    ctx.fill();
    ctx.fillStyle = '#48cae4';
    ctx.fillRect(-5, -0.8, 14, 1.8);
    // Cabeça e máscara
    ctx.fillStyle = '#1f4e79';
    ctx.beginPath(); ctx.arc(12, -1, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bde0fe';
    retanguloRedondo(ctx, 12.5, -4, 4.5, 3.6, 1.2);
    ctx.fill();
    ctx.fillStyle = '#f4a261';
    ctx.beginPath(); ctx.arc(14.5, 2.5, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (ferido) {
      // Contorno de aviso enquanto está protegido depois do dano.
      ctx.save();
      ctx.strokeStyle = '#ff8a80';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.ellipse(m.x + m.w / 2, m.y + m.h / 2, m.w / 2 + 6, m.h / 2 + 6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  _desenharBolhas(ctx) {
    if (!this.bolhas.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 236, 255, 0.7)';
    ctx.lineWidth = 0.8;
    for (const b of this.bolhas) {
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // O nome de cada animal preso, em cima da rede: a tela diz o que é um
  // dugongo, não só desenha.
  _desenharNomes(ctx) {
    const tamanho = Math.round(Math.max(12, Math.min(15, this.H * 0.04)));
    ctx.save();
    ctx.font = `700 ${tamanho}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    for (const a of this.animais) {
      if (a.livre || !this._visivel(a.x)) continue;
      const p = this._tela(a.x, a.y - a.h / 2 - 9);
      const meia = ctx.measureText(NOME[a.especie]).width / 2 + 4;
      ctx.fillStyle = '#fff3c4';
      ctx.fillText(NOME[a.especie], Math.max(meia, Math.min(this.W - meia, p.x)), p.y - 8);
    }
    ctx.restore();
  }

  _desenharFlutuantes(ctx) {
    if (!this.fluxo.length) return;
    const tamanho = Math.round(Math.max(13, Math.min(18, this.H * 0.048)));
    ctx.save();
    ctx.font = `800 ${tamanho}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    for (const f of this.fluxo) {
      const p = this._tela(f.x, f.y);
      const largura = ctx.measureText(f.texto).width;
      const x = Math.max(largura / 2 + 4, Math.min(this.W - largura / 2 - 4, p.x));
      ctx.globalAlpha = Math.min(1, f.vida / 20);
      ctx.fillStyle = f.cor;
      ctx.fillText(f.texto, x, Math.max(tamanho, p.y));
    }
    ctx.restore();
  }

  _desenharAvisos(ctx) {
    const { W, H } = this;
    const tamanho = Math.round(Math.max(13, Math.min(18, W * 0.03, H * 0.05)));
    const faixa = (texto, fundo, cor, y) => {
      ctx.font = `800 ${tamanho}px ${FONTE}`;
      const largura = Math.min(W - 12, ctx.measureText(texto).width + 24);
      const altura = tamanho + 12;
      ctx.fillStyle = fundo;
      retanguloRedondo(ctx, (W - largura) / 2, y, largura, altura, 8);
      ctx.fill();
      ctx.fillStyle = cor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(texto, W / 2, y + altura / 2 + 1);
    };

    ctx.save();
    const topo = SUPERFICIE * this.escala + 6;
    if (this.estado === 'jogando' && this.ar < AR_POUCO && !this.respirando) {
      // O aviso tem texto e seta: não depende só da cor.
      if (!this.movimentoReduzido) ctx.globalAlpha = 0.75 + Math.sin(this.passo * 0.15) * 0.25;
      faixa('↑ Pouco ar! Suba para respirar', 'rgba(140, 20, 20, 0.88)', '#fff', topo);
    } else if (this.respirando && this.ar < AR_MAX && this.estado === 'jogando') {
      faixa('Respirando…', 'rgba(4, 40, 60, 0.75)', '#9be7ff', topo);
    } else if (this.estado === 'pronto' || (this.estado === 'jogando' && this.passo < 300)) {
      faixa('Fique perto do animal até a rede soltar', 'rgba(4, 40, 60, 0.75)', '#e8f6ff', topo);
    }
    ctx.restore();
  }

  /* ── Fim de partida ─────────────────────────────────────────────────── */

  // A base pede um endGame(); aqui ele é o mesmo fechamento de sempre.
  endGame() { this._encerrar(this.livres >= ANIMAIS.length ? 'vitoria' : 'tempo'); }

  _encerrar(motivo) {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.stopLoop();
    this._soltarTudo();
    this.motivo = motivo;
    this.raiz.dataset.fim = motivo;
    this._mudarEstado('fim');
    this._expor();

    const venceu = motivo === 'vitoria';
    const restante = Math.max(0, Math.ceil(TEMPO_TOTAL - (this.agora() - this.inicio) / 1000));
    if (venceu) {
      this.score.add(Math.round(this.ar * 2) + restante * 3);
      if (this.recolhidos >= TOTAL_ITENS) this.score.add(300);
    }
    const pontos = this.score.score;
    const recorde = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);
    this.draw();

    this.finishGame(venceu, pontos, {
      titulo: this._titulo(motivo),
      numeros: [
        ['Pontos', pontos],
        ['Animais livres', `${this.livres} de ${ANIMAIS.length}`],
        ['Recolhidos do fundo', `${this.recolhidos} de ${TOTAL_ITENS}`],
        ['Tempo restante', `${restante} s`],
      ],
      consequencia: this._consequencia(),
      recorde,
    });
  }

  _titulo(motivo) {
    if (motivo === 'vitoria') return 'Os 8 animais estão livres!';
    if (motivo === 'ar') return 'O ar acabou.';
    if (motivo === 'tempo') return 'O tempo acabou.';
    return {
      rede: 'Você ficou preso na rede à deriva.',
      aguaViva: 'As águas-vivas venceram desta vez.',
      ourico: 'Os ouriços venceram desta vez.',
    }[this.ultimoDano] ?? 'As vidas acabaram.';
  }

  // O que esta partida significou, em uma ou duas frases.
  _consequencia() {
    const frases = [];
    const presos = ANIMAIS.length - this.livres;
    if (presos === 0) frases.push('Nenhum animal ficou preso nas redes.');
    else if (this.livres === 0) frases.push('Os 8 animais continuam presos nas redes.');
    else frases.push(`${this.livres} ${this.livres === 1 ? 'animal saiu' : 'animais saíram'} das redes, e ${presos} ${presos === 1 ? 'continua preso' : 'continuam presos'}.`);

    if (this.redesRecolhidas > 0) {
      frases.push(this.redesRecolhidas === 1
        ? 'A rede que você tirou do fundo não prende mais nenhum animal.'
        : `As ${this.redesRecolhidas} redes que você tirou do fundo não prendem mais nenhum animal.`);
    } else if (this.recolhidos > 0) {
      frases.push(`Você tirou ${this.recolhidos} ${this.recolhidos === 1 ? 'peça' : 'peças'} de plástico do fundo.`);
    } else {
      frases.push('O equipamento perdido no fundo continuou lá.');
    }
    return frases.join(' ');
  }
}
