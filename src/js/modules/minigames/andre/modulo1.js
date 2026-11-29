// Missão 1: Plásticos no rio Amazonas.
//
// Um resíduo desce o rio em direção ao igarapé. O jogador escolhe o coletor
// certo antes que ele chegue lá. Acerto vale pontos (mais com combo); erro e
// resíduo que escapa custam uma vida.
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
} from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-andre-1.css';

/* ═══════════════════════════════════════════════════════════════════════
   Regras da partida
   ═══════════════════════════════════════════════════════════════════════ */
const TOTAL_SECONDS  = 45;
const WIN_SCORE      = 60;
const VIDAS          = 5;
const PONTOS_ACERTO  = 10;
const THROW_FRAMES   = 40;   // voo até o coletor (~0,67 s)
const PAUSA_ACERTO   = 40;   // respiro depois de um acerto
const PAUSA_ERRO     = 80;   // no erro a dica fica mais tempo na tela
// O resíduo leva de 7 s (começo) a 4 s (fim da partida) para chegar ao igarapé.
const DERIVA_LENTA   = 420;
const DERIVA_RAPIDA  = 240;

/* ── Resíduos ───────────────────────────────────────────────────────────
   coletor aponta para um id de COLETORES.
   ─────────────────────────────────────────────────────────────────────── */
const RESIDUOS = [
  { id: 'plastic-pet',  src: 'waste-plastic-pet',     label: 'Garrafa PET',      coletor: 'plastic' },
  { id: 'microplastic', src: 'waste-microplastic',    label: 'Microplástico',    coletor: 'plastic' },
  { id: 'plastic-bag',  src: 'waste-plastic-bag',     label: 'Sacola Plástica',  coletor: 'plastic' },
  { id: 'styrofoam',    src: 'waste-styrofoam',       label: 'Isopor',           coletor: 'plastic' },
  { id: 'newspaper',    src: 'waste-paper-newspaper', label: 'Jornal',           coletor: 'paper' },
  { id: 'cardboard',    src: 'waste-cardboard',       label: 'Papelão',          coletor: 'paper' },
  { id: 'glass-jar',    src: 'waste-glass-jar',       label: 'Pote de Vidro',    coletor: 'glass' },
  { id: 'metal-can',    src: 'waste-metal-can',       label: 'Lata de Alumínio', coletor: 'metal' },
  { id: 'oil-can',      src: 'waste-oil-can',         label: 'Lata de Óleo',     coletor: 'metal' },
  { id: 'fishing-net',  src: 'waste-fishing-net',     label: 'Rede de Pesca',    coletor: 'trash' },
  { id: 'sponge',       src: 'waste-sponge',          label: 'Esponja',          coletor: 'trash' },
  { id: 'banana-peel',  src: 'waste-banana-peel',     label: 'Casca de Banana',  coletor: 'organic' },
  { id: 'apple-core',   src: 'waste-apple-core',      label: 'Caroço de Maçã',   coletor: 'organic' },
  { id: 'eggshell',     src: 'waste-eggshell',        label: 'Casca de Ovo',     coletor: 'organic' },
];

/* ── Coletores, nas cores da Resolução CONAMA 275/2001 ──────────────────
   A cor de verdade está no sprite; `cor` é o nome dela, para quem não vê a
   tela, e `brilho` é o realce de quando o coletor está em foco.
   ─────────────────────────────────────────────────────────────────────── */
const COLETORES = [
  { id: 'paper',   src: 'bin-paper',   label: 'Papel',    nome: 'papel',    cor: 'azul',     brilho: '#64b5f6' },
  { id: 'plastic', src: 'bin-plastic', label: 'Plástico', nome: 'plástico', cor: 'vermelho', brilho: '#ef9a9a' },
  { id: 'metal',   src: 'bin-metal',   label: 'Metal',    nome: 'metal',    cor: 'amarelo',  brilho: '#fff176' },
  { id: 'glass',   src: 'bin-glass',   label: 'Vidro',    nome: 'vidro',    cor: 'verde',    brilho: '#a5d6a7' },
  { id: 'trash',   src: 'bin-trash',   label: 'Rejeito',  nome: 'rejeito',  cor: 'cinza',    brilho: '#cfd8dc' },
  { id: 'organic', src: 'bin-organic', label: 'Orgânico', nome: 'orgânico', cor: 'marrom',   brilho: '#d7ccc8' },
];

/* O jogo só começa com todos os sprites já decodificados. */
export const MANIFESTO = {
  essenciais: imagens([...RESIDUOS, ...COLETORES].map((d) => d.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const FONTE = '"Outfit", system-ui, sans-serif';

function bezier2(t, p0, p1, p2) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

export class Modulo1 extends CanvasMinigame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);

    /** 'derivando': resíduo no rio, à espera da escolha. 'voando': a caminho
     *  do coletor. 'resultado': pausa curta com o acerto ou a dica. */
    this.estado       = 'derivando';
    /** @type {{ def: Object, deriva: number, balanco: number, x: number, y: number }|null} */
    this.residuo      = null;
    this.vez          = 0;
    this.voo          = null;
    this.progressoVoo = 0;
    this.pausa        = 0;
    this.acertou      = false;
    /** Coletor certo do último erro, para a dica na tela. */
    this.dica         = null;
    this.emFoco       = -1;
    this.faseDoRio    = 0;
    this.tempoAcabou  = false;

    this.acertos  = 0;
    this.escapes  = 0;
    /** Erros da partida, para o resumo: resíduo e coletor certo. */
    this.erros    = [];

    this.geo      = null;
    this.fundo    = null;
    this._store   = new PersistenceStore('m1');
  }

  _imagem(src) {
    return this.recursos?.imagem(sprite(src)) ?? null;
  }

  /* ── Encaixe na tela ────────────────────────────────────────────── */

  // Deitado, os seis coletores ficam numa fileira. De pé, em duas de três,
  // para cada um continuar grande o bastante para o dedo.
  _calcularGeometria() {
    const { W, H } = this;
    const deitado  = W >= H * 1.1;
    const colunas  = deitado ? COLETORES.length : 3;
    const linhas   = COLETORES.length / colunas;
    const margem   = Math.max(8, W * 0.02);
    const passo    = (W - margem * 2) / colunas;
    const rotulo   = Math.round(Math.max(12, Math.min(17, passo * 0.15)));
    const lado     = Math.min(passo * 0.74, H * (deitado ? 0.24 : 0.14));
    const altura   = lado + rotulo + 12;
    const topo     = Math.max(6, H * 0.02);
    const rioTopo  = topo + altura * linhas + 4;

    const coletores = COLETORES.map((def, i) => ({
      def,
      x: margem + passo * ((i % colunas) + 0.5),
      y: topo + altura * Math.floor(i / colunas) + lado / 2,
      lado,
      // Área de toque: a célula inteira, sem sobreposição com as vizinhas.
      celula: {
        x: margem + passo * (i % colunas),
        y: topo + altura * Math.floor(i / colunas),
        w: passo,
        h: altura,
      },
    }));

    this.geo = {
      coletores,
      rotulo,
      rioTopo,
      linhaDoRio: rioTopo + (H - rioTopo) * 0.5,
      tamanho: Math.max(48, Math.min(W * 0.13, (H - rioTopo) * 0.36, 112)),
      inicioX: W * 0.14,
      fimX: W * 0.88,
      texto: Math.round(Math.max(13, Math.min(20, W * 0.026))),
    };
  }

  aoRedimensionar() {
    this._calcularGeometria();
    this.fundo = null;
    this._posicionarBotoes();
    if (this.residuo && this.estado === 'derivando') this._posicionarResiduo();
  }

  /* ── Montagem ───────────────────────────────────────────────────── */
  // Deixa a tela, os controles e o primeiro resíduo prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m1-jogo">
        <div class="mg-jogo__area m1-area">
          <canvas class="m1-canvas" aria-hidden="true"></canvas>
          <div class="m1-coletores" role="group" aria-label="Coletores"></div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m1-jogo');

    const area = this.container.querySelector('.m1-area');
    this.hud = criarHud(this.raiz, {
      objetivo: `Faça ${WIN_SCORE} pontos antes de o tempo acabar`,
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${TOTAL_SECONDS} s` },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
        { id: 'combo', rotulo: 'Combo', valor: '×1' },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, area);

    // Cada coletor é um botão de verdade por cima do desenho: recebe toque,
    // clique, Tab e leitor de tela sem depender de acertar um ponto do canvas.
    this.botoes = COLETORES.map((def, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'm1-coletor';
      botao.dataset.coletor = def.id;
      botao.setAttribute('aria-label', `Coletor de ${def.nome}, ${def.cor}. Tecla ${i + 1}`);
      botao.addEventListener('click', () => this._arremessar(i));
      botao.addEventListener('pointerenter', () => { this.emFoco = i; });
      botao.addEventListener('pointerleave', () => { if (this.emFoco === i) this.emFoco = -1; });
      botao.addEventListener('focus', () => { this.emFoco = i; });
      botao.addEventListener('blur', () => { if (this.emFoco === i) this.emFoco = -1; });
      return botao;
    });
    this.container.querySelector('.m1-coletores').append(...this.botoes);

    this.lives = new LivesSystem(VIDAS);
    // Sem queda por demora (0): quem pressiona é o rio levando o resíduo.
    this.combo = new ComboSystem(
      [{ min: 6, multiplier: 3 }, { min: 3, multiplier: 2 }, { min: 0, multiplier: 1 }],
      0,
    );
    this.score = new ScoreSystem(this._store, 'best_score', this.combo);
    this.parts = new ParticleSystem();
    this.timer = this._own(new GameTimer(TOTAL_SECONDS));
    this._ligarEventos();

    this._encaixarCanvas(this.container.querySelector('.m1-canvas'));

    // Teclas 1 a 6 escolhem o coletor de qualquer lugar da tela.
    this._listen(window, 'keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const indice = Number(e.key) - 1;
      if (!Number.isInteger(indice) || indice < 0 || indice >= COLETORES.length) return;
      e.preventDefault();
      this._arremessar(indice);
    });

    this._proximoResiduo();
    this._montado = true;
    this.draw();
  }

  /* ── Start ──────────────────────────────────────────────────────── */
  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this.timer.start();
    this.hud.anunciar(`Resíduo: ${this.residuo.def.label}`);
    this.gameLoop();
  }

  _ligarEventos() {
    this.score.on('changed', (pontos) => {
      this.hud.definir('pontos', pontos);
      this.hud.progresso(pontos / WIN_SCORE);
    });
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));
    this.timer.on('tick', (resto) => {
      this.hud.definir('tempo', `${resto} s`);
      this.hud.alerta('tempo', resto <= 10);
    });
    this.timer.on('expired', () => {
      this.tempoAcabou = true;
      // Arremesso no ar ainda vale: a partida fecha quando ele for avaliado.
      if (this.estado === 'derivando') this._encerrar();
    });
  }

  _posicionarBotoes() {
    if (!this.botoes || !this.geo) return;
    this.geo.coletores.forEach(({ celula }, i) => {
      const estilo = this.botoes[i].style;
      estilo.left   = `${(celula.x / this.W) * 100}%`;
      estilo.top    = `${(celula.y / this.H) * 100}%`;
      estilo.width  = `${(celula.w / this.W) * 100}%`;
      estilo.height = `${(celula.h / this.H) * 100}%`;
    });
    // O grupo de botões acompanha o canvas, que pode não ocupar a área toda.
    const grupo = this.botoes[0].parentElement;
    grupo.style.width = `${this.W}px`;
    grupo.style.height = `${this.H}px`;
  }

  /* ── Resíduo da vez ─────────────────────────────────────────────── */
  _proximoResiduo() {
    const def = RESIDUOS[Math.floor(Math.random() * RESIDUOS.length)];
    this.residuo = { def, deriva: 0, balanco: 0, x: 0, y: 0 };
    this._posicionarResiduo();
    this.estado = 'derivando';
    this.voo    = null;
    this.dica   = null;
    this.vez++;

    // Estado legível de fora do canvas: leitor de tela e testes sabem qual é
    // o resíduo da vez sem enxergar o desenho.
    this.raiz.dataset.estado  = 'derivando';
    this.raiz.dataset.vez     = String(this.vez);
    this.raiz.dataset.residuo = def.id;
    if (this.gameActive) this.hud.anunciar(`Resíduo: ${def.label}`);
  }

  _posicionarResiduo() {
    const { inicioX, fimX, linhaDoRio } = this.geo;
    this.residuo.x = inicioX + (fimX - inicioX) * this.residuo.deriva;
    this.residuo.y = linhaDoRio;
  }

  _arremessar(indice) {
    if (!this.gameActive || this.pausado || this.estado !== 'derivando') return;
    const alvo = this.geo.coletores[indice];
    const { x, y } = this.residuo;
    this.voo = {
      alvo,
      inicio: { x, y },
      controle: { x: (x + alvo.x) / 2, y: Math.min(y, alvo.y) - this.H * 0.18 },
      fim: { x: alvo.x, y: alvo.y },
    };
    this.estado = 'voando';
    this.progressoVoo = 0;
    this.raiz.dataset.estado = 'voando';
  }

  /* ── Update ─────────────────────────────────────────────────────── */
  update() {
    this.faseDoRio += 0.016;
    this.parts.update();

    if (this.estado === 'derivando') {
      const dificuldade = this.timer.getDifficulty();
      const quadros = DERIVA_LENTA + (DERIVA_RAPIDA - DERIVA_LENTA) * dificuldade;
      this.residuo.deriva += 1 / quadros;
      this.residuo.balanco += 0.055;
      this._posicionarResiduo();
      if (this.residuo.deriva >= 1) this._escapou();
    } else if (this.estado === 'voando') {
      this.progressoVoo += 1 / THROW_FRAMES;
      if (this.progressoVoo >= 1) {
        this._avaliar();
      } else {
        const ponto = bezier2(this.progressoVoo, this.voo.inicio, this.voo.controle, this.voo.fim);
        this.residuo.x = ponto.x;
        this.residuo.y = ponto.y;
      }
    } else if (this.estado === 'resultado') {
      this.pausa--;
      if (this.pausa <= 0) {
        if (this.tempoAcabou || this.lives.isDepleted()) this._encerrar();
        else this._proximoResiduo();
      }
    }
  }

  _avaliar() {
    const { def } = this.residuo;
    const coletor = this.voo.alvo.def;
    const { x, y } = this.voo.fim;

    if (def.coletor === coletor.id) {
      this.combo.increment();
      const pontos = this.score.add(PONTOS_ACERTO, true);
      this.acertos++;
      this.acertou = true;
      if (!this.movimentoReduzido) this.parts.spawnRadial(x, y, '#7df0c8', 10, 2, 5, 3, 7);
      this.parts.spawnFloat(x, y, `+${pontos}`, '#7df0c8', 20);
      this.hud.definir('combo', `×${this.combo.getMultiplier()}`);
      this.hud.anunciar(`Certo: ${def.label} vai no coletor de ${coletor.nome}. Mais ${pontos} pontos.`);
      this._entrarEmResultado(PAUSA_ACERTO);
    } else {
      const certo = COLETORES.find((c) => c.id === def.coletor);
      this.erros.push({ residuo: def.label, coletor: certo.nome });
      this.dica = this.geo.coletores.find((c) => c.def.id === def.coletor);
      if (!this.movimentoReduzido) this.parts.spawnRadial(x, y, '#ff5252', 8, 2, 4, 3, 6);
      this.hud.anunciar(`Errado. ${def.label} vai no coletor de ${certo.nome}, o ${certo.cor}.`);
      this._perderVida();
    }
  }

  _escapou() {
    this.escapes++;
    this.dica = null;
    this.voo  = null;
    this.parts.spawnFloat(this.geo.fimX, this.geo.linhaDoRio - this.geo.tamanho * 0.6,
      'Escapou para o igarapé!', '#ffb74d', this.geo.texto);
    this.hud.anunciar(`${this.residuo.def.label} escapou para o igarapé.`);
    this._perderVida();
  }

  _perderVida() {
    this.combo.breakCombo();
    this.hud.definir('combo', '×1');
    this.acertou = false;
    this.lives.lose();
    // Sem vidas, o relógio para na hora: a derrota não pode virar vitória
    // porque o tempo acabou durante a pausa do resultado.
    if (this.lives.isDepleted()) this.timer.stop();
    this._entrarEmResultado(PAUSA_ERRO);
  }

  _entrarEmResultado(quadros) {
    this.estado  = 'resultado';
    this.pausa   = quadros;
    this.residuo = null;
    this.raiz.dataset.estado = 'resultado';
  }

  /* ── Desenho ────────────────────────────────────────────────────── */

  // Céu, mata e rio não mudam: são desenhados uma vez e guardados.
  _desenharFundo(ctx) {
    const { W, H } = this;
    const { rioTopo, linhaDoRio, fimX, texto } = this.geo;

    if (!this.fundo) {
      const tela = document.createElement('canvas');
      tela.width  = Math.round(W * this._dpr);
      tela.height = Math.round(H * this._dpr);
      const c = tela.getContext('2d');
      c.scale(this._dpr, this._dpr);

      const ceu = c.createLinearGradient(0, 0, 0, rioTopo);
      ceu.addColorStop(0, '#0d2b45');
      ceu.addColorStop(1, '#14532d');
      c.fillStyle = ceu;
      c.fillRect(0, 0, W, rioTopo);

      // Copas da mata na margem
      c.fillStyle = '#1b5e20';
      const copa = Math.max(14, W * 0.03);
      for (let x = -copa; x < W + copa; x += copa * 1.5) {
        c.beginPath();
        c.arc(x, rioTopo, copa, Math.PI, 0);
        c.fill();
      }

      const rio = c.createLinearGradient(0, rioTopo, 0, H);
      rio.addColorStop(0, '#0d47a1');
      rio.addColorStop(1, '#01579b');
      c.fillStyle = rio;
      c.fillRect(0, rioTopo, W, H - rioTopo);

      // Boca do igarapé, à direita: é para lá que a correnteza leva o resíduo.
      const boca = c.createLinearGradient(fimX, 0, W, 0);
      boca.addColorStop(0, 'rgba(0, 20, 40, 0)');
      boca.addColorStop(1, 'rgba(0, 20, 40, 0.65)');
      c.fillStyle = boca;
      c.fillRect(fimX, rioTopo, W - fimX, H - rioTopo);
      c.fillStyle = 'rgba(255, 255, 255, 0.75)';
      c.font = `600 ${Math.max(12, texto - 3)}px ${FONTE}`;
      c.textAlign = 'right';
      c.textBaseline = 'bottom';
      c.fillText('igarapé →', W - 8, linhaDoRio - this.geo.tamanho * 0.75);

      this.fundo = tela;
    }
    ctx.drawImage(this.fundo, 0, 0, W, H);

    // Ondas que correm para o igarapé
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    const fase = this.movimentoReduzido ? 0 : this.faseDoRio;
    for (let linha = 0; linha < 5; linha++) {
      const y = rioTopo + (H - rioTopo) * (0.12 + linha * 0.19);
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const sy = y + Math.sin(x * 0.022 - fase * 2 + linha * 1.1) * 3.5;
        if (x === 0) ctx.moveTo(x, sy); else ctx.lineTo(x, sy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _desenharColetores(ctx) {
    const { coletores, rotulo } = this.geo;
    coletores.forEach((c, i) => {
      const emFoco = this.emFoco === i && this.estado === 'derivando';
      const lado = c.lado * (emFoco ? 1.08 : 1);
      ctx.save();
      if (emFoco) { ctx.shadowColor = c.def.brilho; ctx.shadowBlur = 22; }
      const img = this._imagem(c.def.src);
      if (img) ctx.drawImage(img, c.x - lado / 2, c.y - lado / 2, lado, lado);
      ctx.shadowBlur = 0;
      ctx.fillStyle = emFoco ? '#ffffff' : '#d7ecff';
      ctx.font = `700 ${rotulo}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.def.label, c.x, c.y + c.lado / 2 + 4);
      ctx.restore();
    });
  }

  _desenharResiduo(ctx) {
    if (!this.residuo) return;
    const { tamanho, texto } = this.geo;
    const r = this.residuo;
    const derivando = this.estado === 'derivando';
    const balanco = derivando && !this.movimentoReduzido ? Math.sin(r.balanco) * 4 : 0;
    const img = this._imagem(r.def.src);

    ctx.save();
    ctx.translate(r.x, r.y + balanco);
    if (this.estado === 'voando') {
      const escala = 1 - this.progressoVoo * 0.45;
      ctx.scale(escala, escala);
      if (!this.movimentoReduzido) ctx.rotate(this.progressoVoo * Math.PI * 2);
    }
    if (img) ctx.drawImage(img, -tamanho / 2, -tamanho / 2, tamanho, tamanho);
    ctx.restore();

    if (!derivando) return;

    // Nome do resíduo e, logo abaixo, quanto falta para ele chegar ao igarapé.
    const base = r.y + tamanho / 2 + 6 + balanco;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${texto}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(r.def.label, r.x, base);
    ctx.shadowBlur = 0;

    const largura = tamanho * 1.1;
    const resto = 1 - r.deriva;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(r.x - largura / 2, base + texto + 6, largura, 5);
    ctx.fillStyle = resto < 0.3 ? '#ff8a65' : '#ffe082';
    ctx.fillRect(r.x - largura / 2, base + texto + 6, largura * resto, 5);
    ctx.restore();
  }

  _desenharResultado(ctx) {
    if (this.estado !== 'resultado') return;
    const { texto } = this.geo;

    if (this.voo) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.pausa / 20);
      ctx.font = `800 ${Math.round(this.voo.alvo.lado * 0.6)}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.acertou ? '#7df0c8' : '#ff5252';
      ctx.fillText(this.acertou ? '✓' : '✗', this.voo.fim.x, this.voo.fim.y);
      ctx.restore();
    }

    // No erro, o coletor certo ganha um contorno e o nome dele vai por escrito.
    if (this.dica) {
      const d = this.dica;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.pausa / 20);
      ctx.strokeStyle = '#7df0c8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(d.celula.x + 3, d.celula.y + 1, d.celula.w - 6, d.celula.h - 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 5;
      ctx.font = `700 ${texto}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`O certo era o coletor de ${d.def.nome}`, this.W / 2, this.geo.linhaDoRio);
      ctx.restore();
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    this._desenharFundo(ctx);
    this._desenharColetores(ctx);
    this._desenharResiduo(ctx);
    this._desenharResultado(ctx);
    this.parts.draw(ctx);
  }

  /* ── Fim de partida ─────────────────────────────────────────────── */

  // A base pede um endGame(); aqui ele é o mesmo fechamento de sempre.
  endGame() { this._encerrar(); }

  _encerrar() {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.timer.stop();
    this.stopLoop();
    this.raiz.dataset.estado = 'fim';

    const pontos   = this.score.score;
    const semVidas = this.lives.isDepleted();
    const venceu   = !semVidas && pontos >= WIN_SCORE;
    const recorde  = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);

    const tentativas = this.acertos + this.erros.length + this.escapes;
    const maiorMultiplicador = this.combo.maxCombo >= 6 ? 3 : this.combo.maxCombo >= 3 ? 2 : 1;
    this.finishGame(venceu, pontos, {
      titulo: venceu ? 'Rio mais limpo!' : semVidas ? 'As vidas acabaram.' : `Faltaram ${WIN_SCORE - pontos} pontos.`,
      numeros: [
        ['Pontos', pontos],
        ['Acertos', `${this.acertos} de ${tentativas}`],
        ['Maior combo', `×${maiorMultiplicador}`],
      ],
      consequencia: this._consequencia(),
      recorde,
    });
  }

  // O que as escolhas desta partida significaram, em uma ou duas frases.
  _consequencia() {
    const frases = [];
    if (this.acertos > 0) {
      frases.push(this.acertos === 1
        ? '1 resíduo foi para o coletor certo e não chegou ao igarapé.'
        : `${this.acertos} resíduos foram para o coletor certo e não chegaram ao igarapé.`);
    }
    if (this.escapes > 0) {
      frases.push(this.escapes === 1 ? '1 escapou rio abaixo.' : `${this.escapes} escaparam rio abaixo.`);
    }
    // Até três erros diferentes, para lembrar onde cada um vai.
    const lembretes = [...new Map(this.erros.map((e) => [e.residuo, e])).values()].slice(0, 3)
      .map((e) => `${e.residuo.toLowerCase()} vai no coletor de ${e.coletor}`);
    if (lembretes.length) frases.push(`Para lembrar: ${lembretes.join('; ')}.`);
    return frases.join(' ');
  }
}
