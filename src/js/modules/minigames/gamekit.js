/**
 * gamekit.js: Infraestrutura compartilhada pelos minigames do Ecoverse.
 *
 * Hierarquia de classes:
 *   EventEmitter
 *   PersistenceStore
 *   LivesSystem       extends EventEmitter
 *   ComboSystem       extends EventEmitter
 *   ScoreSystem       extends EventEmitter
 *   ParticleSystem
 *   GameTimer         extends EventEmitter
 *   MinigameBase      [ABSTRATA]
 *   CanvasMinigame    [ABSTRATA] extends MinigameBase
 *   GridCanvasGame    [ABSTRATA] extends CanvasMinigame
 *   PowerUpSystem, EventScheduler, WaveSystem, ToolSystem  extends EventEmitter
 *   EcosystemMeter
 *
 * O HUD, a abertura, a pausa e a tela de resultado são do shell (pasta
 * shell/), e a entrada de teclado e toque é tratada em cada jogo.
 *
 * Uso: importar as classes necessárias a partir da pasta de cada dev
 *   import { ScoreSystem, ComboSystem, CanvasMinigame, ... } from '../gamekit.js';
 */

import { criarRelogio, relogioLivre } from './shell/relogio.js';

/** Passo fixo da lógica dos jogos em canvas: 60 atualizações por segundo. */
const PASSO_MS = 1000 / 60;
/** Teto de atualizações por quadro. Acima disso o aparelho não dá conta, e o
 *  jogo prefere andar mais devagar a travar tentando alcançar o tempo. */
const PASSOS_POR_QUADRO = 5;

/* ═══════════════════════════════════════════════════════════════════════════
   emojiSprite: cache de OffscreenCanvas para renderização rápida de emoji.
   Usar ctx.drawImage(emojiSprite(glyph, size), x - size, y - size) em vez de
   ctx.fillText() poupa o parse do glyph Unicode a cada frame.
   ═══════════════════════════════════════════════════════════════════════════ */
const _emojiSpriteCache = new Map();

/**
 * Retorna um OffscreenCanvas (2× o tamanho do emoji) com o glyph pré-renderizado.
 * O canvas resultante tem dimensões (size*2) × (size*2); o emoji fica centralizado.
 * Cache por (glyph, size arredondado), cada combinação é criada uma única vez.
 *
 * @param {string} glyph  Emoji ou caractere Unicode
 * @param {number} size   Tamanho da fonte em px (será arredondado)
 * @returns {OffscreenCanvas}
 */
export function emojiSprite(glyph, size) {
  size = Math.round(size);
  const key = `${glyph}:${size}`;
  let oc = _emojiSpriteCache.get(key);
  if (oc) return oc;
  const dim = size * 2;
  // Safari antes do 16.4 não tem OffscreenCanvas; um canvas comum serve igual.
  oc = typeof OffscreenCanvas === 'undefined'
    ? Object.assign(document.createElement('canvas'), { width: dim, height: dim })
    : new OffscreenCanvas(dim, dim);
  const c = oc.getContext('2d');
  c.font          = `${size}px serif`;
  c.textAlign     = 'center';
  c.textBaseline  = 'middle';
  c.fillText(glyph, dim / 2, dim / 2);
  _emojiSpriteCache.set(key, oc);
  return oc;
}

/* ═══════════════════════════════════════════════════════════════════════════
   EventEmitter: base de eventos para classes que emitem notificações
   ═══════════════════════════════════════════════════════════════════════════ */
export class EventEmitter {
  constructor() {
    /** @type {Record<string, Function[]>} */
    this._listeners = {};
  }

  /**
   * Registra um listener para o evento.
   * @param {string} event
   * @param {Function} fn
   * @returns {this}  fluent API
   */
  on(event, fn) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(fn);
    return this;
  }

  /**
   * Remove um listener previamente registrado.
   * @param {string} event
   * @param {Function} fn
   */
  off(event, fn) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter(f => f !== fn);
  }

  /**
   * Remove todos os listeners de um evento (ou de todos os eventos).
   * @param {string} [event]
   */
  offAll(event) {
    if (event) delete this._listeners[event];
    else this._listeners = {};
  }

  /**
   * Dispara um evento para todos os listeners registrados.
   * @protected
   */
  _emit(event, ...args) {
    (this._listeners[event] || []).forEach(fn => fn(...args));
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   PersistenceStore: wrapper tipado para localStorage com namespace
   ═══════════════════════════════════════════════════════════════════════════ */
export class PersistenceStore {
  /**
   * @param {string} namespace  prefixo adicionado a todas as chaves (ex: 'm3')
   */
  constructor(namespace = '') {
    this._prefix = namespace ? `${namespace}_` : '';
  }

  /** @private */
  _key(k) { return `${this._prefix}${k}`; }

  /**
   * Lê um inteiro. Retorna `fallback` se ausente ou inválido.
   * @param {string} key
   * @param {number} [fallback=0]
   */
  getInt(key, fallback = 0) {
    const raw = localStorage.getItem(this._key(key));
    const n = parseInt(raw);
    return (raw !== null && !isNaN(n)) ? n : fallback;
  }

  /**
   * Lê um booleano (armazenado como string 'true'/'false').
   * @param {string} key
   * @param {boolean} [fallback=false]
   */
  getBool(key, fallback = false) {
    const raw = localStorage.getItem(this._key(key));
    return raw === null ? fallback : raw === 'true';
  }

  /**
   * Salva um inteiro.
   * @param {string} key
   * @param {number} value
   */
  setInt(key, value) {
    localStorage.setItem(this._key(key), String(Math.floor(value)));
  }

  /**
   * Salva um booleano.
   * @param {string} key
   * @param {boolean} value
   */
  setBool(key, value) {
    localStorage.setItem(this._key(key), value ? 'true' : 'false');
  }

  /** Remove uma chave do store. */
  remove(key) {
    localStorage.removeItem(this._key(key));
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   LivesSystem: gerencia vidas/corações com eventos e sincronização com HUD
   Eventos: 'changed'(lives, prev) | 'depleted'()
   ═══════════════════════════════════════════════════════════════════════════ */
export class LivesSystem extends EventEmitter {
  /**
   * @param {number} [maxLives=5]
   * @param {{ set: Function }|null} [hud=null]  quem mostra o valor, se houver
   * @param {string} [hudKey='hearts']
   */
  constructor(maxLives = 5, hud = null, hudKey = 'hearts') {
    super();
    this.maxLives = maxLives;
    this.lives = maxLives;
    this._hud = hud;
    this._hudKey = hudKey;
  }

  /**
   * Remove `count` vidas. Emite 'changed' e, se chegar a zero, 'depleted'.
   * @param {number} [count=1]
   * @returns {boolean}  true se não restam vidas
   */
  lose(count = 1) {
    const prev = this.lives;
    this.lives = Math.max(0, this.lives - count);
    this._syncHUD();
    this._emit('changed', this.lives, prev);
    if (this.lives <= 0) this._emit('depleted');
    return this.lives <= 0;
  }

  /**
   * Restaura `count` vidas, respeitando o máximo.
   * @param {number} [count=1]
   */
  restore(count = 1) {
    this.lives = Math.min(this.maxLives, this.lives + count);
    this._syncHUD();
  }

  /** Restaura todas as vidas ao máximo. */
  reset() {
    this.lives = this.maxLives;
    this._syncHUD();
  }

  /** @returns {boolean} */
  isDepleted() { return this.lives <= 0; }

  /**
   * Retorna a string de emojis representando o estado atual das vidas.
   * @param {string} [filled='❤️']
   * @param {string} [empty='🖤']
   */
  toEmojiString(filled = '❤️', empty = '🖤') {
    return filled.repeat(this.lives) + empty.repeat(this.maxLives - this.lives);
  }

  /** @private */
  _syncHUD() {
    this._hud?.renderHearts(this._hudKey, this.lives, this.maxLives);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   ComboSystem: rastreia acertos consecutivos com multiplicador configurável
   por limiares, decaimento por frames e eventos de mudança de tier.
   Eventos: 'increment'(combo, multiplier) | 'broken'(prevCombo) | 'tierChange'(newMult, prevMult)
   ═══════════════════════════════════════════════════════════════════════════ */
export class ComboSystem extends EventEmitter {
  /**
   * @param {Array<{min: number, multiplier: number}>} tiers
   *   Limiares para multiplicador, ordenados do maior para o menor.
   *   Padrão compatível com Modulo3: x1 base, x2 a partir de 3, x3 a partir de 6.
   * @param {number} [decayFrames=180]
   *   Frames até o combo ser zerado por inatividade (0 = sem decaimento).
   */
  constructor(
    tiers = [
      { min: 6, multiplier: 3 },
      { min: 3, multiplier: 2 },
      { min: 0, multiplier: 1 },
    ],
    decayFrames = 180,
  ) {
    super();
    this._tiers = tiers.slice().sort((a, b) => b.min - a.min);
    this.decayFrames = decayFrames;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
  }

  /**
   * Registra um acerto, incrementa o combo e reseta o timer de decaimento.
   * Emite 'increment' e, quando o multiplicador muda, 'tierChange'.
   */
  increment() {
    const prevMult = this.getMultiplier();
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.decayFrames > 0) this.comboTimer = this.decayFrames;
    const newMult = this.getMultiplier();
    this._emit('increment', this.combo, newMult);
    if (newMult !== prevMult) this._emit('tierChange', newMult, prevMult);
  }

  /**
   * Quebra o combo mid-game (erro do jogador).
   * Zera combo e timer, mantém maxCombo. Emite 'broken'.
   */
  breakCombo() {
    const prev = this.combo;
    this.combo = 0;
    this.comboTimer = 0;
    if (prev > 0) this._emit('broken', prev);
  }

  /**
   * Avança o timer de decaimento em 1 frame.
   * Deve ser chamado uma vez por frame no loop de update.
   */
  tick() {
    if (this.decayFrames <= 0 || this.comboTimer <= 0) return;
    this.comboTimer--;
    if (this.comboTimer === 0 && this.combo > 0) this.breakCombo();
  }

  /**
   * Retorna o multiplicador correspondente ao combo atual.
   * @returns {number}
   */
  getMultiplier() {
    for (const tier of this._tiers)
      if (this.combo >= tier.min) return tier.multiplier;
    return 1;
  }

  /** @returns {boolean}  true se o combo está ativo (≥ 2) */
  isActive() { return this.combo >= 2; }

  /**
   * Progresso do timer de decaimento normalizado (0–1).
   * 1 = timer cheio, 0 = prestes a expirar.
   */
  getTimerProgress() {
    if (this.decayFrames <= 0 || this.comboTimer <= 0) return 0;
    return this.comboTimer / this.decayFrames;
  }

  /** Reset completo, usado no reinício do jogo. */
  reset() {
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   ScoreSystem: pontuação com suporte a multiplicador de combo,
   subtração com piso em 0 e persistência automática do recorde.
   Eventos: 'changed'(score, delta) | 'record'(score)
   ═══════════════════════════════════════════════════════════════════════════ */
export class ScoreSystem extends EventEmitter {
  /**
   * @param {PersistenceStore} store
   * @param {string} [scoreKey='best_score']
   * @param {ComboSystem|null} [combo=null]
   *   Se fornecido, add() pode aplicar o multiplicador automaticamente.
   */
  constructor(store, scoreKey = 'best_score', combo = null) {
    super();
    this._store = store;
    this._scoreKey = scoreKey;
    this._combo = combo;
    this.score = 0;
    this.bestScore = store.getInt(scoreKey, 0);
  }

  /**
   * Adiciona pontos, opcionalmente multiplicados pelo combo atual.
   * @param {number} base  pontos base
   * @param {boolean} [applyCombo=false]
   * @returns {number}  pontos efetivamente adicionados
   */
  add(base, applyCombo = false) {
    const mult = (applyCombo && this._combo) ? this._combo.getMultiplier() : 1;
    const pts = base * mult;
    this.score += pts;
    this._emit('changed', this.score, pts);
    return pts;
  }

  /**
   * Subtrai pontos com piso em 0.
   * @param {number} amount
   * @returns {number}  valor efetivamente subtraído
   */
  subtract(amount) {
    const actual = Math.min(amount, this.score);
    this.score = Math.max(0, this.score - amount);
    this._emit('changed', this.score, -actual);
    return actual;
  }

  /** @returns {boolean}  true se o score atual supera o recorde salvo */
  isNewRecord() { return this.score > this.bestScore; }

  /**
   * Persiste o recorde se o score atual for maior.
   * @returns {boolean}  true se um novo recorde foi salvo
   */
  saveRecord() {
    if (!this.isNewRecord()) return false;
    this.bestScore = this.score;
    this._store.setInt(this._scoreKey, this.score);
    this._emit('record', this.score);
    return true;
  }

  /** Reset do score para reinício, não altera o recorde. */
  reset() {
    this.score = 0;
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   ParticleSystem: gerencia partículas de efeito e textos flutuantes.
   Suporta bursts radiais, bursts com gravidade e mensagens de pontuação.
   ═══════════════════════════════════════════════════════════════════════════ */
export class ParticleSystem {
  /**
   * @param {number} [particleFadeRate=0.04]  alpha decrementado por frame nas partículas
   * @param {number} [textFadeRate=0.022]      alpha decrementado por frame nos textos flutuantes
   * @param {number} [maxParticles=80]         limite global de partículas simultâneas
   */
  constructor(particleFadeRate = 0.04, textFadeRate = 0.022, maxParticles = 80) {
    this._particleFadeRate = particleFadeRate;
    this._textFadeRate     = textFadeRate;
    this._maxParticles     = maxParticles;
    /** @type {Float32Array} pool fixo: [x, y, vx, vy, alpha, r, gravity] × maxParticles */
    this._pool      = new Float32Array(maxParticles * 7);
    this._colors    = new Array(maxParticles);
    this._active    = new Uint8Array(maxParticles);
    this._count     = 0;
    /** @type {Array<{x,y,vy,text,color,alpha,size}>} */
    this._floatingTexts = [];
    // Free list para alocação O(1) em vez de scan linear O(N)
    this._freeList  = [];
    for (let i = maxParticles - 1; i >= 0; i--) this._freeList.push(i);
  }

  /* ── Alocação de slot no pool ────────────── */

  _alloc(x, y, vx, vy, color, r, gravity) {
    if (this._freeList.length === 0) return; // pool cheio, descarta
    const i    = this._freeList.pop();
    const base = i * 7;
    this._pool[base]     = x;
    this._pool[base + 1] = y;
    this._pool[base + 2] = vx;
    this._pool[base + 3] = vy;
    this._pool[base + 4] = 1;
    this._pool[base + 5] = r;
    this._pool[base + 6] = gravity;
    this._colors[i]  = color;
    this._active[i]  = 1;
    this._count++;
  }

  /* ── Emissores ───────────────────────────── */

  /**
   * Burst radial uniforme (ex.: coleta de resíduos).
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} [count=8]
   * @param {number} [speedMin=2]
   * @param {number} [speedMax=4]
   * @param {number} [rMin=3]
   * @param {number} [rMax=6]
   */
  spawnRadial(x, y, color, count = 8, speedMin = 2, speedMax = 4, rMin = 3, rMax = 6) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this._alloc(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
        color, rMin + Math.random() * (rMax - rMin), 0);
    }
  }

  /**
   * Burst com gravidade (ex: respingo de balde de água).
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} [count=14]
   * @param {number} [gravity=0.1]
   */
  spawnBurst(x, y, color, count = 14, gravity = 0.1) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 / count) * i;
      this._alloc(x, y,
        Math.cos(a) * (2 + Math.random() * 2),
        Math.sin(a) * (2 + Math.random() * 2),
        color, 3 + Math.random() * 3, gravity);
    }
  }

  /**
   * Texto flutuante de pontuação ou mensagem.
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   * @param {number} [size=13]
   * @param {number} [vy=-1.5]
   */
  spawnFloat(x, y, text, color, size = 13, vy = -1.5) {
    // Descarta o mais antigo quando cheio para evitar acúmulo
    if (this._floatingTexts.length >= 10) this._floatingTexts.shift();
    this._floatingTexts.push({ x, y, vy, text, color, alpha: 1, size });
  }

  /* ── Update & Draw ───────────────────────── */

  /**
   * Atualiza física de partículas e fade de textos.
   * Deve ser chamado uma vez por frame.
   */
  update() {
    const pool  = this._pool;
    const rate  = this._particleFadeRate;
    for (let i = 0; i < this._maxParticles; i++) {
      if (!this._active[i]) continue;
      const base = i * 7;
      pool[base]     += pool[base + 2];
      pool[base + 1] += pool[base + 3];
      pool[base + 3] += pool[base + 6];
      pool[base + 4] -= rate;
      if (pool[base + 4] <= 0) {
        this._active[i] = 0;
        this._count--;
        this._freeList.push(i); // devolve slot para reutilização O(1)
      }
    }

    const texts    = this._floatingTexts;
    const textRate = this._textFadeRate;
    let hasExpired = false;
    for (let i = 0; i < texts.length; i++) {
      texts[i].y     += texts[i].vy;
      texts[i].alpha -= textRate;
      if (texts[i].alpha <= 0) hasExpired = true;
    }
    // Remoção in-place sem criar novo array (evita GC)
    if (hasExpired) {
      let w = 0;
      for (let i = 0; i < texts.length; i++) {
        if (texts[i].alpha > 0) texts[w++] = texts[i];
      }
      texts.length = w;
    }
  }

  /**
   * Renderiza partículas e textos flutuantes no contexto fornecido.
   * Partículas são desenhadas como fillRect (muito mais rápido que arc+fill).
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    if (this._count > 0) {
      const pool = this._pool;
      ctx.save();
      // Agrupa por cor para minimizar mudanças de fillStyle
      let lastColor = null;
      // Ordenar por cor seria O(n log n); com N≤80 uma passagem direta é suficiente
      for (let i = 0; i < this._maxParticles; i++) {
        if (!this._active[i]) continue;
        const base = i * 7;
        const col  = this._colors[i];
        if (col !== lastColor) { ctx.fillStyle = col; lastColor = col; }
        ctx.globalAlpha = pool[base + 4];
        const r = pool[base + 5];
        // fillRect é ~3× mais rápido que beginPath+arc+fill
        ctx.fillRect(
          Math.round(pool[base]     - r),
          Math.round(pool[base + 1] - r),
          Math.round(r * 2),
          Math.round(r * 2),
        );
      }
      ctx.restore();
    }

    if (this._floatingTexts.length) {
      ctx.save();
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this._floatingTexts) {
        ctx.globalAlpha = ft.alpha;
        ctx.fillStyle   = ft.color;
        ctx.font        = `bold ${ft.size}px "Outfit", system-ui, sans-serif`;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }
  }

  /** Remove todas as partículas e textos ativos (ex: reinício). */
  clear() {
    this._active.fill(0);
    this._count         = 0;
    this._floatingTexts = [];
    // Reconstrói free list
    this._freeList = [];
    for (let i = this._maxParticles - 1; i >= 0; i--) this._freeList.push(i);
  }

  /** Número de partículas ativas. */
  get particleCount() { return this._count; }

  /** Número de textos flutuantes ativos. */
  get textCount() { return this._floatingTexts.length; }
}


/* ═══════════════════════════════════════════════════════════════════════════
   GameTimer: contador regressivo com rampa de dificuldade e sync com HUD.
   Eventos: 'tick'(timeLeft, difficulty) | 'expired'()
   ═══════════════════════════════════════════════════════════════════════════ */
export class GameTimer extends EventEmitter {
  /**
   * @param {number} totalSeconds
   * @param {{ set: Function }|null} [hud=null]  quem mostra o valor, se houver
   * @param {string} [hudKey='timer']
   */
  constructor(totalSeconds, hud = null, hudKey = 'timer') {
    super();
    this.totalSeconds = totalSeconds;
    this.timeLeft     = totalSeconds;
    this._hud         = hud;
    this._hudKey      = hudKey;
    this._relogio     = relogioLivre;
    this._tarefa      = null;
    this._paused      = false;
    this._ultimo      = 0;
    this._sobra       = 0;
  }

  /** O jogo entrega o relógio da partida (MinigameBase._own faz isso). */
  usarRelogio(relogio) { this._relogio = relogio; }

  /** Inicia o contador. Reinicia se já estiver rodando. */
  start() {
    this.stop();
    this._ultimo = this._relogio.agora();
    this._sobra  = 0;
    // Confere quatro vezes por segundo e desconta o tempo que passou de
    // verdade no relógio da partida, que para na pausa. timeLeft continua
    // sendo a fonte de verdade: um jogo pode somar segundos a ele.
    this._tarefa = this._relogio.aCada(() => this._conferir(), 250);
  }

  /** @private */
  _conferir() {
    const agora = this._relogio.agora();
    if (!this._paused) this._sobra += agora - this._ultimo;
    this._ultimo = agora;
    while (this._sobra >= 1000 && this._tarefa !== null) {
      this._sobra -= 1000;
      this.timeLeft--;
      this._syncHUD();
      this._emit('tick', this.timeLeft, this.getDifficulty());
      if (this.timeLeft <= 0) {
        this.stop();
        this._emit('expired');
      }
    }
  }

  /** Para e descarta a contagem. */
  stop() {
    if (this._tarefa !== null) {
      this._relogio.cancelar(this._tarefa);
      this._tarefa = null;
    }
  }

  pause()  { this._paused = true;  }
  resume() { this._paused = false; }

  /**
   * Reinicia o timer (sem iniciar automaticamente).
   * @param {number|null} [newTotal]  novo tempo total (mantém o original se null)
   */
  reset(newTotal = null) {
    this.stop();
    if (newTotal !== null) this.totalSeconds = newTotal;
    this.timeLeft = this.totalSeconds;
    this._paused  = false;
    this._syncHUD();
  }

  /**
   * Dificuldade normalizada: 0 no início, 1 no fim.
   * @returns {number}
   */
  getDifficulty() {
    return 1 - (this.timeLeft / this.totalSeconds);
  }

  /**
   * Multiplicador de velocidade: 1 no início, (1 + scale) no fim.
   * Compatível com o padrão speedMultiplier do Modulo3.
   * @param {number} [scale=1.2]
   */
  getSpeedMultiplier(scale = 1.2) {
    return 1 + this.getDifficulty() * scale;
  }

  /** @returns {boolean} */
  get isRunning() { return this._tarefa !== null; }

  /** Segundos decorridos desde o início. */
  get elapsed() { return this.totalSeconds - this.timeLeft; }

  /** @private */
  _syncHUD() {
    this._hud?.setText(this._hudKey, this.timeLeft);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   MinigameBase: classe BASE ABSTRATA para todos os minigames Ecoverse.
   Gerencia o ciclo de vida, timers controlados e o callback de resultado.
   ═══════════════════════════════════════════════════════════════════════════ */
export class MinigameBase {
  /**
   * @param {HTMLElement} containerElement
   * @param {Function} onGameEnd  callback({ success: boolean, finalScore: number, perfect: boolean })
   * @param {Object} [options]
   * @param {boolean} [options.replay=false]
   */
  constructor(containerElement, onGameEnd, options = {}) {
    if (new.target === MinigameBase) {
      throw new TypeError('MinigameBase é abstrata e não pode ser instanciada diretamente.');
    }
    this.container  = containerElement;
    this.onGameEnd  = onGameEnd;
    this.gameActive = false;
    this.isReplay   = options.replay === true;

    /** Relógio da partida: para na pausa, e os timers da base contam por ele. */
    this.relogio = criarRelogio();
    /** Recursos já carregados pelo shell (imagens decodificadas etc.). */
    this.recursos = options.recursos ?? null;
    /** @private */
    this._pausado = false;

    // Rastreamento de timers para limpeza centralizada
    /** @private @type {Set<number>} */
    this._intervals = new Set();
    /** @private @type {Set<number>} */
    this._timeouts  = new Set();
    /** @private @type {Set<{stop?: Function, dispose?: Function}>} */
    this._owned     = new Set();
    /** @private */
    this._listenersAbort = new AbortController();
  }

  /* ── Interface abstrata ───────────────────── */

  /**
   * Inicializa o DOM e inicia o jogo. Deve ser implementado pela subclasse.
   * @abstract
   */
  start() {
    throw new Error(`${this.constructor.name} deve implementar start()`);
  }

  /**
   * Encerra o jogo e exibe o resultado. Deve ser implementado pela subclasse.
   * @abstract
   */
  endGame() {
    throw new Error(`${this.constructor.name} deve implementar endGame()`);
  }

  /* ── Gerenciamento de timers ──────────────── */

  /**
   * Cria um setInterval rastreado, limpo automaticamente por _clearAllTimers().
   * @param {Function} fn
   * @param {number} delay
   * @returns {number}  ID do interval
   */
  _setInterval(fn, delay) {
    const id = this.relogio.aCada(fn, delay);
    this._intervals.add(id);
    return id;
  }

  /**
   * Cancela um interval rastreado.
   * @param {number} id
   */
  _clearInterval(id) {
    this.relogio.cancelar(id);
    this._intervals.delete(id);
  }

  /**
   * Cria um setTimeout rastreado, limpo automaticamente por _clearAllTimers().
   * @param {Function} fn
   * @param {number} delay
   * @returns {number}  ID do timeout
   */
  _setTimeout(fn, delay) {
    const id = this.relogio.depois(() => {
      this._timeouts.delete(id);
      fn();
    }, delay);
    this._timeouts.add(id);
    return id;
  }

  /**
   * Cancela um timeout rastreado.
   * @param {number} id
   */
  _clearTimeout(id) {
    this.relogio.cancelar(id);
    this._timeouts.delete(id);
  }

  /**
   * Cancela todos os intervals e timeouts rastreados.
   * Deve ser chamado em endGame() antes de limpar o estado.
   */
  _clearAllTimers() {
    this._intervals.forEach(id => this.relogio.cancelar(id));
    this._timeouts.forEach(id => this.relogio.cancelar(id));
    this._intervals.clear();
    this._timeouts.clear();
  }

  /* ── Recursos com ciclo de vida ───────────── */

  /**
   * Registra um recurso que precisa ser desligado quando o jogo é destruído:
   * GameTimer, WaveSystem e EventScheduler (têm stop()) ou qualquer objeto
   * com dispose(). Devolve o próprio recurso para encadear na atribuição:
   *   this.timer = this._own(new GameTimer(60, this.hud));
   * @template T
   * @param {T} resource
   * @returns {T}
   */
  _own(resource) {
    resource.usarRelogio?.(this.relogio);
    this._owned.add(resource);
    return resource;
  }

  /** Milissegundos de jogo. Use no lugar de Date.now() para prazos da partida. */
  agora() { return this.relogio.agora(); }

  /* ── Pausa ────────────────────────────────── */

  /**
   * Congela a partida: o relógio para, e com ele os timers da base e os
   * sistemas registrados com _own(). Quem chama é o shell, pelo botão de
   * pausa ou quando a aba fica escondida.
   */
  pause() {
    if (this._pausado) return;
    this._pausado = true;
    this.relogio.pausar();
  }

  /** Retoma de onde parou. */
  resume() {
    if (!this._pausado) return;
    this._pausado = false;
    this.relogio.retomar();
  }

  /** @returns {boolean} */
  get pausado() { return this._pausado; }

  /**
   * Quem pediu menos movimento no sistema joga sem tremores, giros e piscadas.
   * O jogo continua o mesmo; só os efeitos de enfeite saem.
   * @returns {boolean}
   */
  get movimentoReduzido() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * addEventListener que é removido sozinho no destroy(). Use para qualquer
   * listener fora do container do jogo (window, document), que sobreviveria
   * ao descarte do DOM do minigame.
   * @param {EventTarget} target
   * @param {string} type
   * @param {Function} handler
   * @param {AddEventListenerOptions} [options]
   */
  _listen(target, type, handler, options = {}) {
    target.addEventListener(type, handler, { ...options, signal: this._listenersAbort.signal });
  }

  /**
   * Interrompe o jogo e solta tudo que ficou agendado.
   *
   * Quem chama é o shell, quando o jogador sai pelo botão Voltar ou pelo Esc.
   * Esse caminho não passa pelo endGame() do minigame, então sem isso os
   * timers, os sistemas registrados com _own() e os listeners registrados
   * com _listen() continuariam vivos mexendo num DOM que já foi limpo.
   */
  destroy() {
    this.gameActive = false;
    this._clearAllTimers();
    for (const resource of this._owned) {
      resource.stop?.();
      resource.dispose?.();
    }
    this._owned.clear();
    this._listenersAbort.abort();
    this.relogio.limpar();
  }

  /* ── Resultado ────────────────────────────── */

  /**
   * Reporta o resultado do jogo ao orquestrador externo.
   *
   * "Perfeito" é vencer sem perder nenhuma vida. O critério sai do próprio
   * LivesSystem do jogo, então cada minigame define a exigência pela
   * dificuldade que já escolheu, sem número arbitrado de fora. Minigame que
   * não usa LivesSystem nunca marca perfeito, e isso é proposital: melhor
   * não marcar do que marcar por engano.
   *
   * O resumo alimenta a tela de resultado do shell: título, números da
   * partida, a consequência das escolhas do jogador e se houve recorde.
   *
   * @param {boolean} isSuccess
   * @param {number}  score
   * @param {{ titulo?: string, numeros?: Array<[string, string|number]>, consequencia?: string, recorde?: boolean }} [resumo]
   */
  finishGame(isSuccess, score, resumo = undefined) {
    const semDano = !!this.lives
      && Number.isFinite(this.lives.lives)
      && Number.isFinite(this.lives.maxLives)
      && this.lives.lives >= this.lives.maxLives;

    this.onGameEnd({
      success: isSuccess,
      finalScore: score,
      perfect: isSuccess === true && semDano,
      resumo
    });
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   CanvasMinigame (ABSTRATA): estende MinigameBase com loop rAF, setup de
   canvas, utilitários de input/coordenadas e escurecimento de tela.
   ═══════════════════════════════════════════════════════════════════════════ */
export class CanvasMinigame extends MinigameBase {
  /**
   * @param {HTMLElement} containerElement
   * @param {Function} onGameEnd
   * @param {Object} [options]
   */
  constructor(containerElement, onGameEnd, options = {}) {
    if (new.target === CanvasMinigame) {
      throw new TypeError('CanvasMinigame é abstrata e não pode ser instanciada diretamente.');
    }
    super(containerElement, onGameEnd, options);
    /** @type {HTMLCanvasElement|null} */
    this.canvas   = null;
    /** @type {CanvasRenderingContext2D|null} */
    this.ctx      = null;
    /** @type {number|null} */
    this.animFrame = null;
    /** @private timestamp do último quadro, 0 enquanto o laço não rodou */
    this._lastFrameTime = 0;
    /** @private tempo acumulado que ainda não virou atualização */
    this._acumulado = 0;
  }

  /* ── Interface abstrata ───────────────────── */

  /**
   * Atualiza o estado do jogo (lógica, física, etc.), chamado por frame.
   * @abstract
   */
  update() {
    throw new Error(`${this.constructor.name} deve implementar update()`);
  }

  /**
   * Renderiza o frame no canvas, chamado por frame.
   * @abstract
   */
  draw() {
    throw new Error(`${this.constructor.name} deve implementar draw()`);
  }

  /* ── Setup do canvas ──────────────────────── */

  /**
   * Configura dimensões do canvas com base no container.
   * @param {HTMLCanvasElement} canvasEl
   * @param {number} [heightRatio=0.52]  altura = largura × heightRatio
   * @param {number} [maxWidth=860]
   * @returns {{ width: number, height: number }}
   */
  _setupCanvas(canvasEl, heightRatio = 0.52, maxWidth = 860) {
    this.canvas = canvasEl;
    this.ctx    = canvasEl.getContext('2d');
    const w = Math.min(this.container.clientWidth || maxWidth, maxWidth);
    this.canvas.width  = w;
    this.canvas.height = Math.round(w * heightRatio);
    return { width: this.canvas.width, height: this.canvas.height };
  }

  /**
   * Faz o canvas ocupar a área do elemento pai, na densidade da tela, e
   * acompanhar quando ela muda (janela, rotação do aparelho, tela cheia).
   *
   * O jogo desenha em pixels de CSS: this.W e this.H são o tamanho lógico,
   * e o contexto já vem escalado. Jogo que usa este método lê this.W e
   * this.H, nunca canvas.width e canvas.height, que estão na densidade da
   * tela.
   *
   * O formato (altura ÷ largura) fica entre proporcaoMin e proporcaoMax; o
   * que sobrar da área vira faixa em volta, com o canvas centralizado pelo
   * CSS. Quando o tamanho muda, o jogo recebe aoRedimensionar(W, H) para
   * refazer o que guarda em cache.
   *
   * @param {HTMLCanvasElement} canvasEl
   * @param {{ proporcaoMin?: number, proporcaoMax?: number, maxDpr?: number }} [opcoes]
   */
  _encaixarCanvas(canvasEl, { proporcaoMin = 0, proporcaoMax = Infinity, maxDpr = 2 } = {}) {
    this.canvas = canvasEl;
    this.ctx    = canvasEl.getContext('2d');
    const area  = canvasEl.parentElement;

    const medir = () => {
      const largura = Math.max(1, area.clientWidth);
      const altura  = Math.max(1, area.clientHeight);
      let w = largura;
      let h = altura;
      if (h / w > proporcaoMax) h = Math.round(w * proporcaoMax);
      else if (h / w < proporcaoMin) w = Math.round(h / proporcaoMin);
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      if (w === this.W && h === this.H && dpr === this._dpr) return;

      this.W = w;
      this.H = h;
      this._dpr = dpr;
      canvasEl.width  = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
      canvasEl.style.width  = `${w}px`;
      canvasEl.style.height = `${h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.aoRedimensionar?.(w, h);
      // Parado (antes de começar ou na pausa), ninguém redesenharia sozinho.
      if (this._montado && this.animFrame === null) this.draw();
    };

    medir();
    this._observadorDeTamanho?.disconnect();
    this._observadorDeTamanho = new ResizeObserver(medir);
    this._observadorDeTamanho.observe(area);
  }

  /* ── Loop de jogo ─────────────────────────── */

  /**
   * Laço do jogo. A lógica anda em passos fixos de 1/60 s, não importa a
   * taxa da tela: num aparelho a 30 quadros por segundo rodam duas
   * atualizações por quadro, e numa tela de 144 Hz o jogo não acelera. As
   * constantes em quadros que os jogos usam continuam valendo como estão.
   */
  gameLoop(timestamp = 0) {
    if (!this.gameActive || this._pausado) return;
    // Chamada direta do jogo (sem timestamp): se já havia um quadro agendado,
    // ele sai, para nunca correrem dois laços ao mesmo tempo.
    if (timestamp === 0 && this.animFrame !== null) cancelAnimationFrame(this.animFrame);
    if (timestamp > 0) {
      if (this._lastFrameTime === 0) this._lastFrameTime = timestamp;
      // Depois de uma engasgada longa, não tenta recuperar o tempo perdido.
      this._acumulado += Math.min(timestamp - this._lastFrameTime, 250);
      this._lastFrameTime = timestamp;

      let passos = 0;
      while (this._acumulado >= PASSO_MS && passos < PASSOS_POR_QUADRO && this.gameActive) {
        this._acumulado -= PASSO_MS;
        this.update();
        passos++;
      }
      if (passos === PASSOS_POR_QUADRO) this._acumulado = 0;
      if (passos > 0 && this.gameActive) this.draw();
    }
    if (!this.gameActive) return;
    this.animFrame = requestAnimationFrame((ts) => this.gameLoop(ts));
  }

  /** Cancela o frame de animação pendente. */
  stopLoop() {
    if (this.animFrame !== null) {
      cancelAnimationFrame(this.animFrame);
      this.animFrame = null;
    }
    this._lastFrameTime = 0;
    this._acumulado = 0;
  }

  /** Na pausa o laço para junto com o relógio da partida. */
  pause() {
    if (this._pausado) return;
    super.pause();
    this.stopLoop();
  }

  resume() {
    if (!this._pausado) return;
    super.resume();
    if (this.gameActive) this.gameLoop();
  }

  /** Além de soltar os timers da base, cancela o frame de animação pendente. */
  destroy() {
    super.destroy();
    this.stopLoop();
    this._observadorDeTamanho?.disconnect();
    this._observadorDeTamanho = null;
  }

  /* ── Utilitários visuais ──────────────────── */

  /**
   * Sobrepõe um retângulo semitransparente sobre o canvas inteiro.
   * Útil para escurecer a tela antes de exibir o overlay de fim de jogo.
   * @param {number} [alpha=0.72]
   * @param {string} [color='#000000']
   */
  _dimCanvas(alpha = 0.72, color = '#000000') {
    if (!this.ctx || !this.canvas) return;
    this.ctx.save();
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle   = color;
    this.ctx.fillRect(0, 0, this.W ?? this.canvas.width, this.H ?? this.canvas.height);
    this.ctx.restore();
  }

  /* ── Utilitários de input ─────────────────── */

  /**
   * Converte coordenadas de evento mouse/touch para espaço do canvas,
   * levando em conta escala CSS (canvas pode ser menor que o exibido).
   * @param {MouseEvent|Touch} e
   * @returns {{ x: number, y: number }}
   */
  _canvasCoords(e) {
    const rect   = this.canvas.getBoundingClientRect();
    const scaleX = (this.W ?? this.canvas.width)  / rect.width;
    const scaleY = (this.H ?? this.canvas.height) / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top)  * scaleY,
    };
  }

  /**
   * Distância euclidiana entre dois pontos.
   * @param {number} x1
   * @param {number} y1
   * @param {number} x2
   * @param {number} y2
   * @returns {number}
   */
  static distance(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   GridCanvasGame (ABSTRATA): estende CanvasMinigame para jogos baseados em
   grade 2D. Fornece inicialização de grid, iteração, contagem por estado,
   conversão de coordenadas e consulta de vizinhos.
   Usada como base para Modulo4 (floresta de células).
   ═══════════════════════════════════════════════════════════════════════════ */
export class GridCanvasGame extends CanvasMinigame {
  /**
   * @param {HTMLElement} containerElement
   * @param {Function} onGameEnd
   * @param {Object} [options]
   */
  constructor(containerElement, onGameEnd, options = {}) {
    if (new.target === GridCanvasGame) {
      throw new TypeError('GridCanvasGame é abstrata e não pode ser instanciada diretamente.');
    }
    super(containerElement, onGameEnd, options);
    /** @type {any[][]} */
    this.grid  = [];
    this.rows  = 0;
    this.cols  = 0;
    this.cellW = 0;
    this.cellH = 0;
  }

  /* ── Inicialização da grade ───────────────── */

  /**
   * Constrói a grade com `rows` × `cols` células usando `cellFactory`.
   * @param {number} rows
   * @param {number} cols
   * @param {(row: number, col: number) => any} cellFactory
   */
  _initGrid(rows, cols, cellFactory) {
    this.rows = rows;
    this.cols = cols;
    this.grid = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => cellFactory(r, c))
    );
    this._syncCellSize();
  }

  /**
   * Recalcula cellW/cellH a partir das dimensões atuais do canvas.
   * Deve ser chamado após _setupCanvas().
   */
  _syncCellSize() {
    if (!this.canvas || !this.cols || !this.rows) return;
    this.cellW = this.canvas.width  / this.cols;
    this.cellH = this.canvas.height / this.rows;
  }

  /* ── Conversão de coordenadas ─────────────── */

  /**
   * Converte coordenadas no canvas para índices de célula.
   * @param {number} canvasX
   * @param {number} canvasY
   * @returns {{ row: number, col: number }}
   */
  _gridCoordsFromCanvas(canvasX, canvasY) {
    return {
      row: Math.floor(canvasY / this.cellH),
      col: Math.floor(canvasX / this.cellW),
    };
  }

  /**
   * Verifica se (row, col) está dentro dos limites da grade.
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  _isValidCell(row, col) {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
  }

  /**
   * Retorna as coordenadas do centro de uma célula no canvas.
   * @param {number} row
   * @param {number} col
   * @returns {{ x: number, y: number }}
   */
  _getCellCenter(row, col) {
    return {
      x: (col + 0.5) * this.cellW,
      y: (row + 0.5) * this.cellH,
    };
  }

  /* ── Consultas na grade ───────────────────── */

  /**
   * Conta células que satisfazem um predicado ou têm um estado específico.
   * @param {string|((cell: any) => boolean)} stateOrFn
   * @returns {number}
   */
  countCells(stateOrFn) {
    const test = typeof stateOrFn === 'function'
      ? stateOrFn
      : cell => cell.state === stateOrFn;
    let count = 0;
    for (const row of this.grid)
      for (const cell of row)
        if (test(cell)) count++;
    return count;
  }

  /**
   * Itera todas as células passando (célula, row, col) para `fn`.
   * @param {(cell: any, row: number, col: number) => void} fn
   */
  forEachCell(fn) {
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        fn(this.grid[r][c], r, c);
  }

  /**
   * Retorna os vizinhos válidos de uma célula.
   * @param {number} row
   * @param {number} col
   * @param {Array<{dr: number, dc: number}>} [dirs]  direções a considerar
   * @returns {Array<{ cell: any, r: number, c: number }>}
   */
  getNeighbors(row, col, dirs = [
    { dr: -1, dc:  0 },
    { dr:  1, dc:  0 },
    { dr:  0, dc: -1 },
    { dr:  0, dc:  1 },
  ]) {
    return dirs
      .map(d => ({ r: row + d.dr, c: col + d.dc }))
      .filter(n => this._isValidCell(n.r, n.c))
      .map(n => ({ cell: this.grid[n.r][n.c], r: n.r, c: n.c }));
  }

  /**
   * Verifica se algum vizinho satisfaz o predicado.
   * @param {number} row
   * @param {number} col
   * @param {string|((cell: any) => boolean)} stateOrFn
   * @param {Array<{dr: number, dc: number}>} [dirs]
   * @returns {boolean}
   */
  hasNeighborMatching(row, col, stateOrFn, dirs = undefined) {
    const test = typeof stateOrFn === 'function'
      ? stateOrFn
      : cell => cell.state === stateOrFn;
    return this.getNeighbors(row, col, dirs).some(n => test(n.cell));
  }

  /**
   * Retorna fração de células em determinado estado (0–1).
   * @param {string|((cell: any) => boolean)} stateOrFn
   * @returns {number}
   */
  getCellFraction(stateOrFn) {
    return this.countCells(stateOrFn) / (this.rows * this.cols);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   PowerUpSystem: gerencia buffs ativos com duração em frames.
   Ativações empilham (estendem a duração). Chama tick() uma vez por frame.
   Eventos: 'activated'(id, frames) | 'expired'(id)
   ═══════════════════════════════════════════════════════════════════════════ */
export class PowerUpSystem extends EventEmitter {
  constructor() {
    super();
    /** @type {Record<string, number>}  id → frames restantes */
    this._active = {};
  }

  /**
   * Ativa (ou estende) um power-up.
   * @param {string} id
   * @param {number} durationFrames
   */
  activate(id, durationFrames) {
    this._active[id] = (this._active[id] || 0) + durationFrames;
    this._emit('activated', id, this._active[id]);
  }

  /** @returns {boolean} */
  isActive(id) { return (this._active[id] ?? 0) > 0; }

  /** Frames restantes (0 se inativo). */
  remaining(id) { return this._active[id] ?? 0; }

  /**
   * Avança todos os power-ups ativos em 1 frame.
   * Chame uma vez por frame no update().
   */
  tick() {
    for (const id of Object.keys(this._active)) {
      this._active[id]--;
      if (this._active[id] <= 0) {
        delete this._active[id];
        this._emit('expired', id);
      }
    }
  }

  /** IDs dos power-ups atualmente ativos. */
  getActiveIds() { return Object.keys(this._active); }

  /** Zera todos (restart). */
  clear() { this._active = {}; }
}


/* ═══════════════════════════════════════════════════════════════════════════
   EcosystemMeter: medidor de saúde do ecossistema com renderização embutida.
   Cor muda de verde → amarelo → vermelho conforme a saúde cai.
   ═══════════════════════════════════════════════════════════════════════════ */
export class EcosystemMeter {
  /**
   * @param {number} [initial=60]
   * @param {number} [min=0]
   * @param {number} [max=100]
   */
  constructor(initial = 60, min = 0, max = 100) {
    this._min  = min;
    this._max  = max;
    this.health = Math.min(max, Math.max(min, initial));
  }

  /** @param {number} amount */
  gain(amount) { this.health = Math.min(this._max, this.health + amount); }

  /** @param {number} amount */
  lose(amount) { this.health = Math.max(this._min, this.health - amount); }

  /** Reinicia para o valor inicial ou para `val`. */
  reset(val = 60) { this.health = Math.min(this._max, Math.max(this._min, val)); }

  /** Fração normalizada 0–1. */
  get fraction() { return (this.health - this._min) / (this._max - this._min); }

  /** Cor CSS baseada na saúde atual. */
  get color() {
    const f = this.fraction;
    if (f > 0.6) return '#4cde7f';
    if (f > 0.3) return '#ffd600';
    return '#ff4444';
  }

  /**
   * Renderiza a barra de saúde no canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string} [label='Ecossistema']
   */
  draw(ctx, x, y, w, h, label = 'Ecossistema') {
    ctx.save();
    // Fundo
    ctx.fillStyle   = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    // Preenchimento
    const fw = Math.max(0, w * this.fraction);
    if (fw > 0) {
      ctx.fillStyle   = this.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.roundRect(x, y, fw, h, h / 2);
      ctx.fill();
    }
    // Texto
    ctx.globalAlpha  = 0.95;
    ctx.fillStyle    = '#fff';
    ctx.font         = `bold ${Math.round(h * 0.75)}px "Outfit", system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${label} ${Math.round(this.health)}%`, x + w / 2, y + h / 2);
    ctx.restore();
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   EventScheduler: agenda eventos aleatórios recorrentes (chuva, tempestade…).
   Cada evento tem um delay aleatório, duração opcional e se reagenda sozinho.
   Eventos: 'start'(id) | 'end'(id)
   ═══════════════════════════════════════════════════════════════════════════ */
export class EventScheduler extends EventEmitter {
  /**
   * @param {Array<{
   *   id: string,
   *   minDelay: number,   ms até o próximo disparo
   *   maxDelay: number,
   *   duration: number,   ms de duração (0 = evento instantâneo)
   * }>} eventDefs
   */
  constructor(eventDefs) {
    super();
    this._defs    = eventDefs;
    this._handles = new Set();
    this._running = false;
    this._relogio = relogioLivre;
  }

  /** O jogo entrega o relógio da partida (MinigameBase._own faz isso). */
  usarRelogio(relogio) { this._relogio = relogio; }

  /** Inicia o agendamento de todos os eventos. */
  start() {
    this._running = true;
    for (const def of this._defs) this._schedule(def);
  }

  /** Para todos os timers pendentes. */
  stop() {
    this._running = false;
    this._handles.forEach(id => this._relogio.cancelar(id));
    this._handles.clear();
  }

  /** @private */
  _schedule(def) {
    if (!this._running) return;
    const delay = def.minDelay + Math.random() * (def.maxDelay - def.minDelay);
    const t1 = this._relogio.depois(() => {
      this._handles.delete(t1);
      if (!this._running) return;
      this._emit('start', def.id);
      if (def.duration > 0) {
        const t2 = this._relogio.depois(() => {
          this._handles.delete(t2);
          if (!this._running) return;
          this._emit('end', def.id);
          this._schedule(def);
        }, def.duration);
        this._handles.add(t2);
      } else {
        this._schedule(def);
      }
    }, delay);
    this._handles.add(t1);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   WaveSystem: progressão por ondas com pausa entre elas.
   Cada onda tem duração fixa; ao fim, dispara uma pausa antes da próxima.
   Eventos: 'waveStart'(waveNumber, def) | 'breakStart'(waveNumber, nextDef)
   ═══════════════════════════════════════════════════════════════════════════ */
export class WaveSystem extends EventEmitter {
  /**
   * @param {Array<Object>} waveDefs  array de parâmetros por onda (definidos pelo jogo)
   * @param {{ waveDuration?: number, breakDuration?: number }} [options]
   */
  constructor(waveDefs, { waveDuration = 12000, breakDuration = 3500 } = {}) {
    super();
    this._defs          = waveDefs;
    this._waveDuration  = waveDuration;
    this._breakDuration = breakDuration;
    this._index         = -1;
    this._inBreak       = false;
    this._handle        = null;
    this._breakStart    = 0;
    this._running       = false;
    this._relogio       = relogioLivre;
  }

  /** O jogo entrega o relógio da partida (MinigameBase._own faz isso). */
  usarRelogio(relogio) { this._relogio = relogio; }

  /** Inicia a partir da onda 1. */
  start() {
    this._running = true;
    this._index   = -1;
    this._inBreak = false;
    this._nextWave();
  }

  /** Para todos os timers pendentes. */
  stop() {
    this._running = false;
    if (this._handle !== null) this._relogio.cancelar(this._handle);
    this._handle = null;
  }

  /** Reset completo (restart do jogo). */
  reset() {
    this.stop();
    this._index   = -1;
    this._inBreak = false;
  }

  /** @private */
  _nextWave() {
    if (!this._running) return;
    this._index++;
    this._inBreak = false;
    this._emit('waveStart', this.waveNumber, this.currentDef);
    this._handle = this._relogio.depois(() => this._startBreak(), this._waveDuration);
  }

  /** @private */
  _startBreak() {
    if (!this._running) return;
    this._inBreak    = true;
    this._breakStart = this._relogio.agora();
    const next = this._defs[Math.min(this._index + 1, this._defs.length - 1)];
    this._emit('breakStart', this.waveNumber, next);
    this._handle = this._relogio.depois(() => this._nextWave(), this._breakDuration);
  }

  /** Definição da onda atual (repete a última se passou do array). */
  get currentDef() {
    return this._defs[Math.min(Math.max(this._index, 0), this._defs.length - 1)];
  }

  /** Número da onda atual (1-based). */
  get waveNumber() { return this._index + 1; }

  /** true durante a pausa entre ondas. */
  get isInBreak() { return this._inBreak; }

  /** Fração da pausa decorrida (0–1). */
  get breakProgress() {
    if (!this._inBreak) return 0;
    return Math.min(1, (this._relogio.agora() - this._breakStart) / this._breakDuration);
  }

  /** Segundos inteiros restantes na pausa. */
  get breakSecondsLeft() {
    if (!this._inBreak) return 0;
    return Math.ceil((this._breakDuration - (this._relogio.agora() - this._breakStart)) / 1000);
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
   ToolSystem: gerencia múltiplas ferramentas com quantidade e teclas de atalho.
   Quantidade -1 = ilimitada. Reagenda cooldowns por frame se necessário.
   Eventos: 'changed'(tool) | 'used'(tool) | 'depleted'(id) | 'refilled'(tool)
   ═══════════════════════════════════════════════════════════════════════════ */
export class ToolSystem extends EventEmitter {
  /**
   * @param {Array<{
   *   id: string,
   *   emoji: string,
   *   label: string,
   *   key: string,
   *   quantity: number,      -1 = ilimitado
   *   maxQuantity: number,
   * }>} toolDefs
   */
  constructor(toolDefs) {
    super();
    this._tools    = toolDefs.map(t => ({ ...t, _qty: t.quantity }));
    this._activeId = toolDefs[0]?.id ?? null;
  }

  /** Seleciona ferramenta pelo ID. */
  select(id) {
    const tool = this._tools.find(t => t.id === id);
    if (!tool) return;
    this._activeId = id;
    this._emit('changed', tool);
  }

  /** Seleciona ferramenta pela tecla de atalho. */
  selectByKey(key) {
    const tool = this._tools.find(t => t.key === key);
    if (tool) this.select(tool.id);
  }

  /** Ferramenta ativa atual. */
  getActive() { return this._tools.find(t => t.id === this._activeId) ?? null; }

  /** Ferramenta por ID. */
  getById(id) { return this._tools.find(t => t.id === id) ?? null; }

  /** @returns {boolean}  a ferramenta ativa pode ser usada agora */
  canUse() {
    const t = this.getActive();
    return t !== null && (t._qty === -1 || t._qty > 0);
  }

  /**
   * Usa a ferramenta ativa uma vez.
   * @returns {string|null}  ID usado ou null se indisponível
   */
  use() {
    const t = this.getActive();
    if (!t || (t._qty !== -1 && t._qty <= 0)) return null;
    if (t._qty !== -1) t._qty--;
    this._emit('used', t);
    if (t._qty === 0) this._emit('depleted', t.id);
    return t.id;
  }

  /**
   * Adiciona quantidade a uma ferramenta.
   * @param {string} id
   * @param {number} amount
   */
  addQuantity(id, amount) {
    const t = this._tools.find(t => t.id === id);
    if (!t || t._qty === -1) return;
    t._qty = Math.min(t.maxQuantity, t._qty + amount);
    this._emit('refilled', t);
  }

  /** Quantidade atual de uma ferramenta. */
  getQuantity(id) {
    const t = this._tools.find(t => t.id === id);
    return t ? t._qty : 0;
  }

  /** Todas as ferramentas com seus estados. */
  getAll() { return [...this._tools]; }

  /** Reset para quantidades iniciais (restart). */
  reset() {
    for (const t of this._tools) t._qty = t.quantity;
    this._activeId = this._tools[0]?.id ?? null;
  }
}
