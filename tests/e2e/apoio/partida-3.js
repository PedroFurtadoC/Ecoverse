import { cenaDoResultado } from './partidas.js';

// Jogador automático da missão 3 (Mata Atlântica). Joga pela interface:
// clica ou toca no rio, ou move a rede pelas setas e lança com o espaço.
// Lê só o que o jogo expõe na raiz: onde estão a rede, os resíduos e os
// animais, em % do canvas, com o resíduo mais perto de escapar primeiro.

export const raizDoRio = (page) => page.locator('.m3-jogo');

export async function lerRio(page) {
  return raizDoRio(page).evaluate((el) => {
    const pontos = (texto) => (texto ? texto.split(' ').map((p) => p.split(',').map(Number)) : []);
    const caixa = el.querySelector('.m3-canvas').getBoundingClientRect();
    return {
      estado: el.dataset.estado,
      residuos: pontos(el.dataset.residuos),
      animais: pontos(el.dataset.animais),
      rede: pontos(el.dataset.rede)[0],
      raio: Number(el.dataset.raio),
      canvas: { x: caixa.x, y: caixa.y, w: caixa.width, h: caixa.height }
    };
  });
}

// Ponto da página que corresponde a uma posição em % do canvas.
export function naPagina(rio, [px, py]) {
  return { x: rio.canvas.x + (px / 100) * rio.canvas.w, y: rio.canvas.y + (py / 100) * rio.canvas.h };
}

// Resíduo mais urgente que não tem animal colado nele; se todos têm, o mais urgente.
export function escolherResiduo(rio) {
  const longe = (r) => rio.animais.every((a) => {
    const pa = naPagina(rio, a);
    const pr = naPagina(rio, r);
    return Math.hypot(pa.x - pr.x, pa.y - pr.y) > rio.raio * 1.6;
  });
  return rio.residuos.find(longe) ?? rio.residuos[0] ?? null;
}

// estrategia: 'acertar' (pega os resíduos), 'esperar' (deixa tudo descer)
// ou 'animais' (só mira nos bichos).
// modo: 'clique' clica no rio; 'teclado' usa as setas e o espaço.
export async function jogarMataAtlantica(page, estrategia, { modo = 'clique' } = {}) {
  for (let passo = 0; passo < 1500; passo++) {
    if (await cenaDoResultado(page).count()) return;
    if (estrategia === 'esperar') { await page.clock.runFor(500); continue; }

    const rio = await lerRio(page);
    const alvo = estrategia === 'animais' ? rio.animais[0] : escolherResiduo(rio);
    if (!alvo) { await page.clock.runFor(150); continue; }

    if (modo === 'teclado') {
      await moverRedeAte(page, rio, alvo);
    } else {
      const { x, y } = naPagina(rio, alvo);
      await page.mouse.click(x, y);
      await page.clock.runFor(220);
    }
  }
  throw new Error('a partida da Mata Atlântica não terminou');
}

// Um passo do teclado: segura as setas na direção do alvo pelo tempo que a
// rede leva para chegar lá e, se já estiver em cima, lança.
async function moverRedeAte(page, rio, alvo) {
  const rede = naPagina(rio, rio.rede);
  const destino = naPagina(rio, alvo);
  const dx = destino.x - rede.x;
  const dy = destino.y - rede.y;
  const perto = rio.raio * 0.5;
  if (Math.abs(dx) <= perto && Math.abs(dy) <= perto) {
    await page.keyboard.press('Space');
    await page.clock.runFor(220);
    return;
  }
  // A rede anda o lado maior do canvas em 1,5 s.
  const pxPorMs = Math.max(rio.canvas.w, rio.canvas.h) / 1500;
  const teclas = [];
  if (Math.abs(dx) > perto) teclas.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  if (Math.abs(dy) > perto) teclas.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
  const ms = Math.max(17, Math.min(150, Math.max(Math.abs(dx), Math.abs(dy)) / pxPorMs));
  for (const t of teclas) await page.keyboard.down(t);
  await page.clock.runFor(ms);
  for (const t of teclas) await page.keyboard.up(t);
}
