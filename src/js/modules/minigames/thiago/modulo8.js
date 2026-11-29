// Missão 8: Cordilheira dos Andes.
//
// Turistas sobem a trilha e deixam resíduos pelo caminho. O jogador leva cada
// um ao coletor certo (plástico, metal ou orgânico) antes que a montanha suje
// demais. Resíduo parado no chão tira saúde aos poucos; coletor errado tira
// de uma vez e devolve o resíduo ao chão. Vence quem chega aos 60 segundos
// com a montanha viva.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import { MinigameBase } from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-thiago-8.css';

/* ── Regras da partida ─────────────────────────────────────────────────── */
const DURACAO_MS       = 60_000;
const SAUDE_INICIAL    = 100;
const DANO_ERRO        = 10;
// Resíduo recém-caído tem um respiro antes de começar a sujar.
const CARENCIA_MS      = 1500;
// Saúde perdida por segundo, por resíduo no chão. Cresce com a partida até o teto.
const DANO_INICIAL     = 1.2;
const DANO_TETO        = 2.4;
// A dificuldade chega ao máximo aos 50 s e fica ali.
const RAMPA_MS         = 50_000;
const INTERVALO_LENTO  = 3000;
const INTERVALO_RAPIDO = 1500;
const SUBIDA_LENTA     = 7000;
const SUBIDA_RAPIDA    = 4500;
const MAX_NO_CHAO      = 8;
const PONTOS_BASE      = 50;
const PASSO_MS         = 50;

const COLETORES = [
  { id: 'plastic', src: 'bin-plastic', label: 'Plástico', nome: 'plástico', cor: 'vermelho' },
  { id: 'metal',   src: 'bin-metal',   label: 'Metal',    nome: 'metal',    cor: 'amarelo' },
  { id: 'organic', src: 'bin-organic', label: 'Orgânico', nome: 'orgânico', cor: 'marrom' },
];

// peso: chance relativa de o turista deixar aquele resíduo.
const RESIDUOS = [
  { src: 'waste-plastic-bag', nome: 'Sacola plástica',  coletor: 'plastic', peso: 2 },
  { src: 'waste-plastic-pet', nome: 'Garrafa PET',      coletor: 'plastic', peso: 2 },
  { src: 'waste-metal-can',   nome: 'Lata de alumínio', coletor: 'metal',   peso: 3 },
  { src: 'waste-apple-core',  nome: 'Caroço de maçã',   coletor: 'organic', peso: 1.5 },
  { src: 'waste-banana-peel', nome: 'Casca de banana',  coletor: 'organic', peso: 1.5 },
];
const PESO_TOTAL = RESIDUOS.reduce((soma, r) => soma + r.peso, 0);

// A trilha em ziguezague, em frações da cena (x para a direita, y para baixo).
// O SVG da montanha usa as mesmas coordenadas, multiplicadas por 100.
const TRILHA = [
  [-0.05, 0.88], [0.30, 0.82], [0.13, 0.68], [0.43, 0.58], [0.27, 0.46],
  [0.58, 0.34], [0.75, 0.47], [0.61, 0.59], [0.88, 0.69], [0.72, 0.82], [1.05, 0.88],
];

const ROUPAS = ['vermelho', 'azul', 'verde', 'laranja'];

export const MANIFESTO = {
  essenciais: imagens([...RESIDUOS, ...COLETORES].map((d) => d.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

/* ── Geometria da trilha ───────────────────────────────────────────────── */
const TRECHOS = [];
let COMPRIMENTO = 0;
for (let i = 1; i < TRILHA.length; i++) {
  const [x0, y0] = TRILHA[i - 1];
  const [x1, y1] = TRILHA[i];
  const tamanho = Math.hypot(x1 - x0, y1 - y0);
  TRECHOS.push({ x0, y0, x1, y1, inicio: COMPRIMENTO, tamanho });
  COMPRIMENTO += tamanho;
}

// Ponto da trilha na fração p (0 a 1) do caminho, com o sentido do passo.
function pontoDaTrilha(p) {
  const alvo = Math.min(Math.max(p, 0), 1) * COMPRIMENTO;
  const t = TRECHOS.find((tr) => alvo <= tr.inicio + tr.tamanho) ?? TRECHOS[TRECHOS.length - 1];
  const f = t.tamanho ? (alvo - t.inicio) / t.tamanho : 0;
  return { x: t.x0 + (t.x1 - t.x0) * f, y: t.y0 + (t.y1 - t.y0) * f, dx: Math.sign(t.x1 - t.x0) };
}

const sortear = (a, b) => a + Math.random() * (b - a);

function residuoAoAcaso() {
  let r = Math.random() * PESO_TOTAL;
  for (const def of RESIDUOS) {
    r -= def.peso;
    if (r <= 0) return def;
  }
  return RESIDUOS[0];
}

// Cor da neve: branca com a montanha limpa, parda quando ela está quase perdida.
function corDaNeve(saude) {
  const limpa = [248, 251, 255];
  const suja = [150, 136, 118];
  const f = 1 - saude / SAUDE_INICIAL;
  const c = limpa.map((v, i) => Math.round(v + (suja[i] - v) * f));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export class Modulo8 extends MinigameBase {
  constructor(container, onGameEnd, options = {}) {
    super(container, onGameEnd, options);
    this.estado = 'pronto';
    this.saude = SAUDE_INICIAL;
    this.pontos = 0;
    this.combo = 0;
    this.maiorCombo = 0;
    this.acertos = 0;
    this.erros = [];
    this.residuos = [];
    this.turistas = [];
    this.escolhido = null;
    this.arrasto = null;
    this.proximoId = 1;
    this.inicio = 0;
    this.ultimo = 0;
    this.proximoTurista = 0;
    this.quadro = null;
    this.segundoMostrado = null;
    this.aoQuadro = () => this._quadro();
  }

  /* ── Montagem ────────────────────────────────────────────────────────── */
  // Deixa a montanha, os coletores e o placar prontos, sem contar tempo.
  montar() {
    this.relogio.pausar();
    this.reduzido = this.movimentoReduzido;
    const trilha = TRILHA.map(([x, y]) => `${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`).join(' ');
    this.container.innerHTML = `
      <div class="mg-jogo m8-jogo" data-estado="pronto">
        <div class="mg-jogo__area m8-area">
          <div class="m8-cena">
            <svg class="m8-montanha" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="m8-rocha" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#7b8aa3"/>
                  <stop offset="0.55" stop-color="#5c6b84"/>
                  <stop offset="1" stop-color="#46536a"/>
                </linearGradient>
                <linearGradient id="m8-sombra" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stop-color="#000" stop-opacity="0"/>
                  <stop offset="1" stop-color="#000" stop-opacity="0.22"/>
                </linearGradient>
              </defs>
              <polygon class="m8-serra" points="0,66 9,50 18,58 30,36 42,50 56,28 70,42 83,26 93,38 100,32 100,100 0,100"/>
              <polygon class="m8-serra-neve m8-neve" points="27,40 30,36 33,40 31,39 29,41"/>
              <polygon class="m8-serra-neve m8-neve" points="80,30 83,26 87,31 85,30 82,32"/>
              <polygon fill="url(#m8-rocha)" points="0,100 0,62 14,50 30,36 40,22 48,10 55,24 60,30 68,18 76,26 86,42 100,55 100,100"/>
              <polygon fill="url(#m8-sombra)" points="48,10 55,24 60,30 68,18 76,26 86,42 100,55 100,100 52,100"/>
              <polygon class="m8-neve" points="39,24 48,10 56,25 53,23 50,28 47,23 43,27"/>
              <polygon class="m8-neve" points="63,25 68,18 77,27 73,25 70,29 67,25"/>
              <path class="m8-neve" d="M0,90 C12,86 22,88 34,87 C48,86 58,84 72,87 C84,89 92,86 100,85 L100,100 L0,100 Z"/>
              <g class="m8-manchas">
                <ellipse cx="44" cy="20" rx="2.4" ry="1.2"/>
                <ellipse cx="70" cy="23" rx="2" ry="1"/>
                <ellipse cx="18" cy="93" rx="5" ry="1.6"/>
                <ellipse cx="57" cy="91" rx="6" ry="1.8"/>
                <ellipse cx="88" cy="94" rx="4" ry="1.4"/>
              </g>
              <polyline class="m8-trilha-base" points="${trilha}"/>
              <polyline class="m8-trilha" points="${trilha}"/>
            </svg>
            <div class="m8-flocos" aria-hidden="true"></div>
            <div class="m8-turistas" aria-hidden="true"></div>
            <div class="m8-chao" role="group" aria-label="Resíduos na trilha"></div>
            <p class="m8-aviso" aria-hidden="true"></p>
          </div>
          <div class="m8-coletores" role="group" aria-label="Coletores"></div>
        </div>
      </div>`;

    this.raiz = this.container.querySelector('.m8-jogo');
    this.cena = this.raiz.querySelector('.m8-cena');
    this.chao = this.raiz.querySelector('.m8-chao');
    this.camadaTuristas = this.raiz.querySelector('.m8-turistas');
    this.aviso = this.raiz.querySelector('.m8-aviso');

    this.hud = criarHud(this.raiz, {
      objetivo: 'Mantenha a montanha limpa até o tempo acabar',
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${DURACAO_MS / 1000} s` },
        { id: 'montanha', rotulo: 'Montanha', valor: '100%' },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
        { id: 'combo', rotulo: 'Combo', valor: '×1' },
      ],
    });
    this.raiz.insertBefore(this.hud.el, this.raiz.querySelector('.m8-area'));

    // Cada coletor é um botão de verdade: toque, clique, Tab e leitor de tela.
    this.botoes = COLETORES.map((def, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = `m8-coletor m8-coletor--${def.id}`;
      botao.dataset.coletor = def.id;
      botao.setAttribute('aria-label', `Coletor de ${def.nome}, ${def.cor}. Tecla ${i + 1}`);
      const img = document.createElement('img');
      img.src = sprite(def.src);
      img.alt = '';
      img.draggable = false;
      const rotulo = document.createElement('span');
      rotulo.className = 'm8-coletor__nome';
      rotulo.textContent = def.label;
      const tecla = document.createElement('kbd');
      tecla.className = 'm8-coletor__tecla';
      tecla.textContent = String(i + 1);
      botao.append(img, rotulo, tecla);
      botao.addEventListener('click', () => this._separar(this._alvo(), def.id));
      return botao;
    });
    this.raiz.querySelector('.m8-coletores').append(...this.botoes);

    this._criarFlocos();
    this._aplicarSaude();

    this.observador = new ResizeObserver(() => this._medir());
    this.observador.observe(this.cena);
    this._medir();

    this._listen(window, 'keydown', (e) => this._tecla(e));
    this._montado = true;
  }

  start() {
    if (!this._montado) this.montar();
    this.estado = 'jogando';
    this.raiz.dataset.estado = 'jogando';
    this.relogio.retomar();
    this.inicio = this.ultimo = this.agora();
    this.decorrido = 0;
    this.proximoTurista = this.inicio + 300;
    this._atualizarHud(true);
    this.hud.anunciar('Os turistas estão subindo a trilha. Separe o que eles deixarem.');
    this.quadro = requestAnimationFrame(this.aoQuadro);
  }

  pause() {
    if (this.pausado) return;
    super.pause();
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
    // Resíduo no meio do arrasto volta para o chão: a pausa não leva ninguém junto.
    if (this.arrasto) this._devolver(this.arrasto.residuo);
  }

  resume() {
    if (!this.pausado) return;
    super.resume();
    this.ultimo = this.agora();
    if (this.estado === 'jogando') this.quadro = requestAnimationFrame(this.aoQuadro);
  }

  destroy() {
    this.estado = 'fim';
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
    this.observador?.disconnect();
    super.destroy();
  }

  // Tamanho do resíduo e do turista acompanha a cena: em celular deitado a
  // cena é baixa, e o resíduo nunca fica abaixo de 44 px.
  _medir() {
    if (!this.cena) return;
    const { width, height } = this.cena.getBoundingClientRect();
    if (!width || !height) return;
    this.larg = width;
    this.alt = height;
    this.lado = Math.round(Math.min(76, Math.max(44, Math.min(width, height) * 0.13)));
    const turista = Math.min(60, Math.max(30, height * 0.12));
    this.raiz.style.setProperty('--m8-lado', `${this.lado}px`);
    this.raiz.style.setProperty('--m8-escala', (turista / 50).toFixed(3));
    this._desencostar();
  }

  _criarFlocos() {
    const camada = this.raiz.querySelector('.m8-flocos');
    for (let i = 0; i < 26; i++) {
      const floco = document.createElement('span');
      floco.className = 'm8-floco';
      floco.style.left = `${sortear(0, 100).toFixed(1)}%`;
      floco.style.setProperty('--m8-tam', `${sortear(2, 5).toFixed(1)}px`);
      floco.style.setProperty('--m8-dur', `${sortear(7, 14).toFixed(1)}s`);
      floco.style.setProperty('--m8-atraso', `${sortear(-14, 0).toFixed(1)}s`);
      floco.style.setProperty('--m8-vento', `${sortear(-30, 30).toFixed(0)}px`);
      camada.append(floco);
    }
  }

  /* ── Laço ────────────────────────────────────────────────────────────── */
  // Tudo anda pelo relógio da partida, em passos curtos: a pausa congela os
  // turistas, o dano e o tempo, e quadro lento não muda o resultado.
  _quadro() {
    this.quadro = null;
    if (this.estado !== 'jogando' || this.pausado) return;
    const agora = this.agora();
    let t = this.ultimo;
    while (t < agora && this.estado === 'jogando') {
      const passo = Math.min(PASSO_MS, agora - t);
      t += passo;
      this._passo(t, passo);
    }
    this.ultimo = agora;
    if (this.estado !== 'jogando') return;
    for (const tu of this.turistas) this._posicionarTurista(tu, agora);
    this._atualizarHud();
    this.quadro = requestAnimationFrame(this.aoQuadro);
  }

  _dificuldade(t) {
    return Math.min(Math.max((t - this.inicio) / RAMPA_MS, 0), 1);
  }

  _passo(t, dt) {
    this.decorrido = Math.min(t - this.inicio, DURACAO_MS);
    const d = this._dificuldade(t);

    if (t >= this.proximoTurista) {
      this._novoTurista(t, d);
      this.proximoTurista = t + INTERVALO_LENTO + (INTERVALO_RAPIDO - INTERVALO_LENTO) * d;
    }
    for (const tu of this.turistas) {
      if (!tu.soltou && t >= tu.soltaEm) {
        tu.soltou = true;
        this._soltar(tu);
      }
    }
    this.turistas = this.turistas.filter((tu) => {
      if (t < tu.fim) return true;
      tu.el.remove();
      return false;
    });

    // Resíduo segurado no dedo também conta: segurar não limpa a montanha.
    const sujando = this.residuos.filter((r) => r.estado !== 'saindo' && t - r.caiuEm >= CARENCIA_MS).length;
    if (sujando) {
      const taxa = DANO_INICIAL + (DANO_TETO - DANO_INICIAL) * d;
      this._ferir(sujando * taxa * (dt / 1000));
    }
    if (this.estado === 'jogando' && t - this.inicio >= DURACAO_MS) this._encerrar(true);
  }

  _novoTurista(t, d) {
    const duracao = SUBIDA_LENTA + (SUBIDA_RAPIDA - SUBIDA_LENTA) * d;
    const solta = sortear(0.25, 0.7);
    const el = document.createElement('div');
    el.className = `m8-turista m8-turista--${ROUPAS[Math.floor(Math.random() * ROUPAS.length)]}`;
    el.innerHTML = `
      <div class="m8-turista__corpo">
        <div class="m8-mochila"></div>
        <div class="m8-jaqueta"></div>
        <div class="m8-cabeca"><div class="m8-oculos"></div></div>
        <div class="m8-bastao m8-bastao--esq"></div>
        <div class="m8-bastao m8-bastao--dir"></div>
      </div>`;
    this.camadaTuristas.append(el);
    // Com movimento reduzido o turista aparece parado onde vai deixar o
    // resíduo e sai pouco depois, no mesmo ritmo de quem anda.
    const parado = this.reduzido;
    const soltaEm = t + duracao * solta;
    const tu = {
      el, inicio: t, duracao, solta, soltaEm, parado,
      reverso: Math.random() < 0.5,
      fim: parado ? soltaEm + 900 : t + duracao,
      soltou: false,
    };
    this.turistas.push(tu);
    this._posicionarTurista(tu, t);
  }

  _progresso(tu, t) {
    const p = tu.parado ? tu.solta : (t - tu.inicio) / tu.duracao;
    return tu.reverso ? 1 - p : p;
  }

  _posicionarTurista(tu, t) {
    const pt = pontoDaTrilha(this._progresso(tu, t));
    const sentido = (tu.reverso ? -pt.dx : pt.dx) || 1;
    const passo = tu.parado ? 0 : Math.abs(Math.sin((t - tu.inicio) / 150)) * 3;
    tu.el.style.left = `${(pt.x * 100).toFixed(2)}%`;
    tu.el.style.top = `${(pt.y * 100).toFixed(2)}%`;
    tu.el.style.setProperty('--m8-sentido', String(sentido));
    tu.el.style.setProperty('--m8-passo', `${(-passo).toFixed(1)}px`);
  }

  _soltar(tu) {
    if (this.residuos.filter((r) => r.estado !== 'saindo').length >= MAX_NO_CHAO) return;
    this._criarResiduo(residuoAoAcaso(), pontoDaTrilha(this._progresso(tu, tu.soltaEm)), tu.soltaEm);
  }

  _ferir(quanto) {
    if (this.estado !== 'jogando') return;
    this.saude = Math.max(0, this.saude - quanto);
    this._aplicarSaude();
    if (this.saude <= 0) this._encerrar(false);
  }

  // A neve muda de cor com a saúde, e as manchas aparecem aos poucos.
  _aplicarSaude() {
    const pct = Math.ceil(this.saude);
    if (pct === this.pctMostrado) return;
    this.pctMostrado = pct;
    const estilo = this.raiz.style;
    estilo.setProperty('--m8-neve', corDaNeve(this.saude));
    estilo.setProperty('--m8-sujeira', ((1 - this.saude / SAUDE_INICIAL) * 0.9).toFixed(2));
    this.raiz.dataset.saude = String(pct);
    this.raiz.dataset.neve = pct > 70 ? 'limpa' : pct > 40 ? 'marcada' : pct > 20 ? 'suja' : 'critica';
    this.hud.definir('montanha', `${pct}%`);
    this.hud.progresso(this.saude / SAUDE_INICIAL);
    this.hud.alerta('montanha', pct <= 30);
  }

  _atualizarHud(forcar = false) {
    const resto = Math.max(0, Math.ceil((DURACAO_MS - (this.decorrido ?? 0)) / 1000));
    if (forcar || resto !== this.segundoMostrado) {
      this.segundoMostrado = resto;
      this.hud.definir('tempo', `${resto} s`);
      this.hud.alerta('tempo', resto <= 10);
      this.raiz.dataset.tempo = String(resto);
    }
    this.hud.definir('pontos', this.pontos);
    this.hud.definir('combo', `×${this._multiplicador()}`);
    const alvo = this._alvo();
    this.raiz.dataset.noChao = String(this.residuos.filter((r) => r.estado !== 'saindo').length);
    this.raiz.dataset.alvo = alvo ? alvo.def.src : '';
    this.raiz.dataset.escolhido = this.escolhido ? String(this.escolhido.id) : '';
  }

  _multiplicador() {
    return Math.min(3, 1 + Math.floor(this.combo / 3) * 0.5);
  }

  /* ── Resíduos e escolha ──────────────────────────────────────────────── */
  // Procura perto do ponto da trilha um lugar onde o resíduo não encoste em
  // outro, para cada um continuar com área de toque própria.
  _lugarLivre(pt, ignorar = null) {
    const W = this.larg || 600;
    const H = this.alt || 400;
    const lado = this.lado || 56;
    const mx = (lado / 2 + 4) / W;
    const my = (lado / 2 + 4) / H;
    const prender = (v, a, b) => Math.min(Math.max(v, a), b);
    const outros = this.residuos.filter((r) => r !== ignorar && r.estado !== 'saindo');
    const folga = (x, y) => outros.reduce((menor, r) =>
      Math.min(menor, Math.max(Math.abs(r.x - x) * W, Math.abs(r.y - y) * H)), Infinity);

    let melhor = null;
    let melhorFolga = -1;
    for (let i = 0; i < 28; i++) {
      const raio = i === 0 ? 0 : lado * (0.5 + i * 0.22);
      const angulo = Math.random() * Math.PI * 2;
      const x = prender(pt.x + (i ? Math.cos(angulo) * raio / W : sortear(-0.03, 0.03)), mx, 1 - mx);
      const y = prender(pt.y + (i ? Math.sin(angulo) * raio / H : sortear(0.03, 0.07)), Math.max(0.14, my), 1 - my);
      const f = folga(x, y);
      if (f >= lado + 6) return { x, y };
      if (f > melhorFolga) { melhor = { x, y }; melhorFolga = f; }
    }
    return melhor;
  }

  // Depois de girar o aparelho, quem ficou encostado em outro muda de lugar.
  _desencostar() {
    if (!this.residuos?.length) return;
    const lado = this.lado;
    this.residuos.forEach((r, i) => {
      if (r.estado !== 'chao') return;
      const encosta = this.residuos.slice(0, i).some((o) => o.estado !== 'saindo'
        && Math.max(Math.abs(o.x - r.x) * this.larg, Math.abs(o.y - r.y) * this.alt) < lado + 2);
      if (!encosta) return;
      Object.assign(r, this._lugarLivre(r, r));
      this._colocar(r);
    });
  }

  _colocar(r) {
    r.el.style.left = `${(r.x * 100).toFixed(2)}%`;
    r.el.style.top = `${(r.y * 100).toFixed(2)}%`;
  }

  _criarResiduo(def, pt, t) {
    const { x, y } = this._lugarLivre(pt);
    const id = this.proximoId++;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'm8-residuo';
    if (!this.reduzido) botao.classList.add('m8-residuo--caindo');
    botao.dataset.id = String(id);
    botao.dataset.residuo = def.src;
    botao.dataset.estado = 'chao';
    botao.setAttribute('aria-label', def.nome);
    botao.setAttribute('aria-pressed', 'false');
    const img = document.createElement('img');
    img.src = sprite(def.src);
    img.alt = '';
    img.draggable = false;
    botao.append(img);

    const r = { id, def, el: botao, x, y, caiuEm: t, estado: 'chao', ignorarClique: false };
    this._colocar(r);
    botao.addEventListener('click', (e) => {
      // O clique que vem logo depois de um arrasto não é uma escolha.
      if (r.ignorarClique && e.detail > 0) { r.ignorarClique = false; return; }
      this._escolher(this.escolhido === r ? null : r);
    });
    botao.addEventListener('pointerdown', (e) => this._aoApertar(e, r));
    botao.addEventListener('pointermove', (e) => this._aoMover(e, r));
    botao.addEventListener('pointerup', (e) => this._aoSoltar(e, r));
    botao.addEventListener('pointercancel', (e) => this._aoCancelar(e, r));
    botao.addEventListener('lostpointercapture', (e) => this._aoCancelar(e, r));

    this.chao.append(botao);
    this.residuos.push(r);
    this.hud.anunciar(`Na trilha: ${def.nome}.`);
  }

  _escolher(r, { silencioso = false } = {}) {
    if (r && (this.estado !== 'jogando' || this.pausado || r.estado === 'saindo')) return;
    if (this.escolhido) {
      this.escolhido.el.classList.remove('m8-residuo--escolhido');
      this.escolhido.el.setAttribute('aria-pressed', 'false');
    }
    this.escolhido = r;
    if (r) {
      r.el.classList.add('m8-residuo--escolhido');
      r.el.setAttribute('aria-pressed', 'true');
      if (!silencioso) this.hud.anunciar(`Escolhido: ${r.def.nome}. Agora escolha o coletor.`);
    }
    this._atualizarHud();
  }

  // O resíduo sobre o qual o coletor e as teclas agem: o escolhido ou, sem
  // escolha, o que está há mais tempo no chão.
  _alvo() {
    return this.escolhido ?? this.residuos.find((r) => r.estado === 'chao') ?? null;
  }

  _tecla(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (this.estado !== 'jogando' || this.pausado) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowLeft' || /^[adAD]$/.test(k)) {
      e.preventDefault();
      this._mudarEscolha(k === 'ArrowRight' || k === 'd' || k === 'D' ? 1 : -1);
      return;
    }
    const i = Number(k) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= COLETORES.length || e.repeat) return;
    e.preventDefault();
    this._separar(this._alvo(), COLETORES[i].id);
  }

  // A primeira seta escolhe o resíduo mais antigo; as seguintes andam pela fila.
  _mudarEscolha(passo) {
    const fila = this.residuos.filter((r) => r.estado === 'chao');
    if (!fila.length) return;
    const atual = fila.indexOf(this.escolhido);
    const proximo = atual < 0 ? 0 : (atual + passo + fila.length) % fila.length;
    this._escolher(fila[proximo]);
  }

  /* Arrastar: o resíduo segue o dedo com captura do ponteiro, então soltar
     fora da área ainda chega aqui. Cancelamento do sistema devolve ao chão. */
  _aoApertar(e, r) {
    r.ignorarClique = false;
    if (this.estado !== 'jogando' || this.pausado || r.estado !== 'chao' || this.arrasto) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { r.el.setPointerCapture(e.pointerId); } catch (erro) { /* ponteiro já solto */ }
    this.arrasto = { residuo: r, id: e.pointerId, x0: e.clientX, y0: e.clientY, moveu: false };
  }

  _aoMover(e, r) {
    const a = this.arrasto;
    if (!a || a.residuo !== r || a.id !== e.pointerId) return;
    const dx = e.clientX - a.x0;
    const dy = e.clientY - a.y0;
    if (!a.moveu && Math.hypot(dx, dy) < 8) return;
    if (!a.moveu) {
      a.moveu = true;
      r.estado = 'arrastando';
      r.el.dataset.estado = 'arrastando';
      r.el.classList.remove('m8-residuo--caindo', 'm8-residuo--errou');
      r.el.classList.add('m8-residuo--arrastando');
      this._escolher(r, { silencioso: true });
    }
    e.preventDefault();
    r.el.style.setProperty('--m8-dx', `${dx}px`);
    r.el.style.setProperty('--m8-dy', `${dy}px`);
    this._marcarSobre(this._coletorEm(e.clientX, e.clientY));
  }

  _aoSoltar(e, r) {
    const a = this.arrasto;
    if (!a || a.residuo !== r || a.id !== e.pointerId) return;
    this.arrasto = null;
    this._marcarSobre(null);
    if (!a.moveu) return; // toque simples: quem trata é o click
    r.ignorarClique = true;
    const coletor = this._coletorEm(e.clientX, e.clientY);
    if (coletor) this._separar(r, coletor);
    else this._devolver(r);
  }

  _aoCancelar(e, r) {
    const a = this.arrasto;
    if (!a || a.residuo !== r || a.id !== e.pointerId) return;
    this.arrasto = null;
    this._marcarSobre(null);
    if (a.moveu) r.ignorarClique = true;
    this._devolver(r);
  }

  _coletorEm(x, y) {
    const botao = this.botoes.find((b) => {
      const c = b.getBoundingClientRect();
      return x >= c.left && x <= c.right && y >= c.top && y <= c.bottom;
    });
    return botao?.dataset.coletor ?? null;
  }

  _marcarSobre(id) {
    for (const b of this.botoes) b.classList.toggle('m8-coletor--sobre', b.dataset.coletor === id);
  }

  // Volta ao lugar onde estava no chão, sem contar acerto nem erro.
  _devolver(r) {
    if (this.arrasto?.residuo === r) {
      try { r.el.releasePointerCapture(this.arrasto.id); } catch (erro) { /* já solto */ }
      this.arrasto = null;
      this._marcarSobre(null);
    }
    if (r.estado === 'saindo') return;
    r.estado = 'chao';
    r.el.dataset.estado = 'chao';
    r.el.classList.remove('m8-residuo--arrastando');
    r.el.style.removeProperty('--m8-dx');
    r.el.style.removeProperty('--m8-dy');
  }

  /* ── Separar ─────────────────────────────────────────────────────────── */
  _separar(r, coletorId) {
    if (!r || r.estado === 'saindo' || this.estado !== 'jogando' || this.pausado) return;
    if (this.arrasto?.residuo === r) this._devolver(r);
    const certo = COLETORES.find((c) => c.id === r.def.coletor);
    const botao = this.botoes.find((b) => b.dataset.coletor === coletorId);

    if (coletorId === r.def.coletor) {
      this.combo++;
      this.maiorCombo = Math.max(this.maiorCombo, this.combo);
      const ganho = Math.round(PONTOS_BASE * this._multiplicador());
      this.pontos += ganho;
      this.acertos++;
      this._tirar(r, botao);
      this._marcar(botao, 'certo');
      this._avisar(`✓ Certo! +${ganho}`, 'certo');
      this.hud.anunciar(`Certo: ${r.def.nome} vai no coletor de ${certo.nome}. Mais ${ganho} pontos.`);
    } else {
      // O resíduo volta para o chão, e continua escolhido para a correção.
      this.combo = 0;
      this.erros.push({ residuo: r.def.nome, coletor: certo.nome, cor: certo.cor });
      this._devolver(r);
      if (!this.reduzido) {
        r.el.classList.remove('m8-residuo--errou');
        void r.el.offsetWidth;
        r.el.classList.add('m8-residuo--errou');
      }
      if (this.escolhido !== r) this._escolher(r, { silencioso: true });
      this._marcar(botao, 'errado');
      this._avisar(`✗ ${r.def.nome} vai no coletor de ${certo.nome} (${certo.cor})`, 'errado');
      this.hud.anunciar(`Errado. ${r.def.nome} vai no coletor de ${certo.nome}, o ${certo.cor}.`);
      this._ferir(DANO_ERRO);
    }
    if (this.estado === 'jogando') this._atualizarHud();
  }

  // Acerto: o resíduo voa até o coletor e sai da trilha.
  _tirar(r, botao) {
    if (this.escolhido === r) this._escolher(null);
    r.estado = 'saindo';
    r.el.dataset.estado = 'saindo';
    r.el.disabled = true;
    this.residuos = this.residuos.filter((o) => o !== r);
    if (this.reduzido) { r.el.remove(); return; }
    const de = r.el.getBoundingClientRect();
    const para = botao.getBoundingClientRect();
    r.el.classList.remove('m8-residuo--arrastando', 'm8-residuo--caindo', 'm8-residuo--errou');
    r.el.classList.add('m8-residuo--saindo');
    r.el.style.setProperty('--m8-dx', `${(para.left + para.width / 2) - (de.left + de.width / 2)}px`);
    r.el.style.setProperty('--m8-dy', `${(para.top + para.height * 0.35) - (de.top + de.height / 2)}px`);
    this._setTimeout(() => r.el.remove(), 320);
  }

  _marcar(botao, tipo) {
    if (!botao) return;
    botao.classList.remove('m8-coletor--certo', 'm8-coletor--errado');
    void botao.offsetWidth;
    botao.classList.add(`m8-coletor--${tipo}`);
    if (botao._marca) this._clearTimeout(botao._marca);
    botao._marca = this._setTimeout(() => botao.classList.remove(`m8-coletor--${tipo}`), 700);
  }

  _avisar(texto, tipo) {
    this.aviso.textContent = texto;
    this.aviso.className = `m8-aviso m8-aviso--${tipo} m8-aviso--visivel`;
    if (this.avisoTimer) this._clearTimeout(this.avisoTimer);
    this.avisoTimer = this._setTimeout(() => this.aviso.classList.remove('m8-aviso--visivel'), 1600);
  }

  /* ── Fim ─────────────────────────────────────────────────────────────── */
  // Uma única saída: a saúde zerou (derrota na hora) ou o tempo acabou com a
  // montanha viva (vitória). Quem chama primeiro fecha a partida.
  endGame() { this._encerrar(this.saude > 0 && (this.decorrido ?? 0) >= DURACAO_MS); }

  _encerrar(venceu) {
    if (this.estado !== 'jogando') return;
    this.estado = 'fim';
    this.raiz.dataset.estado = 'fim';
    cancelAnimationFrame(this.quadro);
    this.quadro = null;
    if (this.arrasto) this._devolver(this.arrasto.residuo);
    this._atualizarHud(true);

    const restantes = this.residuos.filter((r) => r.estado !== 'saindo').length;
    const perfeito = venceu && this.erros.length === 0;
    const segundos = Math.floor((this.decorrido ?? 0) / 1000);
    const tentativas = this.acertos + this.erros.length;
    this.onGameEnd({
      success: venceu,
      finalScore: this.pontos,
      perfect: perfeito,
      resumo: {
        titulo: perfeito ? 'Trilha impecável!' : venceu ? 'Montanha limpa!' : 'A neve ficou suja demais.',
        numeros: [
          ['Pontos', this.pontos],
          ['Acertos', `${this.acertos} de ${tentativas}`],
          ['Montanha', `${Math.ceil(this.saude)}%`],
          ['Tempo', `${segundos} de ${DURACAO_MS / 1000} s`],
        ],
        consequencia: this._consequencia(restantes),
      },
    });
  }

  // O que as escolhas desta partida significaram, calculado da partida.
  _consequencia(restantes) {
    const frases = [];
    if (this.acertos === 0) frases.push('Nenhum resíduo saiu da trilha para um coletor.');
    else if (this.acertos === 1) frases.push('1 resíduo saiu da trilha e foi para o coletor certo.');
    else frases.push(`${this.acertos} resíduos saíram da trilha e foram para o coletor certo.`);
    if (restantes === 1) frases.push('1 ficou na neve.');
    else if (restantes > 1) frases.push(`${restantes} ficaram na neve.`);
    const lembretes = [...new Map(this.erros.map((e) => [e.residuo, e])).values()].slice(0, 3)
      .map((e) => `${e.residuo.toLowerCase()} vai no coletor de ${e.coletor} (${e.cor})`);
    if (lembretes.length) frases.push(`Para lembrar: ${lembretes.join('; ')}.`);
    return frases.join(' ');
  }
}
