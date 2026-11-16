// Missão 4: fogo e resíduos nas florestas de Bornéu.
//
// A floresta é uma grade. O fogo entra pela borda e se espalha com o vento,
// e pega mais fácil onde tem resíduo largado. O jogador apaga os focos,
// recolhe os resíduos, usa balde, barreira e fertilizante e resgata os
// orangotangos. Vence quem chega ao fim do tempo com 40% da floresta de pé.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import {
  GridCanvasGame,
  PersistenceStore,
  ScoreSystem,
  LivesSystem,
  ParticleSystem,
  GameTimer,
  ToolSystem,
  EventScheduler,
  WaveSystem,
  emojiSprite,
} from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-felipe-4.css';

/* ── Regras da partida ──────────────────────────────────────────────────── */
// A grade lógica é sempre 9 × 5. Com a tela de pé ela é desenhada girada
// (5 colunas × 9 linhas), para cada célula continuar com tamanho de dedo.
const COLS          = 9;
const ROWS          = 5;
const TOTAL_SECONDS = 60;
const VIDAS         = 5;
const META          = 40;          // % da floresta de pé no fim do tempo
const ORANGOTANGOS  = 5;
const MOLHADA_MS    = 4000;        // célula apagada fica imune ao fogo
const SEMENTE_MS    = 12000;       // muda regenera uma queimada vizinha
const ALAGADA_MS    = 8000;
const VENTO_MS      = 9000;
const ORANGO_MS     = 4500;
const RESIDUOS_POR_BALDE = 3;

const PONTOS = { apagar: 10, recolher: 5, balde: 12, resgate: 20, fertilizar: 8, regenerar: 15 };

// Começa devagar e aperta: tique do fogo mais curto, focos mais frequentes,
// chance de espalhar maior. Em 60 s a partida chega até a quarta onda.
const ONDAS = [
  { fogoMs: 2200, focoMs: 4500, focos: 1, residuoMs: 3500, espalha: 0.18 },
  { fogoMs: 1800, focoMs: 3600, focos: 1, residuoMs: 3000, espalha: 0.26 },
  { fogoMs: 1400, focoMs: 3000, focos: 1, residuoMs: 2500, espalha: 0.36 },
  { fogoMs: 1100, focoMs: 2400, focos: 2, residuoMs: 2000, espalha: 0.46 },
  { fogoMs:  900, focoMs: 2000, focos: 2, residuoMs: 1600, espalha: 0.55 },
];

// Vento em coordenadas da grade lógica (dx anda nas colunas, dy nas linhas).
const VENTOS = [
  { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 },
  { dx: 0, dy: -1 }, { dx: 1, dy: 1 }, { dx: -1, dy: 1 },
];

const FERRAMENTAS = [
  { id: 'mao',          emoji: '🖐️', nome: 'Mão',          key: '1', quantity: -1, maxQuantity: -1 },
  { id: 'balde',        emoji: '🪣', nome: 'Balde 3×3',    key: '2', quantity: 3,  maxQuantity: 6 },
  { id: 'barreira',     emoji: '🧱', nome: 'Barreira',     key: '3', quantity: 4,  maxQuantity: 4 },
  { id: 'fertilizante', emoji: '🌱', nome: 'Fertilizante', key: '4', quantity: 2,  maxQuantity: 2 },
];

const RESIDUOS = [
  { src: 'waste-plastic-pet', nome: 'garrafa PET' },
  { src: 'waste-plastic-bag', nome: 'sacola plástica' },
  { src: 'waste-metal-can',   nome: 'lata' },
  { src: 'waste-styrofoam',   nome: 'isopor' },
  { src: 'waste-glass-jar',   nome: 'pote de vidro' },
];

export const MANIFESTO = {
  essenciais: imagens(RESIDUOS.map((r) => r.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const FONTE = '"Outfit", system-ui, sans-serif';

const ORTO   = [{ dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 }];
const DIRS_8 = [
  { dr: -1, dc: -1 }, { dr: -1, dc: 0 }, { dr: -1, dc: 1 },
  { dr: 0, dc: -1 },                     { dr: 0, dc: 1 },
  { dr: 1, dc: -1 },  { dr: 1, dc: 0 },  { dr: 1, dc: 1 },
];

const FUNDO = {
  forest:    '#1a5c2a',
  trash:     '#5a4a1a',
  burned:    '#1a1208',
  wet:       '#1a3a5c',
  seed:      '#1a6b3c',
  firebreak: '#2a1a0a',
};

// Nome de cada estado na interface (atributo data-estado das células).
const NOME_ESTADO = {
  forest: 'mata', trash: 'residuo', burning: 'fogo', burned: 'queimada',
  wet: 'molhada', seed: 'muda', firebreak: 'barreira',
};

const SETAS = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
};

const SETA_DO_VENTO = {
  '1,0': ['→', 'para a direita'], '-1,0': ['←', 'para a esquerda'],
  '0,1': ['↓', 'para baixo'],     '0,-1': ['↑', 'para cima'],
  '1,1': ['↘', 'para baixo e para a direita'], '-1,1': ['↙', 'para baixo e para a esquerda'],
  '1,-1': ['↗', 'para cima e para a direita'], '-1,-1': ['↖', 'para cima e para a esquerda'],
};

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

export class Modulo4 extends GridCanvasGame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);

    this.vento        = VENTOS[0];
    this.orangos      = [];
    this.cursor       = { r: Math.floor(ROWS / 2), c: 0 };
    this.emFoco       = null;
    this.mapaDeRisco  = false;
    this.tempestade   = false;
    this.transposto   = false;
    this.geo          = null;
    this.textos       = [];
    this.ultimoAvisoDeResiduo = -Infinity;

    // Números da partida, para o resumo do fim.
    this.recolhidos   = 0;
    this.queimados    = 0;
    this.apagados     = 0;
    this.resgatados   = 0;
    this.paraBalde    = 0;

    this._timers = {};
    this._store  = new PersistenceStore('m4');
  }

  /* ── Montagem ───────────────────────────────────────────────────── */
  // Deixa a floresta, as ferramentas e os controles prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m4-jogo" data-estado="pronto">
        <div class="m4-corpo">
          <div class="mg-jogo__area m4-area">
            <canvas class="m4-canvas" aria-hidden="true"></canvas>
            <div class="m4-celulas" role="group" aria-label="Floresta"></div>
          </div>
          <div class="m4-ferramentas" role="toolbar" aria-label="Ferramentas"></div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m4-jogo');

    this.hud = criarHud(this.raiz, {
      objetivo: `Floresta de pé (meta ${META}%)`,
      itens: [
        { id: 'tempo', rotulo: 'Tempo', valor: `${TOTAL_SECONDS} s` },
        { id: 'vento', rotulo: 'Vento', valor: '→' },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, this.raiz.firstElementChild);

    this.lives  = new LivesSystem(VIDAS);
    this.score  = new ScoreSystem(this._store, 'best_score');
    this.parts  = new ParticleSystem(0.03, 0.02);
    this.timer  = this._own(new GameTimer(TOTAL_SECONDS));
    this.tools  = new ToolSystem(FERRAMENTAS);
    // Tempestade: aviso de 3 s e, ao fim dele, a chuva apaga o fogo numa área.
    this.events = this._own(new EventScheduler([
      { id: 'tempestade', minDelay: 22000, maxDelay: 42000, duration: 3000 },
    ]));
    this.waves  = this._own(new WaveSystem(ONDAS, { waveDuration: 12000, breakDuration: 3500 }));
    this._ligarEventos();

    this._montarFerramentas();
    this._iniciarGrade();
    this._montarCelulas();

    this._encaixarCanvas(this.container.querySelector('.m4-canvas'));

    this._listen(window, 'keydown', (e) => this._tecla(e));

    this._mudou();
    this._montado = true;
    this.draw();
  }

  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this.raiz.dataset.estado = 'jogando';
    this.timer.start();
    this.events.start();
    // waves.start() já emite a primeira onda, que liga os timers do fogo.
    this.waves.start();
    this._intervalo('vento', () => this._virarVento(), VENTO_MS);
    this._intervalo('orangos', () => this._moverOrangos(), ORANGO_MS);
    this._intervalo('prazos', () => this._conferirPrazos(), 500);
    this.hud.anunciar('O fogo começou na borda da floresta. Apague os focos e recolha os resíduos.');
    this.gameLoop();
  }

  _intervalo(nome, fn, ms) {
    if (this._timers[nome]) this._clearInterval(this._timers[nome]);
    this._timers[nome] = this._setInterval(() => {
      if (this.gameActive) fn();
    }, ms);
  }

  _pararIntervalo(nome) {
    if (this._timers[nome]) this._clearInterval(this._timers[nome]);
    this._timers[nome] = null;
  }

  _ligarEventos() {
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));
    this.timer.on('tick', (resto) => {
      this.hud.definir('tempo', `${resto} s`);
      this.hud.alerta('tempo', resto <= 10);
    });
    this.timer.on('expired', () => this._encerrar());

    this.waves.on('waveStart', (num) => {
      const def = this.waves.currentDef;
      this._intervalo('fogo', () => this._espalharFogo(), def.fogoMs);
      this._intervalo('foco', () => this._novosFocos(def.focos), def.focoMs);
      this._intervalo('residuo', () => this._novoResiduo(), def.residuoMs);
      if (num > 1) {
        this._avisoCentral(`Onda ${num}: o fogo ficou mais forte`, '#ffb74d');
        this.hud.anunciar(`Onda ${num}. O fogo ficou mais forte.`);
      }
    });
    // Na trégua entre as ondas o fogo não espalha nem nasce, e nem chega resíduo.
    this.waves.on('breakStart', () => {
      for (const nome of ['fogo', 'foco', 'residuo']) this._pararIntervalo(nome);
    });

    this.tools.on('changed', () => this._sincronizarFerramentas());
    this.tools.on('used', () => this._sincronizarFerramentas());
    this.tools.on('refilled', () => this._sincronizarFerramentas());

    this.events.on('start', () => {
      this.tempestade = true;
      this.hud.anunciar('Tempestade chegando!');
    });
    this.events.on('end', () => {
      this.tempestade = false;
      this._chover();
    });
  }

  /* ── Ferramentas: botões de verdade ─────────────────────────────── */
  _montarFerramentas() {
    const barra = this.container.querySelector('.m4-ferramentas');
    this.botoesFerramenta = FERRAMENTAS.map((def) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'm4-ferramenta';
      botao.dataset.ferramenta = def.id;
      botao.setAttribute('aria-keyshortcuts', def.key);
      botao.innerHTML = `
        <span class="m4-ferramenta__icone" aria-hidden="true">${def.emoji}</span>
        <span class="m4-ferramenta__nome">${def.nome}</span>
        <span class="m4-ferramenta__qtd" aria-hidden="true"></span>
        <kbd class="m4-ferramenta__tecla" aria-hidden="true">${def.key}</kbd>`;
      botao.addEventListener('click', () => this._escolherFerramenta(def.id));
      barra.append(botao);
      return botao;
    });
    this._sincronizarFerramentas();
  }

  _sincronizarFerramentas() {
    const ativa = this.tools.getActive()?.id;
    for (const botao of this.botoesFerramenta) {
      const t = this.tools.getById(botao.dataset.ferramenta);
      const qtd = t._qty;
      const vazia = qtd === 0;
      botao.setAttribute('aria-pressed', String(t.id === ativa));
      botao.setAttribute('aria-disabled', String(vazia));
      botao.classList.toggle('m4-ferramenta--vazia', vazia);
      botao.querySelector('.m4-ferramenta__qtd').textContent = qtd === -1 ? '' : `× ${qtd}`;
      const resto = qtd === -1 ? 'sem limite' : qtd === 1 ? '1 restante' : `${qtd} restantes`;
      botao.setAttribute('aria-label', `${t.nome}, ${resto}. Tecla ${t.key}`);
    }
    if (this.raiz) this.raiz.dataset.ferramenta = ativa;
  }

  _escolherFerramenta(id) {
    if (this.pausado) return;
    const t = this.tools.getById(id);
    if (!t) return;
    if (t._qty === 0) {
      this.hud.anunciar(`${t.nome}: acabou.`);
      this._avisoCentral(`${t.nome}: acabou`, '#ff8a80');
      return;
    }
    this.tools.select(id);
    const resto = t._qty === -1 ? '' : `, ${t._qty} ${t._qty === 1 ? 'restante' : 'restantes'}`;
    this.hud.anunciar(`Ferramenta: ${t.nome}${resto}.`);
  }

  _voltarParaMao(id) {
    if (this.tools.getQuantity(id) <= 0) this.tools.select('mao');
  }

  /* ── Grade ──────────────────────────────────────────────────────── */
  _iniciarGrade() {
    this._initGrid(ROWS, COLS, () => ({
      state:      'forest',
      residuo:    null,
      molhadaAte: 0,
      sementeAte: 0,
      alagadaAte: 0,
      fase:       Math.random() * Math.PI * 2,
    }));

    for (let r = 0; r < ROWS; r++) {
      for (let c = 2; c < COLS; c++) {
        if (Math.random() < 0.14) this._largarResiduo(r, c);
      }
    }

    let mudas = 0;
    while (mudas < 2) {
      const r = Math.floor(Math.random() * ROWS);
      const c = 5 + Math.floor(Math.random() * (COLS - 5));
      const cell = this.grid[r][c];
      if (cell.state === 'forest') {
        cell.state = 'seed';
        cell.sementeAte = this.agora() + SEMENTE_MS;
        mudas++;
      }
    }

    this.grid[0][0].state = 'burning';
    this.grid[Math.floor(ROWS / 2)][0].state = 'burning';

    this.orangos = [];
    for (let tentativa = 0; this.orangos.length < ORANGOTANGOS && tentativa < 300; tentativa++) {
      const r = Math.floor(Math.random() * ROWS);
      const c = 4 + Math.floor(Math.random() * (COLS - 4));
      if (this.grid[r][c].state === 'forest' && !this._orangoEm(r, c)) {
        this.orangos.push({ r, c, perigo: false });
      }
    }
  }

  // A base calcula a célula pelo canvas.width, que está na densidade da tela.
  // Aqui a geometria sai de this.W e this.H, em _calcularGeometria.
  _syncCellSize() {}

  _largarResiduo(r, c) {
    const cell = this.grid[r][c];
    cell.state = 'trash';
    cell.residuo = sortear(RESIDUOS);
  }

  _orangoEm(r, c) {
    return this.orangos.find((o) => o.r === r && o.c === c) ?? null;
  }

  _vizinhoEmChamas(r, c) {
    return ORTO.some(({ dr, dc }) => this._isValidCell(r + dr, c + dc)
      && this.grid[r + dr][c + dc].state === 'burning');
  }

  _alagada(cell) {
    return cell.alagadaAte > this.agora();
  }

  _podeQueimar(cell) {
    if (this._alagada(cell)) return false;
    if (cell.state === 'wet') return cell.molhadaAte <= this.agora();
    return cell.state === 'forest' || cell.state === 'trash' || cell.state === 'seed';
  }

  // O fogo anda de uma célula para a vizinha na direção (dr, dc). Só o lado
  // para onde o vento sopra ganha a ajuda.
  _aFavorDoVento(dr, dc) {
    return dc * this.vento.dx + dr * this.vento.dy > 0;
  }

  _florestaDePe() {
    const dePe = this.countCells((cell) => cell.state === 'forest' || cell.state === 'wet' || cell.state === 'seed');
    return Math.round((dePe / (ROWS * COLS)) * 100);
  }

  /* ── Encaixe na tela ────────────────────────────────────────────── */
  // Coordenadas de tela: linha e coluna como aparecem. De pé, a grade é
  // desenhada transposta, e o fogo entra por cima em vez de pela esquerda.
  _naTela(r, c) {
    return this.transposto ? { lin: c, col: r } : { lin: r, col: c };
  }

  _daTela(lin, col) {
    return this.transposto ? { r: col, c: lin } : { r: lin, c: col };
  }

  _calcularGeometria() {
    const { W, H } = this;
    this.transposto = H > W;
    const linhas  = this.transposto ? COLS : ROWS;
    const colunas = this.transposto ? ROWS : COLS;
    const lado    = Math.floor(Math.min(W / colunas, H / linhas));
    this.geo = {
      linhas,
      colunas,
      lado,
      ox: Math.floor((W - lado * colunas) / 2),
      oy: Math.floor((H - lado * linhas) / 2),
      texto: Math.round(Math.max(13, Math.min(20, lado * 0.26))),
    };
    this.cellW = this.cellH = lado;
  }

  _celulaNaTela(r, c) {
    const { lin, col } = this._naTela(r, c);
    const { ox, oy, lado } = this.geo;
    return { x: ox + col * lado, y: oy + lin * lado, lado };
  }

  _centro(r, c) {
    const { x, y, lado } = this._celulaNaTela(r, c);
    return { x: x + lado / 2, y: y + lado / 2 };
  }

  aoRedimensionar() {
    this._calcularGeometria();
    this._posicionarCelulas();
    this._mostrarVento();
    this.raiz.dataset.orientacao = this.transposto ? 'de-pe' : 'deitada';
    const { lin, col } = this._naTela(this.cursor.r, this.cursor.c);
    this.raiz.dataset.cursor = `${lin},${col}`;
  }

  /* ── Células: botões por cima do desenho ────────────────────────── */
  // Cada célula é um <button> transparente: toque, clique, teclado e leitor
  // de tela sem depender de acertar um ponto do canvas. Só a célula do
  // cursor entra no Tab; as setas levam o cursor pela grade.
  _montarCelulas() {
    const grupo = this.container.querySelector('.m4-celulas');
    this.botoesCelula = [];
    for (let r = 0; r < ROWS; r++) {
      const linha = [];
      for (let c = 0; c < COLS; c++) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'm4-celula';
        botao.tabIndex = -1;
        botao.addEventListener('click', () => {
          this._moverCursorPara(r, c, false);
          this._agir(r, c);
        });
        botao.addEventListener('focus', () => {
          this.emFoco = { r, c };
          this._moverCursorPara(r, c, false);
        });
        botao.addEventListener('blur', () => { this.emFoco = null; });
        botao.addEventListener('pointerenter', () => { this.emFoco = { r, c }; });
        botao.addEventListener('pointerleave', () => {
          if (this.emFoco?.r === r && this.emFoco?.c === c) this.emFoco = null;
        });
        botao._descricao = '';
        linha.push(botao);
        grupo.append(botao);
      }
      this.botoesCelula.push(linha);
    }
    this._moverCursorPara(this.cursor.r, this.cursor.c, false);
  }

  _posicionarCelulas() {
    if (!this.botoesCelula || !this.geo) return;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const { x, y, lado } = this._celulaNaTela(r, c);
        const { lin, col } = this._naTela(r, c);
        const botao = this.botoesCelula[r][c];
        Object.assign(botao.style, { left: `${x}px`, top: `${y}px`, width: `${lado}px`, height: `${lado}px` });
        botao.dataset.linha = String(lin);
        botao.dataset.coluna = String(col);
        // A posição na tela mudou: o rótulo para leitor de tela também.
        botao._descricao = '';
      }
    }
    this._sincronizarCelulas();
  }

  _sincronizarCelulas() {
    if (!this.botoesCelula || !this.grid.length) return;
    const agora = this.agora();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.grid[r][c];
        const orango = this._orangoEm(r, c);
        let texto = {
          forest: 'mata', trash: `resíduo, ${cell.residuo?.nome}`, burning: cell.residuo ? 'fogo com resíduo' : 'fogo',
          burned: 'queimada', wet: 'mata molhada', seed: 'muda', firebreak: 'barreira',
        }[cell.state];
        if (cell.alagadaAte > agora) texto += ', alagada';
        if (orango) texto += orango.perigo ? ', orangotango em perigo' : ', orangotango';
        const botao = this.botoesCelula[r][c];
        if (botao._descricao === texto) continue;
        botao._descricao = texto;
        botao.dataset.estado = NOME_ESTADO[cell.state];
        if (orango) botao.dataset.orangotango = orango.perigo ? 'perigo' : 'sim';
        else delete botao.dataset.orangotango;
        const { lin, col } = this._naTela(r, c);
        botao.setAttribute('aria-label', `Linha ${lin + 1}, coluna ${col + 1}: ${texto}`);
      }
    }
  }

  _moverCursorPara(r, c, focar) {
    const antigo = this.botoesCelula?.[this.cursor.r]?.[this.cursor.c];
    if (antigo) antigo.tabIndex = -1;
    this.cursor = { r, c };
    const novo = this.botoesCelula?.[r]?.[c];
    if (!novo) return;
    novo.tabIndex = 0;
    const { lin, col } = this._naTela(r, c);
    this.raiz.dataset.cursor = `${lin},${col}`;
    if (focar && document.activeElement !== novo) novo.focus({ preventScroll: true });
  }

  /* ── Teclado ────────────────────────────────────────────────────── */
  _tecla(e) {
    if (!this.gameActive || this.pausado) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const alvo = e.target;
    const elemento = alvo instanceof HTMLElement ? alvo : null;
    if (elemento && (elemento.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(elemento.tagName))) return;

    const ferramenta = FERRAMENTAS.find((t) => t.key === e.key);
    if (ferramenta) {
      e.preventDefault();
      if (!e.repeat) this._escolherFerramenta(ferramenta.id);
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      if (e.repeat) return;
      this.mapaDeRisco = !this.mapaDeRisco;
      this.hud.anunciar(this.mapaDeRisco ? 'Mapa de risco ligado.' : 'Mapa de risco desligado.');
      return;
    }
    const seta = SETAS[e.key];
    if (seta) {
      e.preventDefault();
      // Fora da grade, a primeira seta só traz o foco de volta ao cursor.
      const naGrade = elemento?.classList.contains('m4-celula');
      const atual = this._naTela(this.cursor.r, this.cursor.c);
      const lin = naGrade ? Math.min(Math.max(atual.lin + seta[0], 0), this.geo.linhas - 1) : atual.lin;
      const col = naGrade ? Math.min(Math.max(atual.col + seta[1], 0), this.geo.colunas - 1) : atual.col;
      const { r, c } = this._daTela(lin, col);
      this._moverCursorPara(r, c, true);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      // Num botão (célula, ferramenta, barra do shell), o próprio botão responde.
      if (elemento?.tagName === 'BUTTON') return;
      e.preventDefault();
      if (e.repeat) return;
      this._moverCursorPara(this.cursor.r, this.cursor.c, true);
      this._agir(this.cursor.r, this.cursor.c);
    }
  }

  /* ── Ações do jogador ───────────────────────────────────────────── */
  _agir(r, c) {
    if (!this.gameActive || this.pausado) return;
    const ferramenta = this.tools.getActive()?.id;
    if (ferramenta === 'balde') this._usarBalde(r, c);
    else if (ferramenta === 'barreira') this._usarBarreira(r, c);
    else if (ferramenta === 'fertilizante') this._usarFertilizante(r, c);
    else this._usarMao(r, c);
    this._mudou();
  }

  _usarMao(r, c) {
    const cell = this.grid[r][c];
    const { x, y } = this._centro(r, c);
    const orango = this._orangoEm(r, c);

    if (orango?.perigo && this._resgatar(orango)) return;

    if (cell.state === 'burning') {
      this._apagar(cell);
      this.apagados++;
      this.score.add(PONTOS.apagar);
      this._flutuar(x, y, 'Apagado! +10', '#7fdcff');
      this.hud.anunciar('Fogo apagado.');
    } else if (cell.state === 'trash') {
      const nome = cell.residuo?.nome ?? 'resíduo';
      cell.state = 'forest';
      cell.residuo = null;
      this.recolhidos++;
      this.paraBalde++;
      this.score.add(PONTOS.recolher);
      this._flutuar(x, y, 'Resíduo recolhido! +5', '#b9f6ca');
      if (!this.movimentoReduzido) this.parts.spawnRadial(x, y, '#b9f6ca', 8, 1.5, 3, 2, 4);
      let aviso = `Resíduo recolhido: ${nome}. Menos combustível para o fogo.`;
      if (this.paraBalde >= RESIDUOS_POR_BALDE) {
        this.paraBalde = 0;
        if (this.tools.getQuantity('balde') < FERRAMENTAS[1].maxQuantity) {
          this.tools.addQuantity('balde', 1);
          this._flutuar(x, y + this.geo.texto * 1.4, '+1 balde', '#7fdcff');
          aviso += ' Ganhou mais um balde.';
        }
      }
      this.hud.anunciar(aviso);
    } else if (orango) {
      this._flutuar(x, y, 'Orangotango a salvo', '#e0f4e0');
    } else {
      this._flutuar(x, y, 'Nada aqui', 'rgba(255,255,255,0.85)');
    }
  }

  _apagar(cell) {
    cell.state = 'wet';
    cell.residuo = null;
    cell.molhadaAte = this.agora() + MOLHADA_MS;
  }

  _usarBalde(r, c) {
    const { x, y } = this._centro(r, c);
    if (!this.tools.canUse()) {
      this._flutuar(x, y, 'O balde acabou', '#ff8a80');
      this._voltarParaMao('balde');
      return;
    }
    const alvos = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (this._isValidCell(r + dr, c + dc) && this.grid[r + dr][c + dc].state === 'burning') {
          alvos.push(this.grid[r + dr][c + dc]);
        }
      }
    }
    if (!alvos.length) {
      this._flutuar(x, y, 'Sem fogo aqui', '#7fdcff');
      this.hud.anunciar('O balde só gasta onde tem fogo.');
      return;
    }
    this.tools.use();
    for (const cell of alvos) {
      this._apagar(cell);
      cell.molhadaAte += 2000;
    }
    this.apagados += alvos.length;
    this.score.add(alvos.length * PONTOS.balde);
    const frase = `Balde: ${alvos.length} ${alvos.length === 1 ? 'foco apagado' : 'focos apagados'}`;
    this._flutuar(x, y, frase, '#7fdcff');
    if (!this.movimentoReduzido) this.parts.spawnBurst(x, y, '#4dd0e1', 14, 0.1);
    this.hud.anunciar(`${frase}.`);
    this._voltarParaMao('balde');
  }

  // Barreira é chão limpo: segura o fogo, mas não é floresta e não dá ponto.
  _usarBarreira(r, c) {
    const cell = this.grid[r][c];
    const { x, y } = this._centro(r, c);
    let recusa = null;
    if (!this.tools.canUse()) recusa = 'As barreiras acabaram';
    else if (cell.state === 'burning') recusa = 'Apague o fogo primeiro';
    else if (cell.state === 'trash') recusa = 'Recolha o resíduo primeiro';
    else if (cell.state === 'firebreak') recusa = 'Já tem barreira aqui';
    else if (cell.state === 'burned') recusa = 'Aqui já queimou';
    else if (this._orangoEm(r, c)) recusa = 'Tem um orangotango aqui';
    if (recusa) {
      this._flutuar(x, y, recusa, '#ffcc80');
      this.hud.anunciar(`${recusa}.`);
      this._voltarParaMao('barreira');
      return;
    }
    this.tools.use();
    cell.state = 'firebreak';
    this._flutuar(x, y, 'Barreira pronta', '#d1c4e9');
    const resto = this.tools.getQuantity('barreira');
    this.hud.anunciar(`Barreira pronta: o fogo não passa por ela. ${resto === 1 ? 'Resta 1' : `Restam ${resto}`}.`);
    this._voltarParaMao('barreira');
  }

  _usarFertilizante(r, c) {
    const cell = this.grid[r][c];
    const { x, y } = this._centro(r, c);
    if (!this.tools.canUse()) {
      this._flutuar(x, y, 'O fertilizante acabou', '#ff8a80');
      this._voltarParaMao('fertilizante');
      return;
    }
    if (cell.state !== 'burned' && cell.state !== 'seed') {
      this._flutuar(x, y, 'Use na terra queimada', '#b9f6ca');
      this.hud.anunciar('O fertilizante vai na terra queimada.');
      return;
    }
    this.tools.use();
    if (cell.state === 'burned') {
      cell.state = 'seed';
      cell.sementeAte = this.agora() + Math.round(SEMENTE_MS * 0.4);
    } else {
      cell.sementeAte = this.agora() + 2000;
    }
    this.score.add(PONTOS.fertilizar);
    this._flutuar(x, y, 'Muda plantada', '#b9f6ca');
    this.hud.anunciar('Muda plantada. Ela vai recuperar a terra queimada ao lado.');
    this._voltarParaMao('fertilizante');
  }

  /* ── Fogo ───────────────────────────────────────────────────────── */
  _espalharFogo() {
    const def = this.waves.currentDef;
    const emChamas = [];
    this.forEachCell((cell, r, c) => { if (cell.state === 'burning') emChamas.push({ r, c }); });

    const alvos = new Map();
    for (const { r, c } of emChamas) {
      for (const { dr, dc } of ORTO) {
        const nr = r + dr, nc = c + dc;
        if (!this._isValidCell(nr, nc)) continue;
        const alvo = this.grid[nr][nc];
        if (!this._podeQueimar(alvo)) continue;
        let chance = def.espalha;
        if (alvo.state === 'trash') chance += 0.15;
        if (this.hasNeighborMatching(nr, nc, 'trash', DIRS_8)) chance += 0.10;
        if (this._aFavorDoVento(dr, dc)) chance += 0.20;
        if (Math.random() < Math.min(chance, 0.92)) alvos.set(nr * COLS + nc, { r: nr, c: nc });
      }
    }

    // O que já queimava pode virar cinza; o que pegou agora, ainda não.
    for (const { r, c } of emChamas) {
      if (Math.random() < 0.10) {
        this.grid[r][c].state = 'burned';
        this.grid[r][c].residuo = null;
      }
    }
    // Um orangotango atingido não interrompe o resto do tique.
    for (const { r, c } of alvos.values()) this._acender(r, c);
    this._mudou();
  }

  _novosFocos(quantos) {
    const candidatos = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < 4; c++) {
        const cell = this.grid[r][c];
        // Foco novo não nasce em cima de orangotango.
        if ((cell.state === 'forest' || cell.state === 'trash') && !this._alagada(cell) && !this._orangoEm(r, c)) {
          candidatos.push({ r, c });
        }
      }
    }
    for (let i = 0; i < quantos && candidatos.length; i++) {
      const { r, c } = candidatos.splice(Math.floor(Math.random() * candidatos.length), 1)[0];
      this._acender(r, c);
      const { x, y } = this._centro(r, c);
      this._flutuar(x, y, 'Foco novo!', '#ffab91');
    }
    this._mudou();
  }

  _acender(r, c) {
    const cell = this.grid[r][c];
    if (cell.state === 'trash') {
      this.queimados++;
      this._avisarResiduoNoFogo(r, c);
    } else {
      cell.residuo = null;
    }
    cell.state = 'burning';
    const orango = this._orangoEm(r, c);
    if (orango) this._orangoAtingido(orango);
  }

  // A ligação do jogo com os resíduos, dita por escrito na hora em que acontece.
  _avisarResiduoNoFogo(r, c) {
    const { x, y } = this._centro(r, c);
    this._flutuar(x, y, 'O resíduo alimentou o fogo!', '#ffcc80', true);
    const agora = this.agora();
    if (agora - this.ultimoAvisoDeResiduo > 2500) {
      this.ultimoAvisoDeResiduo = agora;
      this.hud.anunciar('O fogo pegou num resíduo largado: o resíduo alimentou o fogo.');
    }
  }

  _novoResiduo() {
    const livres = [];
    this.forEachCell((cell, r, c) => {
      if (c > 0 && cell.state === 'forest' && !this._alagada(cell)) livres.push({ r, c });
    });
    if (!livres.length) return;
    const { r, c } = sortear(livres);
    this._largarResiduo(r, c);
    this._mudou();
  }

  // Molhada volta a ser mata quando seca; alagada para de proteger; muda
  // regenera uma queimada vizinha.
  _conferirPrazos() {
    const agora = this.agora();
    let mudou = false;
    this.forEachCell((cell, r, c) => {
      if (cell.alagadaAte > 0 && cell.alagadaAte <= agora) {
        cell.alagadaAte = 0;
        mudou = true;
      }
      if (cell.state === 'wet' && cell.molhadaAte <= agora && cell.alagadaAte <= agora) {
        cell.state = 'forest';
        mudou = true;
      }
      if (cell.state === 'seed' && cell.sementeAte <= agora) {
        cell.sementeAte = agora + SEMENTE_MS;
        const queimadas = this.getNeighbors(r, c).filter((n) => n.cell.state === 'burned');
        if (queimadas.length) {
          const escolhida = sortear(queimadas);
          escolhida.cell.state = 'forest';
          this.score.add(PONTOS.regenerar);
          const { x, y } = this._centro(escolhida.r, escolhida.c);
          this._flutuar(x, y, 'A mata voltou!', '#b9f6ca');
          mudou = true;
        }
      }
    });
    if (mudou) this._mudou();
  }

  _chover() {
    const cr = Math.floor(Math.random() * ROWS);
    const cc = Math.floor(Math.random() * COLS);
    let apagados = 0;
    const ate = this.agora() + ALAGADA_MS;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (!this._isValidCell(cr + dr, cc + dc)) continue;
        const cell = this.grid[cr + dr][cc + dc];
        if (cell.state === 'burning') {
          this._apagar(cell);
          apagados++;
        }
        if (cell.state !== 'burned' && cell.state !== 'firebreak') cell.alagadaAte = ate;
      }
    }
    const { x, y } = this._centro(cr, cc);
    const texto = apagados === 1 ? 'Tempestade! 1 foco apagado'
      : apagados ? `Tempestade! ${apagados} focos apagados` : 'Tempestade!';
    this._flutuar(x, y, texto, '#7fdcff', true);
    if (!this.movimentoReduzido) this.parts.spawnBurst(x, y, '#4dd0e1', 20, 0.05);
    this.hud.anunciar(`${texto}. A área alagada segura o fogo por um tempo.`);
    this._mudou();
  }

  _virarVento() {
    this.vento = sortear(VENTOS);
    this._mostrarVento();
    const [seta, sentido] = this._setaDoVento();
    this._flutuar(this.W / 2, this.geo.oy + this.geo.texto * 1.6, `Vento ${seta}`, '#7fdcff');
    this.hud.anunciar(`O vento virou: agora sopra ${sentido}.`);
  }

  _setaDoVento() {
    const { dx, dy } = this.vento;
    const [tx, ty] = this.transposto ? [dy, dx] : [dx, dy];
    return SETA_DO_VENTO[`${tx},${ty}`];
  }

  _mostrarVento() {
    if (!this.hud) return;
    const [seta, sentido] = this._setaDoVento();
    this.hud.definir('vento', seta);
    this.raiz.dataset.vento = seta;
    this.hud.el.querySelector('[data-hud="vento"]')?.setAttribute('aria-label', `Vento ${sentido}`);
  }

  /* ── Orangotangos ───────────────────────────────────────────────── */
  _moverOrangos() {
    for (const orango of this.orangos) {
      const livres = ORTO
        .map(({ dr, dc }) => ({ r: orango.r + dr, c: orango.c + dc }))
        .filter((n) => this._isValidCell(n.r, n.c))
        .filter((n) => ['forest', 'seed', 'wet', 'trash'].includes(this.grid[n.r][n.c].state)
          && !this._orangoEm(n.r, n.c));
      if (!livres.length) continue;
      const proxima = sortear(livres);
      orango.r = proxima.r;
      orango.c = proxima.c;
    }
    this._mudou();
  }

  _orangoAtingido(orango) {
    this.orangos = this.orangos.filter((o) => o !== orango);
    const { x, y } = this._centro(orango.r, orango.c);
    this._flutuar(x, y, 'O fogo alcançou um orangotango', '#ff8a80', true);
    this.lives.lose();
    const restam = this.lives.lives;
    this.hud.anunciar(`O fogo alcançou um orangotango. ${restam === 1 ? 'Resta 1 vida' : `Restam ${restam} vidas`}.`);
    if (this.lives.isDepleted()) this._encerrar();
  }

  // Leva o orangotango para a célula segura mais longe do fogo, a até duas casas.
  _resgatar(orango) {
    const passos = [...ORTO, { dr: -2, dc: 0 }, { dr: 2, dc: 0 }, { dr: 0, dc: -2 }, { dr: 0, dc: 2 },
      { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 }];
    const fogos = [];
    this.forEachCell((cell, r, c) => { if (cell.state === 'burning') fogos.push({ r, c }); });
    const distanciaDoFogo = (r, c) => fogos.reduce((min, f) => Math.min(min, Math.abs(f.r - r) + Math.abs(f.c - c)), 99);

    const destinos = passos
      .map(({ dr, dc }) => ({ r: orango.r + dr, c: orango.c + dc }))
      .filter((n) => this._isValidCell(n.r, n.c))
      .filter((n) => ['forest', 'seed', 'wet'].includes(this.grid[n.r][n.c].state)
        && !this._orangoEm(n.r, n.c) && !this._vizinhoEmChamas(n.r, n.c))
      .sort((a, b) => distanciaDoFogo(b.r, b.c) - distanciaDoFogo(a.r, a.c));

    const { x, y } = this._centro(orango.r, orango.c);
    if (!destinos.length) {
      this._flutuar(x, y, 'Sem lugar seguro perto', '#ffcc80');
      this.hud.anunciar('Não há lugar seguro perto. Apague o fogo em volta.');
      return false;
    }
    orango.r = destinos[0].r;
    orango.c = destinos[0].c;
    orango.perigo = false;
    this.resgatados++;
    this.score.add(PONTOS.resgate);
    this._flutuar(x, y, 'Orangotango resgatado! +20', '#b9f6ca');
    this.hud.anunciar('Orangotango resgatado.');
    return true;
  }

  // O perigo é recalculado a cada mudança da grade, não só quando o
  // orangotango anda: fogo que chega acende o aviso, fogo apagado o desliga.
  _atualizarPerigo() {
    for (const orango of this.orangos) {
      const antes = orango.perigo;
      orango.perigo = this._vizinhoEmChamas(orango.r, orango.c);
      if (orango.perigo && !antes && this.gameActive) {
        const { lin, col } = this._naTela(orango.r, orango.c);
        this.hud.anunciar(`Orangotango em perigo na linha ${lin + 1}, coluna ${col + 1}.`);
      }
    }
  }

  // Depois de qualquer mudança na grade: perigo dos orangotangos, botões das
  // células e a meta no HUD.
  _mudou() {
    this._atualizarPerigo();
    this._sincronizarCelulas();
    const pct = this._florestaDePe();
    this.hud.objetivo(`Floresta de pé: ${pct}% (meta ${META}%)`);
    this.hud.progresso(pct / 100);
    this.raiz.dataset.floresta = String(pct);
    this.raiz.dataset.meta = pct >= META ? 'ok' : 'abaixo';
  }

  /* ── Laço ───────────────────────────────────────────────────────── */
  update() {
    this.parts.update();
    const parado = this.movimentoReduzido;
    for (const t of this.textos) {
      if (!parado) t.y -= 0.5;
      t.vida -= t.longo ? 1 / 150 : 1 / 90;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
  }

  _flutuar(x, y, texto, cor, longo = false) {
    if (!this.geo || !this.ctx) return;
    if (this.textos.length >= 8) this.textos.shift();
    // Dois avisos no mesmo lugar não ficam um por cima do outro: o novo sobe.
    const altura = this.geo.texto * 1.35;
    this.ctx.font = `800 ${this.geo.texto}px ${FONTE}`;
    const largura = this.ctx.measureText(texto).width;
    const caixa = (t) => ({ x: t.x - t.largura / 2, y: t.y, w: t.largura });
    const encosta = (a, b) => Math.abs(a.y - b.y) < altura && a.x < b.x + b.w && b.x < a.x + a.w;
    const novo = { x, y, largura, texto, cor, vida: 1, longo };
    for (let i = 0; i < 6 && this.textos.some((t) => encosta(caixa(t), caixa(novo))); i++) {
      novo.y -= altura;
    }
    novo.y = Math.max(novo.y, altura / 2);
    this.textos.push(novo);
  }

  _avisoCentral(texto, cor) {
    if (!this.geo) return;
    this._flutuar(this.W / 2, this.H / 2, texto, cor, true);
  }

  /* ── Desenho ────────────────────────────────────────────────────── */
  draw() {
    const ctx = this.ctx;
    if (!ctx || !this.geo) return;
    const { W, H } = this;
    const { lado, texto } = this.geo;
    const agora = this.agora();
    const t = agora / 1000;
    const parado = this.movimentoReduzido;

    ctx.fillStyle = '#0a1a0a';
    ctx.fillRect(0, 0, W, H);

    const fs = lado * 0.5;
    const emoji = (g, tamanho, x, y) => {
      const sp = emojiSprite(g, tamanho);
      ctx.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height / 2));
    };
    const risco = this.mapaDeRisco ? this._calcularRisco() : null;
    const luz = parado ? 38 : (35 + Math.sin(t * 3) * 6) | 0;
    const corDaChama = `hsl(20,90%,${luz}%)`;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.grid[r][c];
        const { x, y } = this._celulaNaTela(r, c);
        const cx = x + lado / 2, cy = y + lado / 2;

        ctx.fillStyle = cell.state === 'burning' ? corDaChama : FUNDO[cell.state];
        ctx.fillRect(x, y, lado, lado);

        if (cell.state === 'forest') {
          ctx.globalAlpha = 0.9; emoji('🌳', fs, cx, cy);
        } else if (cell.state === 'seed') {
          emoji('🌱', fs, cx, cy);
        } else if (cell.state === 'trash') {
          this._desenharResiduo(ctx, cell.residuo, cx, cy, lado * 0.62);
        } else if (cell.state === 'burning') {
          // Resíduo pegando fogo fica à vista embaixo da chama.
          if (cell.residuo) this._desenharResiduo(ctx, cell.residuo, x + lado * 0.3, y + lado * 0.72, lado * 0.38);
          emoji('🔥', fs, cx, cy - (cell.residuo ? lado * 0.08 : 0));
          if (!parado) {
            ctx.globalAlpha = 0.1 + (Math.sin(t * 9 + cell.fase * 7.3) * 0.5 + 0.5) * 0.08;
            ctx.fillStyle = '#ff6b00';
            ctx.fillRect(x, y, lado, lado);
          }
        } else if (cell.state === 'burned') {
          ctx.globalAlpha = 0.45; emoji('🪨', fs * 0.8, cx, cy);
        } else if (cell.state === 'wet') {
          ctx.globalAlpha = 0.75; emoji('🌳', fs * 0.9, cx, cy);
          ctx.globalAlpha = 1; emoji('💧', fs * 0.5, x + lado * 0.76, y + lado * 0.26);
        } else if (cell.state === 'firebreak') {
          emoji('🧱', fs * 0.9, cx, cy);
          ctx.strokeStyle = '#b39ddb'; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
          ctx.strokeRect(x + 3, y + 3, lado - 6, lado - 6);
        }
        ctx.globalAlpha = 1;

        if (cell.alagadaAte > agora) {
          ctx.fillStyle = 'rgba(66, 165, 245, 0.32)';
          ctx.fillRect(x, y, lado, lado);
          emoji('🌊', fs * 0.45, x + lado * 0.22, y + lado * 0.24);
        }

        if (risco && risco[r][c] > 0) {
          ctx.globalAlpha = Math.min(0.55, risco[r][c] * 0.18);
          ctx.fillStyle = '#ff2200';
          ctx.fillRect(x, y, lado, lado);
          ctx.globalAlpha = 1;
        }
      }
    }

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const { x, y } = this._celulaNaTela(r, c);
        ctx.strokeRect(x + 0.5, y + 0.5, lado - 1, lado - 1);
      }
    }

    this._desenharOrangos(ctx, fs, t, parado);
    this._desenharAlvoDoBalde(ctx);
    this._desenharFaixas(ctx, texto, t, parado);
    this.parts.draw(ctx);
    this._desenharTextos(ctx, texto);
  }

  _desenharResiduo(ctx, residuo, cx, cy, tamanho) {
    const img = residuo && this.recursos?.imagem(sprite(residuo.src));
    if (img) {
      ctx.drawImage(img, cx - tamanho / 2, cy - tamanho / 2, tamanho, tamanho);
      return;
    }
    const sp = emojiSprite('🥤', tamanho * 0.7);
    ctx.drawImage(sp, Math.round(cx - sp.width / 2), Math.round(cy - sp.height / 2));
  }

  _desenharOrangos(ctx, fs, t, parado) {
    const { lado } = this.geo;
    for (const orango of this.orangos) {
      const { x, y } = this._celulaNaTela(orango.r, orango.c);
      ctx.globalAlpha = orango.perigo && !parado && Math.sin(t * 8) < 0 ? 0.55 : 1;
      const sp = emojiSprite('🦧', fs * 0.72);
      ctx.drawImage(sp, Math.round(x + lado * 0.68 - sp.width / 2), Math.round(y + lado * 0.3 - sp.height / 2));
      ctx.globalAlpha = 1;
      if (!orango.perigo) continue;
      // Perigo não depende só da cor: contorno grosso e um "!" no canto.
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2.5, y + 2.5, lado - 5, lado - 5);
      const raio = Math.max(9, lado * 0.15);
      ctx.fillStyle = '#ff5252';
      ctx.beginPath();
      ctx.arc(x + raio + 4, y + raio + 4, raio, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(12, Math.round(raio * 1.5))}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', x + raio + 4, y + raio + 5);
    }
  }

  _desenharAlvoDoBalde(ctx) {
    if (!this.emFoco || this.tools.getActive()?.id !== 'balde') return;
    const { r, c } = this.emFoco;
    ctx.save();
    ctx.strokeStyle = '#7fdcff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!this._isValidCell(r + dr, c + dc)) continue;
        const cel = this._celulaNaTela(r + dr, c + dc);
        ctx.strokeRect(cel.x + 3, cel.y + 3, cel.lado - 6, cel.lado - 6);
      }
    }
    ctx.restore();
  }

  _desenharFaixas(ctx, texto, t, parado) {
    const { W } = this;
    const faixa = (frase, cor, y) => {
      ctx.save();
      ctx.font = `700 ${texto}px ${FONTE}`;
      const largura = Math.min(W - 8, ctx.measureText(frase).width + 24);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.beginPath();
      ctx.roundRect((W - largura) / 2, y, largura, texto + 12, 8);
      ctx.fill();
      ctx.fillStyle = cor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(frase, W / 2, y + (texto + 12) / 2, W - 16);
      ctx.restore();
    };
    let y = this.geo.oy + 6;
    if (this.waves.isInBreak && this.gameActive) {
      faixa(`Trégua: próxima onda em ${this.waves.breakSecondsLeft} s`, '#b9f6ca', y);
      y += texto + 18;
    }
    if (this.tempestade) {
      ctx.save();
      ctx.globalAlpha = parado ? 0.7 : 0.5 + Math.sin(t * 8) * 0.25;
      ctx.fillStyle = '#ffd600';
      ctx.fillRect(0, 0, W, 4);
      ctx.fillRect(0, this.H - 4, W, 4);
      ctx.restore();
      faixa('Tempestade chegando!', '#ffd600', y);
      y += texto + 18;
    }
    if (this.mapaDeRisco) faixa('Mapa de risco ligado (H)', '#ffab91', y);
  }

  _desenharTextos(ctx, tamanho) {
    const { W } = this;
    ctx.save();
    ctx.font = `800 ${tamanho}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.textos) {
      // O texto não sai pela borda: perto dela, ele desliza para dentro.
      const meia = Math.min(W / 2 - 4, ctx.measureText(t.texto).width / 2);
      const x = Math.min(Math.max(t.x, meia + 4), W - meia - 4);
      ctx.globalAlpha = Math.min(1, t.vida * 2);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(t.texto, x, t.y, W - 8);
      ctx.fillStyle = t.cor;
      ctx.fillText(t.texto, x, t.y, W - 8);
    }
    ctx.restore();
  }

  // Risco de cada célula pegar fogo no próximo tique (tecla H).
  _calcularRisco() {
    const mapa = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.grid[r][c];
        if (!this._podeQueimar(cell)) continue;
        let risco = 0;
        for (const { dr, dc } of ORTO) {
          // O fogo viria de (r - dr, c - dc), andando na direção (dr, dc).
          const nr = r - dr, nc = c - dc;
          if (!this._isValidCell(nr, nc) || this.grid[nr][nc].state !== 'burning') continue;
          risco += 2;
          if (this._aFavorDoVento(dr, dc)) risco += 1.5;
        }
        if (cell.state === 'trash') risco *= 1.5;
        mapa[r][c] = risco;
      }
    }
    return mapa;
  }

  /* ── Fim de partida ─────────────────────────────────────────────── */
  endGame() { this._encerrar(); }

  _encerrar() {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.timer.stop();
    this.waves.stop();
    this.events.stop();
    this._clearAllTimers();
    this.stopLoop();
    this.tempestade = false;
    this.raiz.dataset.estado = 'fim';
    this._mudou();
    this.draw();

    const pct      = this._florestaDePe();
    const semVidas = this.lives.isDepleted();
    const venceu   = !semVidas && pct >= META;
    this.score.add(Math.round(pct * 1.5));
    const pontos   = this.score.score;
    const recorde  = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);

    this.finishGame(venceu, pontos, {
      titulo: venceu ? 'Floresta de pé!'
        : semVidas ? 'O fogo alcançou os orangotangos.' : `Só ${pct}% da floresta ficou de pé.`,
      numeros: [
        ['Floresta de pé', `${pct}%`],
        ['Resíduos recolhidos', this.recolhidos],
        ['Orangotangos a salvo', `${this.orangos.length} de ${ORANGOTANGOS}`],
        ['Pontos', pontos],
      ],
      consequencia: this._consequencia(pct),
      recorde,
    });
  }

  // O que as escolhas desta partida significaram, em uma ou duas frases.
  _consequencia(pct) {
    const frases = [];
    if (this.recolhidos > 0) {
      frases.push(this.recolhidos === 1
        ? 'Você recolheu 1 resíduo antes de o fogo chegar nele.'
        : `Você recolheu ${this.recolhidos} resíduos antes de o fogo chegar neles.`);
    }
    if (this.queimados > 0) {
      frases.push(this.queimados === 1
        ? '1 resíduo ficou na mata e virou combustível para o fogo.'
        : `${this.queimados} resíduos ficaram na mata e viraram combustível para o fogo.`);
    }
    if (!frases.length) frases.push(`A floresta terminou com ${pct}% de pé.`);
    return frases.join(' ');
  }
}
