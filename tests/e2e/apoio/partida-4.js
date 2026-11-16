import { expect } from './base.js';
import { cenaDoResultado, clicar } from './partidas.js';

// Jogador automático da missão 4 (Bornéu). Joga pela interface: lê as
// células que o jogo expõe (cada uma é um botão com data-estado e
// data-orangotango) e age com clique, toque ou teclado.

// Troca o Math.random da página por um gerador com semente: a mesma partida
// sai igual em toda rodada, e o teste não depende de sorte.
export async function semearAleatorio(page, semente = 7) {
  await page.addInitScript((inicial) => {
    let s = inicial >>> 0;
    Math.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, semente);
}

export async function lerFloresta(page) {
  return page.evaluate(() => {
    const raiz = document.querySelector('.m4-jogo');
    if (!raiz) return null;
    const celulas = [...raiz.querySelectorAll('.m4-celula')].map((b) => ({
      lin: Number(b.dataset.linha),
      col: Number(b.dataset.coluna),
      estado: b.dataset.estado,
      orango: b.dataset.orangotango ?? null
    }));
    const [lin, col] = (raiz.dataset.cursor ?? '0,0').split(',').map(Number);
    return {
      estado: raiz.dataset.estado,
      floresta: Number(raiz.dataset.floresta),
      ferramenta: raiz.dataset.ferramenta,
      cursor: { lin, col },
      focoNaGrade: document.activeElement?.classList.contains('m4-celula') ?? false,
      celulas
    };
  });
}

export const celula = (page, { lin, col }) => page.locator(`.m4-celula[data-linha="${lin}"][data-coluna="${col}"]`);

const distancia = (a, b) => Math.abs(a.lin - b.lin) + Math.abs(a.col - b.col);

// O que uma pessoa atenta faria: orangotango em perigo primeiro, depois o
// fogo perto dos orangotangos, depois qualquer fogo, depois os resíduos.
function escolherAlvos({ celulas }, quantos) {
  const orangos = celulas.filter((c) => c.orango);
  const fogos = celulas.filter((c) => c.estado === 'fogo')
    .sort((a, b) => Math.min(99, ...orangos.map((o) => distancia(a, o))) - Math.min(99, ...orangos.map((o) => distancia(b, o))));
  const fila = [
    ...celulas.filter((c) => c.orango === 'perigo'),
    ...fogos,
    ...celulas.filter((c) => c.estado === 'residuo')
  ];
  const vistos = new Set();
  return fila.filter((c) => {
    const chave = `${c.lin},${c.col}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  }).slice(0, quantos);
}

async function agirPeloTeclado(page, cursor, focoNaGrade, alvo) {
  // Fora da grade, a primeira seta só traz o foco para o cursor.
  if (!focoNaGrade) await page.keyboard.press('ArrowUp');
  const dLin = alvo.lin - cursor.lin;
  const dCol = alvo.col - cursor.col;
  for (let i = 0; i < Math.abs(dLin); i++) await page.keyboard.press(dLin > 0 ? 'ArrowDown' : 'ArrowUp');
  for (let i = 0; i < Math.abs(dCol); i++) await page.keyboard.press(dCol > 0 ? 'ArrowRight' : 'ArrowLeft');
  await page.keyboard.press('Enter');
}

// estrategia: 'proteger' (joga para vencer) ou 'nada' (deixa o fogo correr).
// modo: 'clique', 'toque' ou 'teclado'.
export async function jogarBorneu(page, estrategia, { modo = 'clique', acoesPorPasso = 3, passoMs = 250 } = {}) {
  for (let passo = 0; passo < 600; passo++) {
    if (await cenaDoResultado(page).count()) return;
    if (estrategia === 'proteger') {
      let floresta = await lerFloresta(page);
      if (floresta?.estado === 'jogando') {
        if (floresta.ferramenta !== 'mao') {
          if (modo === 'teclado') await page.keyboard.press('1');
          else await clicar(page, '.m4-ferramenta[data-ferramenta="mao"]');
        }
        for (const alvo of escolherAlvos(floresta, acoesPorPasso)) {
          if (modo === 'teclado') {
            await agirPeloTeclado(page, floresta.cursor, floresta.focoNaGrade, alvo);
            floresta = { ...floresta, cursor: alvo, focoNaGrade: true };
          } else if (modo === 'toque') {
            await celula(page, alvo).tap({ force: true });
          } else {
            await clicar(page, `.m4-celula[data-linha="${alvo.lin}"][data-coluna="${alvo.col}"]`);
          }
        }
      }
    }
    await page.clock.runFor(passoMs);
  }
  throw new Error('a partida de Bornéu não terminou');
}

export async function esperarJogando(page) {
  await expect(page.locator('.m4-jogo')).toHaveAttribute('data-estado', 'jogando');
}
