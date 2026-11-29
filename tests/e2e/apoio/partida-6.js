import { cenaDoResultado, clicar } from './partidas.js';

// Jogador automático da missão 6 (Pantanal). O jogo expõe na raiz a posição
// da lontra (data-jogador), as plataformas e os resíduos que faltam
// (data-mapa) e os focos de fogo com o ritmo deles (data-fogos). O jogador lê
// isso e aperta as setas e o Espaço, como uma pessoa faria.
//
// Para ter a precisão de um quadro sem uma ida e volta ao navegador por
// quadro, a decisão roda dentro da página, a cada quadro de animação, e
// dispara os mesmos eventos de teclado que o teclado de verdade dispara. As
// passagens entre trechos são feitas pelo teste, no botão ou no Enter.

// Lê o estado que o jogo publica. Roda dentro da página.
export function lerEstado(raiz) {
  const [x, y, vx, chao, sup] = raiz.dataset.jogador.split(' ').map(Number);
  const mapa = JSON.parse(raiz.dataset.mapa);
  return {
    trecho: Number(raiz.dataset.trecho),
    jogador: { x, y, vx, chao: chao === 1, sup },
    plataformas: mapa.plataformas,
    residuos: mapa.residuos,
    fogos: JSON.parse(raiz.dataset.fogos),
  };
}

// Decide as teclas do quadro. Função pura e sem dependências, porque é
// enviada para a página como texto.
//   estrategia 'limpar': recolhe tudo sem encostar no fogo
//   estrategia 'fogo':   limpa o trecho 1 e depois fica entrando no fogo
//   estrategia 'parado': não aperta nada
export function decidir(e, mem, opcoes) {
  const JL = 8, JA = 10, PULO_ALT = 25.3, MARGEM = 4, LONGE = 13;
  const P = e.plataformas;
  const j = e.jogador;
  const cx = j.x + JL / 2;
  const nada = { esq: false, dir: false, pulo: false };
  const fogos = e.fogos.map(([x, sup, ritmo, aceso, muda]) => ({
    x, sup, ritmo: ritmo === 1, aceso: aceso === 1, muda, y: P[sup][2], alt: ritmo === 1 ? 20 : 8,
  }));

  if (opcoes.estrategia === 'parado') return nada;
  if (!j.chao) {
    if (mem.ar === 'fogo') return { esq: mem.lado < 0, dir: mem.lado > 0, pulo: false };
    return nada;
  }
  mem.ar = null;

  if (opcoes.estrategia === 'fogo' && e.trecho >= 2 && fogos.length) {
    const f = fogos[0];
    if (cx < f.x - 1) return { esq: false, dir: true, pulo: false };
    if (cx > f.x + 1) return { esq: true, dir: false, pulo: false };
    return nada;
  }

  const sup = j.sup;
  const noCaminho = (s, a, b) => fogos
    .filter((f) => f.sup === s && f.x > Math.min(a, b) - 7.5 && f.x < Math.max(a, b) + 7.5)
    .sort((f, g) => Math.abs(f.x - a) - Math.abs(g.x - a));
  // No aterro dá para pular o foco fixo ou esperar o de ritmo. Nas
  // plataformas o jogador não atravessa fogo.
  const caminhoLivre = (s, a, b) => noCaminho(s, a, b).every((f) => s === 0 || f.ritmo);
  const abaixo = (x, yDe) => {
    let m = -1;
    P.forEach((p, i) => {
      if (x + JL / 2 > p[0] && x - JL / 2 < p[1] && p[2] > yDe && (m < 0 || p[2] < P[m][2])) m = i;
    });
    return m;
  };
  const melhorPonto = (a, b, proibidos, x) => {
    let trechos = [[a, b]];
    for (const [p0, p1] of proibidos) {
      trechos = trechos.flatMap(([t0, t1]) => {
        if (p1 <= t0 || p0 >= t1) return [[t0, t1]];
        return [[t0, p0], [p1, t1]].filter(([u0, u1]) => u1 - u0 >= 2);
      });
    }
    let melhor = null;
    for (const [t0, t1] of trechos) {
      const ponto = Math.min(Math.max(x, t0 + 1), t1 - 1);
      if (melhor === null || Math.abs(ponto - x) < Math.abs(melhor - x)) melhor = ponto;
    }
    return melhor;
  };
  const vizinhos = (s, x) => {
    const p = P[s];
    const lista = [];
    P.forEach((q, i) => {
      const vao = p[2] - q[2];
      if (i === s || vao <= 0 || vao > 20) return;
      const a = Math.max(p[0], q[0]) + MARGEM, b = Math.min(p[1], q[1]) - MARGEM;
      if (b < a) return;
      const topo = p[2] - PULO_ALT - JA;
      const proibidos = fogos.filter((f) => f.y - f.alt < p[2] + 0.1 && f.y > topo).map((f) => [f.x - LONGE, f.x + LONGE]);
      const ponto = melhorPonto(a, b, proibidos, x);
      if (ponto === null || !caminhoLivre(s, x, ponto)) return;
      lista.push({ sup: i, x: ponto, tipo: 'sobe', custo: 1 + Math.abs(ponto - x) / 100 });
    });
    if (s !== 0) {
      for (const borda of [p[0] - 5, p[1] + 5]) {
        if (borda < JL / 2 || borda > 160 - JL / 2) continue;
        const i = abaixo(borda, p[2]);
        // Descer perto de um foco de ritmo só com ele apagado por bastante tempo.
        const perigo = (f) => f.sup === i && Math.abs(f.x - borda) < 15 && !(f.ritmo && !f.aceso && f.muda >= 100);
        if (i < 0 || fogos.some(perigo)) continue;
        if (!caminhoLivre(s, x, borda)) continue;
        lista.push({ sup: i, x: borda, alvo: borda, tipo: 'desce', custo: 1 + Math.abs(borda - x) / 100 });
      }
    }
    return lista;
  };

  // Caminho mais curto até o resíduo mais perto, em saltos entre superfícies.
  const abertos = [{ sup, x: cx, custo: 0, primeiro: null }];
  const vistos = new Set();
  let escolha = null;
  while (abertos.length) {
    abertos.sort((a, b) => a.custo - b.custo);
    const no = abertos.shift();
    const chave = `${no.sup}:${Math.round(no.x)}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (escolha && no.custo >= escolha.custo) break;
    for (const r of e.residuos) {
      if (r[1] !== no.sup || !caminhoLivre(no.sup, no.x, r[0])) continue;
      const custo = no.custo + Math.abs(r[0] - no.x) / 100;
      if (!escolha || custo < escolha.custo) {
        escolha = { custo, passo: no.primeiro ?? { tipo: 'anda', x: r[0] } };
      }
    }
    if (vistos.size > 60) continue;
    for (const v of vizinhos(no.sup, no.x)) {
      abertos.push({ sup: v.sup, x: v.x, custo: no.custo + v.custo, primeiro: no.primeiro ?? v });
    }
  }
  if (!escolha) return nada;

  const alvo = escolha.passo.x;
  const d = alvo - cx;
  const lado = Math.sign(d);
  const andar = (l) => ({ esq: l < 0, dir: l > 0, pulo: false });

  // Fogo entre a lontra e o alvo, na mesma superfície
  const fogo = noCaminho(sup, cx, alvo).find((f) => Math.sign(f.x - cx) === lado || Math.abs(f.x - cx) < 7.5);
  if (fogo) {
    const vao = Math.abs(fogo.x - cx) - JL / 2 - 3.5;
    if (fogo.ritmo) {
      const seguro = !fogo.aceso && fogo.muda >= 50;
      if (!seguro) {
        if (vao < 7) return andar(-lado);
        if (vao < 10) return nada;
      }
      return andar(lado);
    }
    if (vao <= 5) {
      if (Math.abs(j.vx) >= 0.6 && Math.sign(j.vx) === lado) {
        mem.ar = 'fogo';
        mem.lado = lado;
        return { esq: lado < 0, dir: lado > 0, pulo: true };
      }
      if (vao < 2.5) return andar(-lado);
    }
    return andar(lado);
  }

  if (escolha.passo.tipo === 'desce') return andar(lado || 1);
  if (escolha.passo.tipo === 'sobe' && Math.abs(d) <= 2.5 && Math.abs(j.vx) < 0.35) {
    mem.ar = 'reto';
    return { esq: false, dir: false, pulo: true };
  }
  // Solta a tecla antes, para parar perto do ponto e não passar dele.
  const freio = 1.2 + Math.abs(j.vx) * 4 * (Math.sign(j.vx) === lado ? 1 : 0);
  if (Math.abs(d) > freio) return andar(lado);
  return nada;
}

// Liga o jogador automático dentro da página. Ele para sozinho quando a
// partida acaba. Também guarda o mapa de cada trecho na hora em que começa.
export async function ligarJogador(page, opcoes = {}) {
  await page.evaluate(({ fonteLer, fonteDecidir, opcoes }) => {
    const ler = (0, eval)(`(${fonteLer})`);
    const decidir = (0, eval)(`(${fonteDecidir})`);
    const mem = {};
    const apertadas = {};
    window.__mapasDoPantanal = {};
    const tecla = (key, tipo) => document.dispatchEvent(new KeyboardEvent(tipo, { key, bubbles: true, cancelable: true }));
    const ajustar = (key, quer) => {
      if (!!apertadas[key] === quer) return;
      apertadas[key] = quer;
      tecla(key, quer ? 'keydown' : 'keyup');
    };
    let soltarPulo = false;
    const raizInicial = document.querySelector('.m6-jogo');
    const passo = () => {
      const raiz = document.querySelector('.m6-jogo');
      if (raiz !== raizInicial || raiz.dataset.estado === 'fim') {
        ajustar('ArrowLeft', false);
        ajustar('ArrowRight', false);
        return;
      }
      if (soltarPulo) { tecla(' ', 'keyup'); soltarPulo = false; }
      if (raiz.dataset.estado === 'jogando') {
        const estado = ler(raiz);
        const trecho = raiz.dataset.trecho;
        window.__mapasDoPantanal[trecho] ??= { mapa: JSON.parse(raiz.dataset.mapa), fogos: JSON.parse(raiz.dataset.fogos) };
        const acao = decidir(estado, mem, opcoes);
        ajustar('ArrowLeft', acao.esq);
        ajustar('ArrowRight', acao.dir);
        if (acao.pulo) { tecla(' ', 'keydown'); soltarPulo = true; }
      } else {
        ajustar('ArrowLeft', false);
        ajustar('ArrowRight', false);
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }, { fonteLer: lerEstado.toString(), fonteDecidir: decidir.toString(), opcoes });
}

// Joga a partida até a tela de resultado. modo 'teclado' passa as passagens
// entre trechos com o Enter; 'clique', com o botão "Continuar".
export async function jogarPantanal(page, { estrategia = 'limpar', modo = 'clique' } = {}) {
  const raiz = page.locator('.m6-jogo');
  await ligarJogador(page, { estrategia });
  for (let passo = 0; passo < 800; passo++) {
    if (await cenaDoResultado(page).count()) {
      return page.evaluate(() => window.__mapasDoPantanal);
    }
    const estado = await raiz.getAttribute('data-estado');
    if (estado === 'passagem' || estado === 'recomeco') {
      if (modo === 'teclado') await page.keyboard.press('Enter');
      else await clicar(page, '.m6-continuar');
    }
    await page.clock.runFor(500);
  }
  throw new Error('a partida do Pantanal não terminou');
}

// Joga só até a passagem depois do trecho 1.
export async function chegarAPassagem(page) {
  const raiz = page.locator('.m6-jogo');
  await ligarJogador(page, { estrategia: 'limpar' });
  for (let passo = 0; passo < 120; passo++) {
    if ((await raiz.getAttribute('data-estado')) === 'passagem') return;
    await page.clock.runFor(250);
  }
  throw new Error('o trecho 1 não terminou');
}
