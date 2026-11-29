import { expect } from './base.js';
import { cenaDoResultado, clicar } from './partidas.js';

// Jogador automático da missão 8 (Cordilheira dos Andes). Os resíduos na
// trilha são botões com o sprite em data-residuo; a raiz diz em data-alvo
// sobre qual resíduo as teclas 1, 2 e 3 vão agir. O jogador toca no resíduo e
// depois no coletor, ou usa as teclas, como uma pessoa faria.

export const COLETOR_NOS_ANDES = {
  'waste-plastic-bag': 'plastic',
  'waste-plastic-pet': 'plastic',
  'waste-metal-can': 'metal',
  'waste-apple-core': 'organic',
  'waste-banana-peel': 'organic'
};

export const ORDEM_NOS_ANDES = ['plastic', 'metal', 'organic'];

export const coletorErrado = (certo) => (certo === 'plastic' ? 'metal' : 'plastic');

// estrategia: 'acertar', 'errar', 'esperar' (não faz nada) ou 'um-erro'
// (erra o primeiro resíduo e acerta todos os outros).
// modo: 'clique' toca no resíduo e no coletor; 'teclado' usa as teclas 1 a 3.
export async function jogarAndes(page, estrategia = 'acertar', { modo = 'clique', passoMs = 400 } = {}) {
  const raiz = page.locator('.m8-jogo');
  let erros = 0;
  for (let passo = 0; passo < 400; passo++) {
    if (await cenaDoResultado(page).count()) return;
    if (estrategia !== 'esperar' && (await raiz.getAttribute('data-estado')) === 'jogando') {
      for (let vez = 0; vez < 10; vez++) {
        const errar = estrategia === 'errar' || (estrategia === 'um-erro' && erros === 0);
        let tipo;
        if (modo === 'teclado') {
          tipo = await raiz.getAttribute('data-alvo');
          if (!tipo) break;
        } else {
          const item = page.locator('.m8-residuo[data-estado="chao"]').first();
          if (!(await item.count())) break;
          tipo = await item.getAttribute('data-residuo');
          await item.click({ force: true });
        }
        const certo = COLETOR_NOS_ANDES[tipo];
        expect(certo, `resíduo sem coletor no teste: ${tipo}`).toBeTruthy();
        const alvo = errar ? coletorErrado(certo) : certo;
        if (modo === 'teclado') await page.keyboard.press(String(ORDEM_NOS_ANDES.indexOf(alvo) + 1));
        else await clicar(page, `.m8-coletor[data-coletor="${alvo}"]`);
        if (errar) {
          erros++;
          break;
        }
        if (await cenaDoResultado(page).count()) return;
      }
    }
    await page.clock.runFor(passoMs);
  }
  throw new Error('a partida dos Andes não terminou');
}

// Avança o relógio até haver pelo menos `quantos` resíduos no chão.
export async function esperarResiduos(page, quantos = 1) {
  const raiz = page.locator('.m8-jogo');
  for (let passo = 0; passo < 80; passo++) {
    if (Number(await raiz.getAttribute('data-no-chao')) >= quantos) return;
    await page.clock.runFor(250);
  }
  throw new Error(`nenhum turista deixou ${quantos} resíduo(s)`);
}
