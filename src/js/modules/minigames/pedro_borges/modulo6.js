// Missão 6: Limpeza do Pantanal. Jogo de Pedro Borges.
//
// Plataforma de tela única em cinco trechos. A lontra anda pelo aterro, pula
// nos troncos e nas pedras e recolhe todos os resíduos do trecho sem encostar
// nos focos de queimada. Encostar no fogo custa uma vida; o tempo do trecho
// acabar também custa uma, e o trecho recomeça. São 3 vidas para a partida
// inteira. Vence quem limpa os cinco trechos.
//
// O jogo roda num mundo de 160 × 100 unidades, sempre na mesma proporção, e a
// tela só muda a escala: o pulo, as distâncias e a folga entre resíduo e fogo
// são as mesmas em qualquer aparelho.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import { CanvasMinigame, PersistenceStore, ScoreSystem, LivesSystem, ParticleSystem } from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-pedro_borges-6.css';

/* ═══════════════════════════════════════════════════════════════════════
   Regras da partida (medidas em unidades do mundo, tempo em quadros de 1/60 s)
   ═══════════════════════════════════════════════════════════════════════ */
const MUNDO_L   = 160;
const MUNDO_A   = 100;
const CHAO      = 88;      // topo do aterro onde a lontra anda
const HORIZONTE = 62;

const JOGADOR_L = 8;
const JOGADOR_A = 10;
const GRAVIDADE = 0.1;
const PULO      = 2.25;    // sobe uns 25 de altura: alcança um degrau de 18 com folga
const QUEDA_MAX = 3;
const VELOCIDADE = 0.9;
const ACELERACAO = 0.3;
const ATRITO     = 0.8;
const TOLERANCIA_PULO = 8; // pulo apertado até 8 quadros antes de pousar ainda vale
const BEIRADA    = 6;      // e até 6 quadros depois de sair da beirada

const RESIDUO_L  = 8;
const FOGO_L     = 7;
const FOGO_A     = 8;
const FOGO_ALTO  = 20;     // o foco que acende e apaga sobe alto: não dá para pular, só esperar
const AVISO      = 45;     // antes de acender, uma brasa pequena avisa

const VIDAS          = 3;
const INVENCIVEL     = 90;
const PONTOS_RESIDUO = 50;
const PONTOS_TRECHO  = 100;
const PAINEL_QUADROS = 480; // a passagem entre trechos segue sozinha em 8 s
const DICA_QUADROS   = 300;

const FONTE = '"Outfit", system-ui, sans-serif';

/* ── Resíduos ─────────────────────────────────────────────────────────── */
const TIPOS = {
  agrotoxico: { src: 'waste-pesticide-bottle', nome: 'embalagem de agrotóxico' },
  sacola:     { src: 'waste-plastic-bag',      nome: 'sacola plástica' },
  pet:        { src: 'waste-plastic-pet',      nome: 'garrafa PET' },
  lata:       { src: 'waste-metal-can',        nome: 'lata' },
  vidro:      { src: 'waste-glass-jar',        nome: 'pote de vidro' },
};

/* ── Trechos ──────────────────────────────────────────────────────────────
   plataformas: [x inicial, x final, altura do topo, 'tronco'|'pedra']
   residuos:    [x do centro, superfície, tipo]   superfície 0 é o aterro;
                1 em diante, a plataforma de mesmo número na lista
   fogos:       { x, sup } fixo, ou com ritmo { aceso, apagado, fase }

   Os degraus ficam a 18 de altura um do outro (88, 70, 52, 36) e cada
   plataforma alta tem uma de baixo por baixo dela, com pelo menos 12 de
   sobra, para subir pulando reto. Resíduo nunca fica a menos de 22 de um foco
   na mesma superfície: dá para pegar parado em cima dele sem encostar no fogo.
   ─────────────────────────────────────────────────────────────────────── */
const RITMO = (fase) => ({ aceso: 90, apagado: 150, fase });

const TRECHOS = [
  {
    nome: 'Primeiros Passos',
    dica: 'Ande e pule para recolher os 3 resíduos. Neste trecho ainda não tem fogo.',
    tempo: 45,
    plataformas: [[16, 52, 70, 'tronco'], [62, 100, 70, 'tronco'], [88, 128, 52, 'pedra']],
    residuos: [[34, 1, 'pet'], [78, 0, 'sacola'], [116, 3, 'agrotoxico']],
    fogos: [],
  },
  {
    nome: 'Primeiro Foco',
    dica: 'Tem um foco de fogo no chão. Pule por cima dele para não perder vida.',
    tempo: 45,
    plataformas: [[8, 44, 70, 'tronco'], [32, 70, 52, 'tronco'], [118, 152, 70, 'pedra']],
    residuos: [[16, 1, 'lata'], [62, 2, 'agrotoxico'], [112, 0, 'pet'], [140, 3, 'sacola']],
    fogos: [{ x: 84, sup: 0 }],
  },
  {
    nome: 'Tempestade de Resíduos',
    dica: 'São 5 resíduos e 2 focos de fogo: um no chão e outro em cima de um tronco.',
    tempo: 50,
    plataformas: [[6, 40, 70, 'pedra'], [26, 62, 52, 'tronco'], [104, 140, 70, 'tronco'], [126, 158, 52, 'pedra']],
    residuos: [[20, 1, 'sacola'], [34, 2, 'agrotoxico'], [100, 0, 'vidro'], [112, 3, 'pet'], [150, 4, 'agrotoxico']],
    fogos: [{ x: 72, sup: 0 }, { x: 58, sup: 2 }],
  },
  {
    nome: 'Poluição Severa',
    dica: 'O foco do chão acende e apaga. Espere ele apagar para passar.',
    tempo: 55,
    plataformas: [[16, 50, 70, 'tronco'], [38, 72, 52, 'pedra'], [96, 128, 70, 'pedra'], [84, 118, 52, 'tronco'], [100, 134, 36, 'tronco']],
    residuos: [[24, 1, 'pet'], [44, 2, 'lata'], [56, 0, 'sacola'], [102, 3, 'agrotoxico'], [92, 4, 'vidro'], [126, 5, 'agrotoxico']],
    fogos: [{ x: 80, sup: 0, ritmo: RITMO(0) }, { x: 68, sup: 2 }, { x: 124, sup: 3 }],
  },
  {
    nome: 'Resgate do Pantanal',
    dica: 'Último trecho: 8 resíduos, e os dois focos do chão acendem e apagam.',
    tempo: 60,
    plataformas: [[10, 40, 70, 'pedra'], [28, 58, 52, 'tronco'], [16, 46, 36, 'pedra'], [84, 114, 70, 'tronco'], [100, 132, 52, 'pedra'], [142, 158, 70, 'tronco']],
    residuos: [[16, 1, 'pet'], [32, 2, 'lata'], [24, 3, 'agrotoxico'], [88, 0, 'sacola'], [108, 4, 'agrotoxico'], [104, 5, 'vidro'], [150, 0, 'pet'], [152, 6, 'agrotoxico']],
    fogos: [{ x: 66, sup: 0, ritmo: RITMO(0) }, { x: 128, sup: 0, ritmo: RITMO(120) }, { x: 54, sup: 2 }, { x: 128, sup: 5 }],
  },
];

const TOTAL_RESIDUOS = TRECHOS.reduce((n, t) => n + t.residuos.length, 0);
const TOTAL_AGROTOXICO = TRECHOS.reduce((n, t) => n + t.residuos.filter((r) => r[2] === 'agrotoxico').length, 0);

/* O jogo só começa com os sprites dos resíduos já decodificados. */
export const MANIFESTO = {
  essenciais: imagens(Object.values(TIPOS).map((t) => t.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const TECLAS = {
  ArrowLeft: 'esq', a: 'esq', A: 'esq',
  ArrowRight: 'dir', d: 'dir', D: 'dir',
  ' ': 'pulo', Spacebar: 'pulo', ArrowUp: 'pulo', w: 'pulo', W: 'pulo',
};

const BOTAO = 52;      // botões de toque, em px
const BOTAO_FOLGA = 8;

// Quebra um texto em linhas que cabem na largura, com a fonte já no contexto.
function quebrarLinhas(ctx, texto, largura) {
  const linhas = [];
  let linha = '';
  for (const palavra of texto.split(' ')) {
    const teste = linha ? `${linha} ${palavra}` : palavra;
    if (linha && ctx.measureText(teste).width > largura) {
      linhas.push(linha);
      linha = palavra;
    } else {
      linha = teste;
    }
  }
  if (linha) linhas.push(linha);
  return linhas;
}

function chama(ctx, x, base, larg, alt, cor, torcao = 0) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(x - larg / 2, base);
  ctx.bezierCurveTo(x - larg / 2, base - alt * 0.45, x - larg * 0.15 + torcao, base - alt * 0.7, x + torcao, base - alt);
  ctx.bezierCurveTo(x + larg * 0.2 + torcao, base - alt * 0.65, x + larg / 2, base - alt * 0.45, x + larg / 2, base);
  ctx.closePath();
  ctx.fill();
}

const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

export class Modulo6 extends CanvasMinigame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);
    this._store = new PersistenceStore('m6v2');

    /** 'pronto' | 'jogando' | 'passagem' | 'recomeco' | 'fim' */
    this.estado = 'pronto';
    this.indice = 0;
    this.quadro = 0;
    this.plataformas = [];
    this.residuos = [];
    this.fogos = [];
    this.jogador = null;
    this.invencivel = 0;
    this.pedidoPulo = 0;
    this.teclas = { esq: false, dir: false };
    this.toques = { esq: new Set(), dir: new Set(), pulo: new Set() };
    this.empurrao = { lado: 0, quadros: 0 };
    this.flutuantes = [];
    this.dicaQuadros = 0;
    this.painelQuadros = 0;
    this.segundoMostrado = -1;

    // Para o resumo do fim
    this.recolhidosAntes = 0;
    this.agrotoxicoAntes = 0;
    this.vidasNoFogo = 0;
    this.vidasNoTempo = 0;

    this.geo = null;
    this.fundo = null;
    this.toque = false;
  }

  _imagem(src) {
    return this.recursos?.imagem(sprite(src)) ?? null;
  }

  /* ── Montagem ───────────────────────────────────────────────────── */
  // Deixa o trecho 1, a lontra e os controles prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m6-jogo">
        <div class="mg-jogo__area m6-area">
          <canvas class="m6-canvas" aria-hidden="true"></canvas>
          <div class="m6-controles" role="group" aria-label="Controles" hidden>
            <button type="button" class="m6-botao" data-acao="esq" aria-label="Andar para a esquerda">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>
            </button>
            <button type="button" class="m6-botao" data-acao="dir" aria-label="Andar para a direita">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
            </button>
            <button type="button" class="m6-botao m6-botao--pulo" data-acao="pulo" aria-label="Pular">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 15 7-7 7 7"/></svg>
            </button>
          </div>
          <div class="m6-painel" hidden>
            <div class="m6-painel__cartao" role="group" aria-labelledby="m6-painel-titulo">
              <p class="m6-painel__titulo" id="m6-painel-titulo"></p>
              <p class="m6-painel__texto"></p>
              <p class="m6-painel__dica"></p>
              <div class="m6-painel__trilho" aria-hidden="true"><div class="m6-painel__barra"></div></div>
              <button type="button" class="mg-botao mg-botao--principal m6-continuar">Continuar</button>
            </div>
          </div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m6-jogo');
    const area = this.container.querySelector('.m6-area');

    this.hud = criarHud(this.raiz, {
      objetivo: '',
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${TRECHOS[0].tempo} s` },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, area);

    this.painel = {
      caixa: this.container.querySelector('.m6-painel'),
      titulo: this.container.querySelector('.m6-painel__titulo'),
      texto: this.container.querySelector('.m6-painel__texto'),
      dica: this.container.querySelector('.m6-painel__dica'),
      barra: this.container.querySelector('.m6-painel__barra'),
      continuar: this.container.querySelector('.m6-continuar'),
    };
    this.painel.continuar.addEventListener('click', () => this._fecharPainel());

    this.lives = new LivesSystem(VIDAS);
    this.score = new ScoreSystem(this._store, 'best');
    this.parts = new ParticleSystem(0.04, 0.022, 60);
    this.score.on('changed', (pontos) => this.hud.definir('pontos', pontos));
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));

    this._ligarBotoes();
    this.toque = window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
    // Quem toca na tela de um computador com teclado também ganha os botões.
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.toque) {
        this.toque = true;
        this.aoRedimensionar();
        if (this.animFrame === null) this.draw();
      }
    });
    this._ligarTeclado();

    this._encaixarCanvas(this.container.querySelector('.m6-canvas'));

    this._iniciarTrecho(0);
    this._mudarEstado('pronto');
    this._montado = true;
    this.draw();
  }

  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this._mudarEstado('jogando');
    this.hud.anunciar(`Trecho 1 de ${TRECHOS.length}: ${TRECHOS[0].nome}. ${TRECHOS[0].dica}`);
    this.gameLoop();
  }

  // Na pausa nada fica apertado: quem volta não encontra a lontra correndo sozinha.
  pause() {
    super.pause();
    this._soltarTudo();
  }

  _soltarTudo() {
    this.teclas.esq = false;
    this.teclas.dir = false;
    for (const ids of Object.values(this.toques)) ids.clear();
    this.empurrao.quadros = 0;
    this.pedidoPulo = 0;
    this.container.querySelectorAll('.m6-botao--ativo').forEach((b) => b.classList.remove('m6-botao--ativo'));
  }

  _mudarEstado(estado) {
    this.estado = estado;
    this.raiz.dataset.estado = estado;
  }

  /* ── Controles ──────────────────────────────────────────────────── */

  // Botões de verdade, um por ação. Cada dedo é seguido pelo id do ponteiro,
  // então andar e pular ao mesmo tempo funciona.
  _ligarBotoes() {
    this.botoes = [...this.container.querySelectorAll('.m6-botao')];
    for (const botao of this.botoes) {
      const acao = botao.dataset.acao;
      const ids = this.toques[acao];
      const soltar = (e) => {
        ids.delete(e.pointerId);
        if (!ids.size) botao.classList.remove('m6-botao--ativo');
      };
      botao.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { botao.setPointerCapture(e.pointerId); } catch (erro) { /* ponteiro já solto */ }
        ids.add(e.pointerId);
        botao.classList.add('m6-botao--ativo');
        if (acao === 'pulo') this._pedirPulo();
      });
      botao.addEventListener('pointerup', soltar);
      botao.addEventListener('pointercancel', soltar);
      botao.addEventListener('lostpointercapture', soltar);
      botao.addEventListener('contextmenu', (e) => e.preventDefault());
      // Leitor de tela e teclado acionam com clique sem ponteiro (detail 0).
      botao.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        if (acao === 'pulo') this._pedirPulo();
        else this.empurrao = { lado: acao === 'esq' ? -1 : 1, quadros: 15 };
      });
    }
  }

  _ligarTeclado() {
    const acaoDa = (e) => TECLAS[e.key] ?? ({ KeyA: 'esq', KeyD: 'dir', KeyW: 'pulo', Space: 'pulo' })[e.code];
    this._listen(window, 'keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Enter' && (this.estado === 'passagem' || this.estado === 'recomeco')) {
        e.preventDefault();
        this._fecharPainel();
        return;
      }
      const acao = acaoDa(e);
      if (!acao || this.estado !== 'jogando' || this.pausado || !this.gameActive) return;
      e.preventDefault();
      if (acao === 'pulo') { if (!e.repeat) this._pedirPulo(); }
      else this.teclas[acao] = true;
    });
    this._listen(window, 'keyup', (e) => {
      const acao = acaoDa(e);
      if (!acao) return;
      if (acao !== 'pulo') this.teclas[acao] = false;
      if (this.estado === 'jogando') e.preventDefault();
    });
    this._listen(window, 'blur', () => this._soltarTudo());
  }

  _pedirPulo() {
    if (this.estado !== 'jogando' || this.pausado) return;
    this.pedidoPulo = TOLERANCIA_PULO;
  }

  /* ── Encaixe na tela ────────────────────────────────────────────── */

  // O mundo ocupa o maior retângulo que cabe na área, sempre na mesma
  // proporção. No aparelho de toque sobra lugar para os botões: dos lados
  // (aparelho deitado) ou embaixo (de pé), nunca por cima do trecho.
  _calcularGeometria() {
    const { W, H } = this;
    const B = BOTAO, G = BOTAO_FOLGA;
    let layout = 'nenhum';
    let s = Math.min(W / MUNDO_L, H / MUNDO_A);
    let ox, oy;
    const ladoEsq = B * 2 + G * 3;
    const ladoDir = B + G * 2;
    const faixa = B + G * 2;
    if (this.toque) {
      const sLados = Math.min((W - ladoEsq - ladoDir) / MUNDO_L, H / MUNDO_A);
      const sBaixo = Math.min(W / MUNDO_L, (H - faixa) / MUNDO_A);
      if (sLados >= sBaixo) { layout = 'lados'; s = sLados; }
      else { layout = 'baixo'; s = sBaixo; }
    }
    s = Math.max(0.5, s);
    const mw = MUNDO_L * s, mh = MUNDO_A * s;
    const botoes = {};
    if (layout === 'lados') {
      ox = ladoEsq + (W - ladoEsq - ladoDir - mw) / 2;
      oy = (H - mh) / 2;
      const y = Math.min(H - B - G, oy + mh - B - G);
      botoes.esq = { x: G, y };
      botoes.dir = { x: G * 2 + B, y };
      botoes.pulo = { x: W - G - B, y };
    } else if (layout === 'baixo') {
      ox = (W - mw) / 2;
      oy = Math.max(0, (H - faixa - mh) / 2);
      const y = oy + mh + G;
      const esquerda = Math.max(G, ox + G);
      botoes.esq = { x: esquerda, y };
      botoes.dir = { x: esquerda + B + G, y };
      botoes.pulo = { x: Math.min(W - G - B, ox + mw - G - B), y };
    } else {
      ox = (W - mw) / 2;
      oy = (H - mh) / 2;
    }
    this.geo = { s, ox, oy, mw, mh, layout, botoes };
  }

  aoRedimensionar() {
    if (!this.W) return;
    this._calcularGeometria();
    this.fundo = null;
    this.parts?.clear();
    const { ox, oy, mw, mh, layout, botoes } = this.geo;
    this.raiz.dataset.mundo = [ox, oy, mw, mh].map((v) => Math.round(v)).join(' ');
    this.raiz.dataset.controles = layout;
    const grupo = this.container.querySelector('.m6-controles');
    grupo.hidden = layout === 'nenhum';
    grupo.style.width = `${this.W}px`;
    grupo.style.height = `${this.H}px`;
    for (const botao of this.botoes) {
      const pos = botoes[botao.dataset.acao];
      if (!pos) continue;
      botao.style.left = `${pos.x}px`;
      botao.style.top = `${pos.y}px`;
      botao.style.width = `${BOTAO}px`;
      botao.style.height = `${BOTAO}px`;
    }
  }

  /* ── Trecho ─────────────────────────────────────────────────────── */

  _iniciarTrecho(indice) {
    const t = TRECHOS[indice];
    this.indice = indice;
    this.quadro = 0;
    this.plataformas = [
      { x0: 0, x1: MUNDO_L, y: CHAO, tipo: 'chao' },
      ...t.plataformas.map(([x0, x1, y, tipo]) => ({ x0, x1, y, tipo })),
    ];
    this.residuos = t.residuos.map(([x, sup, tipo], i) => ({
      x, sup, tipo, y: this.plataformas[sup].y, recolhido: false, fase: i * 1.7,
    }));
    this.fogos = t.fogos.map((f, i) => ({ ...f, y: this.plataformas[f.sup].y, fase: i * 2.3 }));
    this.jogador = { x: 4, y: CHAO - JOGADOR_A, vx: 0, vy: 0, chao: true, sup: 0, beirada: BEIRADA, lado: 1 };
    this.invencivel = 0;
    this.pedidoPulo = 0;
    this.flutuantes = [];
    this.dicaQuadros = DICA_QUADROS;
    this.segundoMostrado = -1;
    this.parts?.clear();

    this.raiz.dataset.trecho = String(indice + 1);
    this._atualizarMeta();
    this._atualizarTempo();
    this._publicarMapa();
    this._publicarFogos();
    this._publicarJogador();
  }

  _faltam() {
    return this.residuos.reduce((n, r) => n + (r.recolhido ? 0 : 1), 0);
  }

  _atualizarMeta() {
    const faltam = this._faltam();
    const n = this.indice + 1;
    this.raiz.dataset.faltam = String(faltam);
    this.hud.objetivo(faltam
      ? `Trecho ${n} de ${TRECHOS.length}: ${faltam === 1 ? 'falta 1 resíduo' : `faltam ${faltam} resíduos`}`
      : `Trecho ${n} de ${TRECHOS.length}: limpo!`);
    const recolhidos = this.recolhidosAntes + this.residuos.length - faltam;
    this.hud.progresso(recolhidos / TOTAL_RESIDUOS);
  }

  _restanteQuadros() {
    return Math.max(0, TRECHOS[this.indice].tempo * 60 - this.quadro);
  }

  _atualizarTempo() {
    const segundos = Math.ceil(this._restanteQuadros() / 60);
    if (segundos === this.segundoMostrado) return;
    this.segundoMostrado = segundos;
    this.hud.definir('tempo', `${segundos} s`);
    this.hud.alerta('tempo', segundos <= 10);
    this.raiz.dataset.tempo = String(segundos);
    if (segundos === 10 && this.estado === 'jogando') this.hud.anunciar('Faltam 10 segundos.');
  }

  // Estado legível de fora do canvas, para leitor de tela e para os testes,
  // que jogam pela interface sem enxergar o desenho.
  _publicarMapa() {
    this.raiz.dataset.mapa = JSON.stringify({
      plataformas: this.plataformas.map((p) => [p.x0, p.x1, p.y]),
      residuos: this.residuos.filter((r) => !r.recolhido).map((r) => [r.x, r.sup, r.tipo]),
    });
  }

  _publicarFogos() {
    this.raiz.dataset.fogos = JSON.stringify(this.fogos.map((f) => {
      const { aceso, muda } = this._estadoDoFogo(f);
      return [f.x, f.sup, f.ritmo ? 1 : 0, aceso ? 1 : 0, muda];
    }));
  }

  _publicarJogador() {
    const j = this.jogador;
    this.raiz.dataset.jogador = `${j.x.toFixed(2)} ${j.y.toFixed(2)} ${j.vx.toFixed(2)} ${j.chao ? 1 : 0} ${j.sup}`;
  }

  // Foco fixo fica sempre aceso. O de ritmo segue o relógio do trecho, então
  // é previsível: aceso, apagado, e um aviso pouco antes de acender de novo.
  _estadoDoFogo(f) {
    if (!f.ritmo) return { aceso: true, aviso: false, muda: -1 };
    const { aceso, apagado, fase } = f.ritmo;
    const ciclo = aceso + apagado;
    const t = (this.quadro + fase) % ciclo;
    if (t < aceso) return { aceso: true, aviso: false, muda: aceso - t };
    return { aceso: false, aviso: ciclo - t <= AVISO, muda: ciclo - t };
  }

  _alturaDoFogo(f) {
    return f.ritmo ? FOGO_ALTO : FOGO_A;
  }

  /* ── Update ─────────────────────────────────────────────────────── */

  update() {
    if (!this.movimentoReduzido) this.parts.update();
    for (const f of this.flutuantes) {
      if (!this.movimentoReduzido) f.y -= 0.12;
      f.vida--;
    }
    this.flutuantes = this.flutuantes.filter((f) => f.vida > 0);

    if (this.estado === 'passagem' || this.estado === 'recomeco') {
      this.painelQuadros--;
      this.painel.barra.style.transform = `scaleX(${Math.max(0, this.painelQuadros / PAINEL_QUADROS)})`;
      if (this.painelQuadros <= 0) this._fecharPainel();
      return;
    }
    if (this.estado !== 'jogando') return;

    this.quadro++;
    if (this.dicaQuadros > 0) this.dicaQuadros--;
    if (this.invencivel > 0) this.invencivel--;
    this._mover();
    this._publicarJogador();
    if (this.fogos.some((f) => f.ritmo)) this._publicarFogos();

    this._tocarFogo();
    if (this.estado !== 'jogando') return;
    this._recolher();
    if (this.estado !== 'jogando') return;

    this._atualizarTempo();
    if (this._restanteQuadros() <= 0) this._tempoEsgotado();
  }

  _mover() {
    const j = this.jogador;
    if (this.empurrao.quadros > 0) this.empurrao.quadros--;
    const esq = this.teclas.esq || this.toques.esq.size > 0 || (this.empurrao.quadros > 0 && this.empurrao.lado < 0);
    const dir = this.teclas.dir || this.toques.dir.size > 0 || (this.empurrao.quadros > 0 && this.empurrao.lado > 0);

    if (esq && !dir) j.vx = Math.max(j.vx - ACELERACAO, -VELOCIDADE);
    else if (dir && !esq) j.vx = Math.min(j.vx + ACELERACAO, VELOCIDADE);
    else {
      j.vx *= ATRITO;
      if (Math.abs(j.vx) < 0.02) j.vx = 0;
    }
    if (j.vx > 0.05) j.lado = 1;
    else if (j.vx < -0.05) j.lado = -1;

    // Pulo: vale o comando dado um instante antes de pousar e logo depois de
    // sair da beirada, para o botão nunca parecer que falhou.
    if (j.chao) j.beirada = BEIRADA;
    else if (j.beirada > 0) j.beirada--;
    if (this.pedidoPulo > 0 && j.beirada > 0) {
      j.vy = -PULO;
      j.chao = false;
      j.beirada = 0;
      this.pedidoPulo = 0;
    }
    if (this.pedidoPulo > 0) this.pedidoPulo--;

    j.vy = Math.min(j.vy + GRAVIDADE, QUEDA_MAX);
    const peAntes = j.y + JOGADOR_A;
    j.x += j.vx;
    j.y += j.vy;

    if (j.x < 0) { j.x = 0; j.vx = 0; }
    if (j.x > MUNDO_L - JOGADOR_L) { j.x = MUNDO_L - JOGADOR_L; j.vx = 0; }
    // O céu do trecho é o teto: a lontra nunca some acima da tela.
    if (j.y < 0) { j.y = 0; if (j.vy < 0) j.vy = 0; }

    // Troncos e pedras só seguram quem vem de cima; dá para subir pulando
    // por baixo deles.
    j.chao = false;
    j.sup = -1;
    if (j.vy >= 0) {
      const pe = j.y + JOGADOR_A;
      let melhor = -1;
      this.plataformas.forEach((p, i) => {
        if (j.x + JOGADOR_L <= p.x0 || j.x >= p.x1) return;
        if (peAntes > p.y + 0.001 || pe < p.y) return;
        if (melhor < 0 || p.y < this.plataformas[melhor].y) melhor = i;
      });
      if (melhor >= 0) {
        j.y = this.plataformas[melhor].y - JOGADOR_A;
        j.vy = 0;
        j.chao = true;
        j.sup = melhor;
      }
    }
  }

  _tocarFogo() {
    if (this.invencivel > 0) return;
    const j = this.jogador;
    // A área que machuca é um pouco menor que o desenho da lontra.
    const ax0 = j.x + 1, ax1 = j.x + JOGADOR_L - 1, ay0 = j.y + 1, ay1 = j.y + JOGADOR_A;
    for (const f of this.fogos) {
      if (!this._estadoDoFogo(f).aceso) continue;
      const fx0 = f.x - FOGO_L / 2, fx1 = f.x + FOGO_L / 2, fy0 = f.y - this._alturaDoFogo(f);
      if (ax1 <= fx0 || ax0 >= fx1 || ay1 <= fy0 || ay0 >= f.y) continue;
      this._queimou(f);
      return;
    }
  }

  _queimou(fogo) {
    const j = this.jogador;
    this.vidasNoFogo++;
    this.invencivel = INVENCIVEL;
    // Um empurrão para longe do fogo, para não voltar a encostar nele.
    const lado = j.x + JOGADOR_L / 2 < fogo.x ? -1 : 1;
    j.vx = 1.2 * lado;
    j.vy = -1.5;
    j.chao = false;
    j.beirada = 0;
    this._flutuar(j.x + JOGADOR_L / 2, j.y - 2, '−1 vida', '#ffb4a8');
    if (!this.movimentoReduzido) {
      const { x, y } = this._paraTela(j.x + JOGADOR_L / 2, j.y + JOGADOR_A / 2);
      this.parts.spawnRadial(x, y, '#ff7a45', 8, 1.5, 3.5, 2, 4);
    }
    this.lives.lose();
    if (this.lives.isDepleted()) {
      this.hud.anunciar('Encostou no fogo. As vidas acabaram.');
      this.draw();
      this._encerrar(false);
      return;
    }
    this.hud.anunciar(`Encostou no fogo e perdeu uma vida. ${plural(this.lives.lives, 'vida restante', 'vidas restantes')}.`);
  }

  _recolher() {
    const j = this.jogador;
    let mudou = false;
    for (const r of this.residuos) {
      if (r.recolhido) continue;
      const rx0 = r.x - RESIDUO_L / 2, rx1 = r.x + RESIDUO_L / 2, ry0 = r.y - RESIDUO_L;
      if (j.x + JOGADOR_L <= rx0 || j.x >= rx1 || j.y + JOGADOR_A <= ry0 || j.y >= r.y) continue;
      r.recolhido = true;
      mudou = true;
      this.score.add(PONTOS_RESIDUO);
      this._flutuar(r.x, r.y - RESIDUO_L - 2, `✓ +${PONTOS_RESIDUO}`, '#b8f5c8');
      if (!this.movimentoReduzido) {
        const { x, y } = this._paraTela(r.x, r.y - RESIDUO_L / 2);
        this.parts.spawnRadial(x, y, '#9ff0b5', 8, 1.2, 3, 2, 4);
      }
      const faltam = this._faltam();
      this.hud.anunciar(`Recolheu ${TIPOS[r.tipo].nome}. ${faltam ? (faltam === 1 ? 'Falta 1.' : `Faltam ${faltam}.`) : 'Trecho limpo!'}`);
    }
    if (!mudou) return;
    this._publicarMapa();
    this._atualizarMeta();
    if (this._faltam() === 0) this._trechoConcluido();
  }

  _flutuar(x, y, texto, cor) {
    this.flutuantes.push({ x, y, texto, cor, vida: 60 });
  }

  _paraTela(x, y) {
    const { s, ox, oy } = this.geo;
    return { x: ox + x * s, y: oy + y * s };
  }

  /* ── Fim de trecho ──────────────────────────────────────────────── */

  // Trecho limpo está concluído na hora: o relógio do trecho para aqui, e
  // nada do que vem depois o transforma em derrota.
  _trechoConcluido() {
    this.score.add(PONTOS_TRECHO);
    this.recolhidosAntes += this.residuos.length;
    this.agrotoxicoAntes += this.residuos.filter((r) => r.tipo === 'agrotoxico').length;
    if (this.indice >= TRECHOS.length - 1) {
      this.draw();
      this._encerrar(true);
      return;
    }
    const proximo = TRECHOS[this.indice + 1];
    this._abrirPainel('passagem', {
      titulo: `Trecho ${this.indice + 1} limpo!`,
      texto: `A seguir: trecho ${this.indice + 2} de ${TRECHOS.length}, ${proximo.nome}.`,
      dica: proximo.dica,
    });
  }

  // O tempo acabou: custa uma vida e o trecho recomeça do início.
  _tempoEsgotado() {
    this.vidasNoTempo++;
    this.lives.lose();
    if (this.lives.isDepleted()) {
      this.hud.anunciar('O tempo acabou e as vidas também.');
      this._encerrar(false);
      return;
    }
    this._abrirPainel('recomeco', {
      titulo: 'O tempo do trecho acabou.',
      texto: `Você perdeu uma vida, e o trecho ${this.indice + 1} recomeça do início.`,
      dica: TRECHOS[this.indice].dica,
      botao: 'Recomeçar o trecho',
    });
  }

  // Pausa de verdade entre trechos: nada anda, nada conta.
  _abrirPainel(tipo, { titulo, texto, dica, botao = 'Continuar' }) {
    this._soltarTudo();
    this._mudarEstado(tipo);
    this.painelQuadros = PAINEL_QUADROS;
    this.painel.titulo.textContent = titulo;
    this.painel.texto.textContent = texto;
    this.painel.dica.textContent = dica;
    this.painel.continuar.textContent = botao;
    this.painel.barra.style.transform = 'scaleX(1)';
    this.painel.caixa.hidden = false;
    this.painel.continuar.focus({ preventScroll: true });
    this.hud.anunciar(`${titulo} ${texto} ${dica}`);
  }

  _fecharPainel() {
    if (!this.gameActive || this.pausado) return;
    if (this.estado !== 'passagem' && this.estado !== 'recomeco') return;
    const seguir = this.estado === 'passagem';
    const tinhaFoco = this.painel.caixa.contains(document.activeElement);
    this.painel.caixa.hidden = true;
    if (tinhaFoco) document.activeElement.blur();
    this._iniciarTrecho(seguir ? this.indice + 1 : this.indice);
    this._mudarEstado('jogando');
    const t = TRECHOS[this.indice];
    this.hud.anunciar(`Trecho ${this.indice + 1} de ${TRECHOS.length}: ${t.nome}. ${t.dica}`);
  }

  /* ── Desenho ────────────────────────────────────────────────────── */

  draw() {
    if (!this.ctx || !this.geo || !this.jogador) return;
    const ctx = this.ctx;
    const { s, ox, oy } = this.geo;
    ctx.clearRect(0, 0, this.W, this.H);
    this._desenharFundo(ctx);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    if (!this.movimentoReduzido) this._desenharOndas(ctx);
    this.plataformas.forEach((p) => { if (p.tipo !== 'chao') this._desenharPlataforma(ctx, p); });
    this._desenharResiduos(ctx);
    this.fogos.forEach((f) => this._desenharFogo(ctx, f));
    this._desenharLontra(ctx);
    ctx.restore();

    if (!this.movimentoReduzido) this.parts.draw(ctx);
    this._desenharFlutuantes(ctx);
    this._desenharDica(ctx);
  }

  // Céu quente, a mata no horizonte, o campo alagado, o aguapé e o aterro
  // não mudam: são desenhados uma vez por tamanho de tela e guardados.
  _desenharFundo(ctx) {
    if (!this.fundo) {
      const { W, H } = this;
      const { s, ox, oy } = this.geo;
      const dpr = this._dpr || 1;
      const tela = document.createElement('canvas');
      tela.width = Math.max(1, Math.round(W * dpr));
      tela.height = Math.max(1, Math.round(H * dpr));
      const c = tela.getContext('2d');
      c.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      // Bordas da tela em unidades do mundo: o cenário continua além do trecho.
      const L = -ox / s, R = (W - ox) / s, T = -oy / s, B = (H - oy) / s;

      const ceu = c.createLinearGradient(0, Math.min(T, 0), 0, HORIZONTE);
      ceu.addColorStop(0, '#26345a');
      ceu.addColorStop(0.55, '#a8603f');
      ceu.addColorStop(0.85, '#e5925a');
      ceu.addColorStop(1, '#f6c88a');
      c.fillStyle = ceu;
      c.fillRect(L, T, R - L, HORIZONTE - T);

      // Sol baixo e fumaça de queimada ao longe
      const sol = c.createRadialGradient(118, HORIZONTE - 6, 0, 118, HORIZONTE - 6, 34);
      sol.addColorStop(0, 'rgba(255, 226, 160, 0.95)');
      sol.addColorStop(0.18, 'rgba(255, 196, 120, 0.5)');
      sol.addColorStop(1, 'rgba(255, 170, 100, 0)');
      c.fillStyle = sol;
      c.fillRect(L, T, R - L, HORIZONTE - T);
      c.fillStyle = 'rgba(80, 64, 66, 0.22)';
      for (const [x, y, rx, ry] of [[24, 46, 26, 7], [40, 38, 20, 6], [54, 30, 16, 5], [12, 54, 30, 6]]) {
        c.beginPath();
        c.ellipse(x, y, rx, ry, -0.2, 0, Math.PI * 2);
        c.fill();
      }

      // Cordilheira de mata no horizonte, com carandás. Sequência fixa por
      // posição, para não mudar de forma quando a tela muda de tamanho.
      const passo = 6;
      c.fillStyle = '#2f3d2b';
      for (let i = Math.floor(L / passo) - 1; i * passo < R + passo; i++) {
        const x = i * passo;
        const k = ((i % 7) + 7) % 7;
        const alt = 3 + ((k * 37) % 10) / 3;
        c.beginPath();
        c.ellipse(x, HORIZONTE, passo * 0.8, alt, 0, Math.PI, 0);
        c.fill();
        if (k === 3) {
          c.strokeStyle = '#2f3d2b';
          c.lineWidth = 0.5;
          c.beginPath();
          c.moveTo(x, HORIZONTE);
          c.lineTo(x + 0.6, HORIZONTE - 11);
          c.stroke();
          for (let a = 0; a < 7; a++) {
            const ang = Math.PI * (1.05 + a * 0.15);
            c.beginPath();
            c.moveTo(x + 0.6, HORIZONTE - 11);
            c.lineTo(x + 0.6 + Math.cos(ang) * 3, HORIZONTE - 11 + Math.sin(ang) * 2.2);
            c.stroke();
          }
        }
      }

      // Campo alagado
      const agua = c.createLinearGradient(0, HORIZONTE, 0, Math.max(B, MUNDO_A));
      agua.addColorStop(0, '#7f9a8e');
      agua.addColorStop(0.35, '#4d7570');
      agua.addColorStop(1, '#244543');
      c.fillStyle = agua;
      c.fillRect(L, HORIZONTE, R - L, Math.max(B, MUNDO_A) - HORIZONTE);
      c.fillStyle = 'rgba(255, 214, 150, 0.35)';
      for (let i = 0; i < 6; i++) {
        c.fillRect(108 + (i % 2) * 4 - i, HORIZONTE + 2 + i * 3, 16 - i * 1.5, 0.5);
      }

      // Aguapé: folhas redondas e flor lilás
      const aguape = (x, y, tam) => {
        c.fillStyle = '#3f7a3a';
        for (const [dx, dy] of [[-1.2, 0], [1.1, 0.2], [0, -0.6]]) {
          c.beginPath();
          c.ellipse(x + dx * tam, y + dy * tam, 1.3 * tam, 0.7 * tam, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#b896d8';
        c.beginPath();
        c.arc(x + 0.2 * tam, y - 1.1 * tam, 0.55 * tam, 0, Math.PI * 2);
        c.fill();
      };
      for (let base = Math.floor(L / 40) * 40; base < R; base += 40) {
        aguape(base + 9, 68, 0.9);
        aguape(base + 27, 76, 1.2);
        aguape(base + 15, 83, 1.4);
        if (B > MUNDO_A + 4) {
          aguape(base + 30, MUNDO_A + 4, 1.6);
          aguape(base + 8, MUNDO_A + 10, 1.8);
        }
      }

      // O aterro: chão firme, com capim, onde a lontra anda.
      const terra = c.createLinearGradient(0, CHAO, 0, MUNDO_A);
      terra.addColorStop(0, '#6e5a33');
      terra.addColorStop(1, '#3f3220');
      c.fillStyle = terra;
      c.beginPath();
      c.moveTo(-4, MUNDO_A);
      c.quadraticCurveTo(-1, CHAO + 1, 1, CHAO);
      c.lineTo(MUNDO_L - 1, CHAO);
      c.quadraticCurveTo(MUNDO_L + 1, CHAO + 1, MUNDO_L + 4, MUNDO_A);
      c.closePath();
      c.fill();
      c.fillStyle = '#5f8a35';
      c.fillRect(0.5, CHAO, MUNDO_L - 1, 1.3);
      c.strokeStyle = '#86b04f';
      c.lineWidth = 0.35;
      for (let x = 1.5, i = 0; x < MUNDO_L - 1; x += 2.6, i++) {
        const h = 1.4 + (i * 7 % 5) * 0.4;
        c.beginPath();
        c.moveTo(x, CHAO + 0.4);
        c.lineTo(x - 0.5, CHAO - h);
        c.moveTo(x, CHAO + 0.4);
        c.lineTo(x + 0.6, CHAO - h * 0.8);
        c.stroke();
      }
      this.fundo = tela;
    }
    ctx.drawImage(this.fundo, 0, 0, this.W, this.H);
  }

  _desenharOndas(ctx) {
    ctx.strokeStyle = 'rgba(220, 240, 230, 0.25)';
    ctx.lineWidth = 0.35;
    for (let i = 0; i < 5; i++) {
      const x = ((this.quadro * 0.05 + i * 37) % (MUNDO_L + 20)) - 10;
      const y = 66 + i * 4.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2.5, y - 0.6, x + 5, y);
      ctx.stroke();
    }
  }

  _desenharPlataforma(ctx, p) {
    const w = p.x1 - p.x0;
    if (p.tipo === 'tronco') {
      ctx.fillStyle = '#6b4226';
      ctx.beginPath();
      ctx.roundRect(p.x0, p.y, w, 3, 1.5);
      ctx.fill();
      ctx.fillStyle = '#8a5a34';
      ctx.fillRect(p.x0 + 1.2, p.y + 0.3, w - 2.4, 0.8);
      ctx.strokeStyle = '#4a2c18';
      ctx.lineWidth = 0.3;
      for (let x = p.x0 + 4; x < p.x1 - 3; x += 5.5) {
        ctx.beginPath();
        ctx.moveTo(x, p.y + 1.3);
        ctx.lineTo(x + 2.5, p.y + 1.6);
        ctx.stroke();
      }
      for (const x of [p.x0 + 1.2, p.x1 - 1.2]) {
        ctx.fillStyle = '#c99c66';
        ctx.beginPath();
        ctx.ellipse(x, p.y + 1.5, 1, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a5a34';
        ctx.beginPath();
        ctx.ellipse(x, p.y + 1.5, 0.5, 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#6c716c';
      ctx.beginPath();
      ctx.roundRect(p.x0, p.y, w, 3.4, 1.4);
      ctx.fill();
      ctx.fillStyle = '#8d928c';
      ctx.fillRect(p.x0 + 1, p.y + 0.2, w - 2, 0.9);
      ctx.fillStyle = '#5d7a3a';
      for (let x = p.x0 + 3; x < p.x1 - 4; x += 9) ctx.fillRect(x, p.y, 3, 0.6);
    }
  }

  _desenharResiduos(ctx) {
    const parado = this.movimentoReduzido;
    for (const r of this.residuos) {
      if (r.recolhido) continue;
      const sobe = parado ? 0 : Math.sin(this.quadro * 0.08 + r.fase) * 0.6;
      const base = r.y - 0.4 + sobe;
      ctx.fillStyle = 'rgba(255, 250, 220, 0.22)';
      ctx.beginPath();
      ctx.ellipse(r.x, base - 4.5, 5.6, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      const img = this._imagem(TIPOS[r.tipo].src);
      if (img) ctx.drawImage(img, r.x - 5, base - 10, 10, 10);
    }
  }

  _desenharFogo(ctx, f) {
    const { aceso, aviso } = this._estadoDoFogo(f);
    const parado = this.movimentoReduzido;
    const tremor = parado ? 0 : Math.sin(this.quadro * 0.3 + f.fase);
    // Brasa e lenha queimada, sempre visíveis
    ctx.fillStyle = '#2e1c10';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 0.5, 4, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!aceso) {
      ctx.fillStyle = '#c2401c';
      for (const dx of [-1.6, 0.2, 1.8]) {
        ctx.beginPath();
        ctx.arc(f.x + dx, f.y - 0.9, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (aviso) {
        chama(ctx, f.x, f.y - 0.6, 3, 4 + (parado ? 0 : tremor * 0.4), '#f08a2e');
        chama(ctx, f.x, f.y - 0.6, 1.6, 2.2, '#ffe08a');
      } else {
        ctx.fillStyle = 'rgba(120, 112, 108, 0.45)';
        ctx.beginPath();
        ctx.ellipse(f.x + 0.6, f.y - 4, 1.4, 2.4, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const alt = this._alturaDoFogo(f) + 1 + tremor * 0.8;
    const torcao = tremor * 0.6;
    chama(ctx, f.x, f.y - 0.4, FOGO_L + 1, alt, '#d9481c', torcao);
    chama(ctx, f.x, f.y - 0.4, FOGO_L - 1.6, alt * 0.72, '#f59a2b', torcao * 0.7);
    chama(ctx, f.x, f.y - 0.4, FOGO_L - 4, alt * 0.42, '#ffe28a', torcao * 0.4);
  }

  // A lontra, desenhada em pé, olhando para o lado em que anda.
  _desenharLontra(ctx) {
    const j = this.jogador;
    const parado = this.movimentoReduzido;
    ctx.save();
    if (this.invencivel > 0) {
      // Depois de encostar no fogo, fica translúcida enquanto está protegida.
      // Sem movimento reduzido, pulsa devagar (menos de 3 vezes por segundo).
      ctx.globalAlpha = parado ? 0.5 : 0.55 + 0.3 * Math.sin(this.quadro * 0.3);
    }
    ctx.translate(j.x + JOGADOR_L / 2, j.y);
    if (j.lado < 0) ctx.scale(-1, 1);
    ctx.translate(-JOGADOR_L / 2, 0);
    const andando = j.chao && Math.abs(j.vx) > 0.2 && !parado;
    const passo = andando ? Math.sin(this.quadro * 0.45) * 0.5 : 0;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    if (j.chao) {
      ctx.beginPath();
      ctx.ellipse(4, JOGADOR_A, 3.4, 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rabo
    ctx.strokeStyle = '#5e3719';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 8.4);
    ctx.quadraticCurveTo(-0.6, 9.2, -1.6, 7.4);
    ctx.stroke();
    // Pés
    ctx.fillStyle = '#4a2a14';
    ctx.beginPath();
    ctx.ellipse(2.9 + passo, 9.6, 1.2, 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(5.3 - passo, 9.6, 1.2, 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Corpo e peito
    ctx.fillStyle = '#7a4a26';
    ctx.beginPath();
    ctx.ellipse(4, 6.5, 2.9, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dcb88e';
    ctx.beginPath();
    ctx.ellipse(4.8, 6.9, 1.6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Braço
    ctx.fillStyle = '#6a3e1f';
    ctx.beginPath();
    ctx.ellipse(6.1, 6.1, 0.8, 1.3, -0.5, 0, Math.PI * 2);
    ctx.fill();
    // Cabeça
    ctx.fillStyle = '#7a4a26';
    ctx.beginPath();
    ctx.arc(3.2, 1.1, 0.7, 0, Math.PI * 2);
    ctx.arc(4.6, 2.9, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dcb88e';
    ctx.beginPath();
    ctx.ellipse(6, 3.6, 1.3, 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20140c';
    ctx.beginPath();
    ctx.arc(7.05, 3.2, 0.45, 0, Math.PI * 2);
    ctx.arc(5.3, 2.4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(5.42, 2.28, 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _tamanhoTexto() {
    return Math.round(Math.max(12, Math.min(20, this.geo.s * 4.2)));
  }

  _desenharFlutuantes(ctx) {
    if (!this.flutuantes.length) return;
    ctx.save();
    ctx.font = `800 ${this._tamanhoTexto()}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    for (const f of this.flutuantes) {
      const { x, y } = this._paraTela(f.x, f.y);
      ctx.globalAlpha = Math.min(1, f.vida / 20);
      ctx.fillStyle = f.cor;
      ctx.fillText(f.texto, x, y);
    }
    ctx.restore();
  }

  // A dica do trecho aparece no alto do céu nos primeiros segundos.
  _desenharDica(ctx) {
    if (this.dicaQuadros <= 0 || this.estado === 'fim') return;
    const { ox, oy, mw } = this.geo;
    const tamanho = Math.max(12, Math.min(18, this._tamanhoTexto() - 1));
    const texto = `Trecho ${this.indice + 1}: ${TRECHOS[this.indice].dica}`;
    ctx.save();
    ctx.font = `700 ${tamanho}px ${FONTE}`;
    const linhas = quebrarLinhas(ctx, texto, mw - 24);
    const altura = tamanho * 1.25;
    const caixa = altura * linhas.length + 10;
    ctx.globalAlpha = Math.min(1, this.dicaQuadros / 40);
    ctx.fillStyle = 'rgba(10, 18, 14, 0.62)';
    ctx.fillRect(ox, oy, mw, caixa);
    ctx.fillStyle = '#fff4d6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    linhas.forEach((linha, i) => ctx.fillText(linha, ox + mw / 2, oy + 5 + altura * i));
    ctx.restore();
  }

  /* ── Fim de partida ─────────────────────────────────────────────── */

  // A base pede um endGame(); aqui ele é o mesmo fechamento de sempre.
  endGame() { this._encerrar(false); }

  _encerrar(venceu) {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.stopLoop();
    this._soltarTudo();
    this._mudarEstado('fim');
    this.painel.caixa.hidden = true;

    const pontos = this.score.score;
    const recorde = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);

    const atual = venceu ? 0 : this.residuos.filter((r) => r.recolhido);
    const recolhidos = this.recolhidosAntes + (venceu ? 0 : atual.length);
    const agrotoxico = this.agrotoxicoAntes + (venceu ? 0 : atual.filter((r) => r.tipo === 'agrotoxico').length);

    this.finishGame(venceu, pontos, {
      titulo: venceu ? 'Pantanal mais limpo!' : 'As vidas acabaram.',
      numeros: [
        ['Pontos', pontos],
        ['Resíduos', `${recolhidos} de ${TOTAL_RESIDUOS}`],
        ['Trecho', `${this.indice + 1} de ${TRECHOS.length}`],
        ['Embalagens de agrotóxico', `${agrotoxico} de ${TOTAL_AGROTOXICO}`],
      ],
      consequencia: this._consequencia(venceu, recolhidos, agrotoxico),
      recorde,
    });
  }

  // O que esta partida significou, em uma ou duas frases.
  _consequencia(venceu, recolhidos, agrotoxico) {
    const perdas = [];
    if (this.vidasNoFogo) perdas.push(`${plural(this.vidasNoFogo, 'vida', 'vidas')} no fogo`);
    if (this.vidasNoTempo) perdas.push(`${plural(this.vidasNoTempo, 'vida', 'vidas')} no tempo`);
    const custo = perdas.length ? ` Você perdeu ${perdas.join(' e ')}.` : '';
    if (venceu) {
      const inicio = perdas.length ? 'Você limpou os 5 trechos' : 'Você limpou os 5 trechos sem encostar no fogo';
      return `${inicio}: ${recolhidos} resíduos recolhidos, ${agrotoxico} deles embalagens de agrotóxico, que agora podem voltar ao posto de recebimento.${custo}`;
    }
    const ficaram = TOTAL_RESIDUOS - recolhidos;
    return `Você recolheu ${plural(recolhidos, 'resíduo', 'resíduos')} e chegou ao trecho ${this.indice + 1}.${custo} ${plural(ficaram, 'resíduo ficou', 'resíduos ficaram')} no caminho do fogo.`;
  }
}
