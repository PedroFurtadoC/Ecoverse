import { expect } from './base.js';

// Jogadores automáticos dos minigames. Cada um joga pela mesma interface que
// uma pessoa usa (botões, teclas, toque) e lê o estado que o jogo expõe para
// leitor de tela. Nada aqui chama função interna do jogo.
//
// As partidas rodam com o relógio simulado: o teste para o tempo e o avança
// em passos, então 45 segundos de jogo levam poucos segundos de teste.

export const cenaDoResultado = (page) => page.locator('#mg-cena[data-cena="resultado"]');

// Para o relógio da página no instante atual. Dali em diante o tempo só anda
// com page.clock.runFor(). Precisa de page.clock.install() antes de abrir o site.
export async function congelarRelogio(page) {
  // Entre ler a hora e parar o relógio, o tempo anda. Com a máquina ocupada
  // anda mais, então a folga cresce a cada tentativa.
  for (const folga of [200, 1000, 4000]) {
    const agora = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(new Date(agora + folga));
      return;
    } catch (erro) {
      if (folga === 4000 || !/to the past/.test(String(erro))) throw erro;
    }
  }
}

// Com o relógio parado o Playwright não consegue esperar o botão "ficar
// parado" (a espera usa animação da página), então o clique vai direto.
export const clicar = (page, seletor) => page.locator(seletor).click({ force: true });

/* ── Missão 1: Amazônia ──────────────────────────────────────────────────── */

export const COLETOR_NA_AMAZONIA = {
  'plastic-pet': 'plastic', microplastic: 'plastic', 'plastic-bag': 'plastic', styrofoam: 'plastic',
  newspaper: 'paper', cardboard: 'paper', 'glass-jar': 'glass', 'metal-can': 'metal', 'oil-can': 'metal',
  'fishing-net': 'trash', sponge: 'trash', 'banana-peel': 'organic', 'apple-core': 'organic', eggshell: 'organic'
};

const ORDEM_DOS_COLETORES = ['paper', 'plastic', 'metal', 'glass', 'trash', 'organic'];

// estrategia: 'acertar', 'errar' ou 'esperar' (deixa o resíduo escapar).
// modo: 'clique' usa os botões dos coletores; 'teclado', as teclas de 1 a 6.
export async function jogarAmazonia(page, estrategia, { modo = 'clique' } = {}) {
  const raiz = page.locator('.m1-jogo');
  for (let passo = 0; passo < 400; passo++) {
    if (await cenaDoResultado(page).count()) return;
    if (estrategia !== 'esperar' && (await raiz.getAttribute('data-estado')) === 'derivando') {
      const residuo = await raiz.getAttribute('data-residuo');
      const certo = COLETOR_NA_AMAZONIA[residuo];
      expect(certo, `resíduo sem coletor no teste: ${residuo}`).toBeTruthy();
      const alvo = estrategia === 'acertar' ? certo : (certo === 'paper' ? 'plastic' : 'paper');
      if (modo === 'teclado') await page.keyboard.press(String(ORDEM_DOS_COLETORES.indexOf(alvo) + 1));
      else await clicar(page, `.m1-coletor[data-coletor="${alvo}"]`);
    }
    await page.clock.runFor(350);
  }
  throw new Error('a partida da Amazônia não terminou');
}
