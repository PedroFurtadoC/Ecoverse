import { expect } from './base.js';
import { cenaDoResultado, clicar } from './partidas.js';

// Jogador automático da missão 2 (Bacia do Congo). Joga pelos botões dos
// coletores ou pelas teclas 1 a 3, lendo o resíduo da vez em data-item, e
// passa a pausa entre ondas pelo "Continuar" (ou Enter, no teclado).

export const COLETOR_NO_CONGO = {
  smartphone: 'eletronico', monitor: 'eletronico', headphones: 'eletronico', charger: 'eletronico',
  keyboard: 'eletronico', battery: 'perigoso', pesticide: 'perigoso', can: 'metal', nail: 'metal'
};

export const ORDEM_NO_CONGO = ['metal', 'eletronico', 'perigoso'];

// estrategia: 'acertar', 'errar' ou 'esperar' (deixa o resíduo tocar o solo).
// modo: 'clique' usa os botões; 'teclado', as teclas 1 a 3 e o Enter.
export async function jogarCongo(page, estrategia, { modo = 'clique' } = {}) {
  const raiz = page.locator('.m2-jogo');
  for (let passo = 0; passo < 600; passo++) {
    if (await cenaDoResultado(page).count()) return;
    const estado = await raiz.getAttribute('data-estado');
    if (estado === 'intervalo') {
      if (modo === 'teclado') await page.keyboard.press('Enter');
      else await clicar(page, '.m2-continuar');
    } else if (estado === 'caindo' && estrategia !== 'esperar') {
      const item = await raiz.getAttribute('data-item');
      const certo = COLETOR_NO_CONGO[item];
      expect(certo, `resíduo sem coletor no teste: ${item}`).toBeTruthy();
      const alvo = estrategia === 'acertar' ? certo : (certo === 'metal' ? 'perigoso' : 'metal');
      if (modo === 'teclado') await page.keyboard.press(String(ORDEM_NO_CONGO.indexOf(alvo) + 1));
      else await clicar(page, `.m2-coletor[data-coletor="${alvo}"]`);
    }
    await page.clock.runFor(350);
  }
  throw new Error('a partida do Congo não terminou');
}

// Joga só até a pausa depois da onda 1, acertando tudo.
export async function chegarAoIntervalo(page) {
  const raiz = page.locator('.m2-jogo');
  for (let passo = 0; passo < 100; passo++) {
    const estado = await raiz.getAttribute('data-estado');
    if (estado === 'intervalo') return;
    if (estado === 'caindo') {
      const item = await raiz.getAttribute('data-item');
      await clicar(page, `.m2-coletor[data-coletor="${COLETOR_NO_CONGO[item]}"]`);
    }
    await page.clock.runFor(350);
  }
  throw new Error('a onda 1 não terminou');
}
