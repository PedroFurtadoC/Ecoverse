import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasMinigame, GameTimer, WaveSystem, EventScheduler, MinigameBase } from '../../src/js/modules/minigames/gamekit.js';
import { criarRelogio } from '../../src/js/modules/minigames/shell/relogio.js';

function relogioDeTeste() {
  let real = 0;
  const relogio = criarRelogio({ agoraReal: () => real, ligarBatida: () => 1, desligarBatida: () => {} });
  const passar = (ms) => {
    for (let resto = ms; resto > 0; resto -= 50) { real += Math.min(50, resto); relogio.bater(); }
  };
  return { relogio, passar };
}

describe('GameTimer', () => {
  function timerDeTeste(segundos) {
    const { relogio, passar } = relogioDeTeste();
    const timer = new GameTimer(segundos);
    timer.usarRelogio(relogio);
    return { timer, relogio, passar };
  }

  it('desconta um segundo por segundo de jogo', () => {
    const { timer, passar } = timerDeTeste(45);
    const ticks = [];
    timer.on('tick', (resto) => ticks.push(resto));
    timer.start();
    passar(3000);
    expect(ticks).toEqual([44, 43, 42]);
    expect(timer.timeLeft).toBe(42);
  });

  it('não anda enquanto a partida está pausada', () => {
    const { timer, relogio, passar } = timerDeTeste(45);
    timer.start();
    passar(2000);
    relogio.pausar();
    passar(60_000);
    expect(timer.timeLeft).toBe(43);
    relogio.retomar();
    passar(1000);
    expect(timer.timeLeft).toBe(42);
  });

  it('pausar e retomar muitas vezes não rouba nem dá tempo', () => {
    const { timer, relogio, passar } = timerDeTeste(45);
    timer.start();
    for (let i = 0; i < 20; i++) {
      passar(250);
      relogio.pausar();
      passar(700);
      relogio.retomar();
    }
    expect(timer.timeLeft).toBe(40);
  });

  it('avisa o fim uma vez só e para', () => {
    const { timer, passar } = timerDeTeste(2);
    const fim = vi.fn();
    timer.on('expired', fim);
    timer.start();
    passar(5000);
    expect(fim).toHaveBeenCalledTimes(1);
    expect(timer.timeLeft).toBe(0);
    expect(timer.isRunning).toBe(false);
  });

  it('aceita que o jogo some segundos direto em timeLeft', () => {
    const { timer, passar } = timerDeTeste(45);
    timer.start();
    passar(5000);
    timer.timeLeft += 10;
    passar(1000);
    expect(timer.timeLeft).toBe(49);
  });

  it('a pausa própria do timer segura a contagem sem parar o resto', () => {
    const { timer, passar } = timerDeTeste(45);
    timer.start();
    passar(1000);
    timer.pause();
    passar(5000);
    expect(timer.timeLeft).toBe(44);
    timer.resume();
    passar(1000);
    expect(timer.timeLeft).toBe(43);
  });

  it('reset volta ao total e deixa parado', () => {
    const { timer, passar } = timerDeTeste(45);
    timer.start();
    passar(4000);
    timer.reset();
    expect(timer.timeLeft).toBe(45);
    passar(4000);
    expect(timer.timeLeft).toBe(45);
  });
});

describe('ondas e eventos contam pelo relógio da partida', () => {
  it('WaveSystem alterna onda e pausa, e congela junto com o jogo', () => {
    const { relogio, passar } = relogioDeTeste();
    const ondas = new WaveSystem([{ n: 1 }, { n: 2 }], { waveDuration: 1000, breakDuration: 500 });
    ondas.usarRelogio(relogio);
    const vistos = [];
    ondas.on('waveStart', (numero) => vistos.push(`onda ${numero}`));
    ondas.on('breakStart', (numero) => vistos.push(`pausa ${numero}`));

    ondas.start();
    passar(1000);
    expect(vistos).toEqual(['onda 1', 'pausa 1']);
    relogio.pausar();
    passar(30_000);
    expect(vistos).toEqual(['onda 1', 'pausa 1']);
    relogio.retomar();
    passar(500);
    expect(vistos).toEqual(['onda 1', 'pausa 1', 'onda 2']);

    ondas.stop();
    passar(5000);
    expect(vistos).toHaveLength(3);
  });

  it('EventScheduler para de agendar depois do stop', () => {
    const { relogio, passar } = relogioDeTeste();
    const eventos = new EventScheduler([{ id: 'chuva', minDelay: 100, maxDelay: 100, duration: 200 }]);
    eventos.usarRelogio(relogio);
    const vistos = [];
    eventos.on('start', (id) => vistos.push(`começa ${id}`));
    eventos.on('end', (id) => vistos.push(`acaba ${id}`));
    eventos.start();
    passar(350);
    expect(vistos).toEqual(['começa chuva', 'acaba chuva']);
    eventos.stop();
    passar(5000);
    expect(vistos).toHaveLength(2);
  });
});

describe('laço dos jogos em canvas', () => {
  let quadros;

  beforeEach(() => {
    quadros = [];
    vi.stubGlobal('requestAnimationFrame', (fn) => { quadros.push(fn); return quadros.length; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { quadros[id - 1] = null; });
  });
  afterEach(() => vi.unstubAllGlobals());

  class JogoDeTeste extends CanvasMinigame {
    constructor() { super({}, () => {}); this.atualizacoes = 0; this.desenhos = 0; }
    update() { this.atualizacoes++; if (this.atualizacoes === this.acabarEm) this.gameActive = false; }
    draw() { this.desenhos++; }
  }

  // Roda o laço por `duracaoMs`, entregando um quadro a cada `intervaloMs`.
  function rodar(jogo, intervaloMs, duracaoMs, inicio = 1000) {
    let ts = inicio;
    for (; ts <= inicio + duracaoMs + 0.001; ts += intervaloMs) {
      const fn = quadros.pop();
      quadros.length = 0;
      if (!fn) break;
      fn(ts);
    }
    return ts;
  }

  it.each([
    ['30 quadros por segundo', 1000 / 30],
    ['60 quadros por segundo', 1000 / 60],
    ['144 quadros por segundo', 1000 / 144]
  ])('a lógica anda a 60 passos por segundo com a tela a %s', (_nome, intervalo) => {
    const jogo = new JogoDeTeste();
    jogo.gameActive = true;
    jogo.gameLoop();
    rodar(jogo, intervalo, 1000);
    expect(jogo.atualizacoes).toBeGreaterThanOrEqual(59);
    expect(jogo.atualizacoes).toBeLessThanOrEqual(61);
    expect(jogo.desenhos).toBeLessThanOrEqual(jogo.atualizacoes);
  });

  it('depois de uma travada longa não dispara uma rajada de atualizações', () => {
    const jogo = new JogoDeTeste();
    jogo.gameActive = true;
    jogo.gameLoop();
    quadros.pop()(1000);
    quadros.pop()(6000);
    expect(jogo.atualizacoes).toBeLessThanOrEqual(5);
  });

  it('para no meio do quadro quando o jogo acaba', () => {
    const jogo = new JogoDeTeste();
    jogo.acabarEm = 3;
    jogo.gameActive = true;
    jogo.gameLoop();
    rodar(jogo, 1000 / 30, 1000);
    expect(jogo.atualizacoes).toBe(3);
    expect(quadros.filter(Boolean)).toHaveLength(0);
  });

  it('na pausa não atualiza, e ao retomar continua sem compensar o tempo parado', () => {
    const jogo = new JogoDeTeste();
    jogo.gameActive = true;
    jogo.gameLoop();
    const fim = rodar(jogo, 1000 / 60, 500);
    const antes = jogo.atualizacoes;

    jogo.pause();
    expect(quadros.filter(Boolean)).toHaveLength(0);
    expect(jogo.relogio.pausado).toBe(true);

    jogo.resume();
    rodar(jogo, 1000 / 60, 500, fim + 60_000);
    expect(jogo.atualizacoes - antes).toBeGreaterThanOrEqual(29);
    expect(jogo.atualizacoes - antes).toBeLessThanOrEqual(31);
  });

  it('chamar o laço duas vezes não cria dois laços', () => {
    const jogo = new JogoDeTeste();
    jogo.gameActive = true;
    jogo.gameLoop();
    jogo.gameLoop();
    expect(quadros.filter(Boolean)).toHaveLength(1);
  });

  it('destroy cancela o quadro pendente e solta os timers', () => {
    const jogo = new JogoDeTeste();
    jogo.gameActive = true;
    const fn = vi.fn();
    jogo._setTimeout(fn, 100);
    jogo._setInterval(fn, 100);
    jogo.gameLoop();
    jogo.destroy();
    expect(quadros.filter(Boolean)).toHaveLength(0);
    expect(jogo.relogio.pendentes).toBe(0);
    expect(jogo.gameActive).toBe(false);
  });
});

describe('base dos minigames', () => {
  class Jogo extends MinigameBase {}

  it('entrega o relógio da partida aos sistemas registrados com _own', () => {
    const jogo = new Jogo({}, () => {});
    const timer = jogo._own(new GameTimer(10));
    timer.start();
    expect(jogo.relogio.pendentes).toBe(1);
    jogo.destroy();
    expect(jogo.relogio.pendentes).toBe(0);
    expect(timer.isRunning).toBe(false);
  });

  it('partida perfeita é vencer sem perder vida', () => {
    const resultados = [];
    const jogo = new Jogo({}, (r) => resultados.push(r));
    jogo.lives = { lives: 5, maxLives: 5 };
    jogo.finishGame(true, 80);
    jogo.lives = { lives: 4, maxLives: 5 };
    jogo.finishGame(true, 80);
    jogo.lives = { lives: 5, maxLives: 5 };
    jogo.finishGame(false, 10);
    expect(resultados.map((r) => r.perfect)).toEqual([true, false, false]);
  });
});
