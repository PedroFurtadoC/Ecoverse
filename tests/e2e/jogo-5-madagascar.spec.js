import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarMadagascar, lerEstado, criarControle, tocar } from './apoio/partida-5.js';

const raiz = (page) => page.locator('.m5-jogo');
const vidas = (page) => page.locator('.mg-hud__vidas');
const itemDoHud = (page, id) => page.locator(`.mg-hud__item[data-hud="${id}"] dd`);

// Uma partida são centenas de passos do jogador automático. Gravar o trace de
// cada um deixava o fechamento do navegador mais lento que o próprio teste.
test.use({ trace: 'off' });

// Quem já fez as missões 1 a 4: a missão 5 fica liberada fora do modo de teste.
const SAVE_ATE_A_4 = { energy: 3, coins: 40, completed: [1, 2, 3, 4], achievements: ['first_mission'] };

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev } : { save: SAVE_ATE_A_4 });
  await abrirCardDaMissao(page, 5);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

// Contexto de celular com toque, com a mesma rede cercada da base.
async function celularComToque(browser, viewport) {
  const contexto = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await contexto.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
  return { contexto, page };
}

test.describe('missão 5, Madagascar', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
    });

    test.setTimeout(240_000);

    test('soltar os 8 animais pelo teclado, sem perder vida, vence, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText('Liberte os 8 animais presos nas redes');
      await jogarMadagascar(page, 'vencer');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Os 8 animais estão livres!');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Animais livres' }).locator('dd')).toHaveText('8 de 8');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('FAO e UNEP, 2009');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Nenhum animal ficou preso nas redes.');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 14 · Vida na Água', 'ODS 12 · Consumo Responsável']);
      await expect(raiz(page)).toHaveAttribute('data-fim', 'vitoria');

      const total = Number(await cena.locator('.mg-resultado__numero dd').first().textContent());
      expect(total).toBeGreaterThanOrEqual(800);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('5/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3, 4, 5]);
      expect(save.perfectMinigames).toBe(1);
      expect(Number(await page.evaluate(() => localStorage.getItem('m5_best_score')))).toBe(total);
      expect(await page.evaluate(() => localStorage.getItem('m5_completed'))).toBe('true');
    });

    test('ficar no fundo sem subir: o ar acaba, a derrota diz que foi o ar e a energia volta', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('0');
      await jogarMadagascar(page, 'afundar', { passoMs: 500 });

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('O ar acabou.');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Os 8 animais continuam presos nas redes.');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('3');
      expect((await lerSave(page)).completed).toEqual([1, 2, 3, 4]);
    });

    test('ficar só na superfície: o ar não acaba, e a derrota é pelo tempo', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarMadagascar(page, 'boiar', { passoMs: 1000 });
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('O tempo acabou.');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Tempo restante' }).locator('dd')).toHaveText('0 s');
    });

    test('a rede à deriva tira vida, e a derrota por vidas diz que foi a rede', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarMadagascar(page, 'rede');
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('Você ficou preso na rede à deriva.');
      await expect(raiz(page)).toHaveAttribute('data-fim', 'vidas');
    });

    test('encostar no animal não basta: a rede só solta depois de um instante perto dele', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const comecou = await jogarMadagascar(page, 'vencer', { passoMs: 50, ate: (e) => e.soltando > 0 });
      expect(comecou.livres).toBe(0);
      expect(comecou.soltando).toBeLessThan(50);

      // Parado ali, a rede solta em menos de um segundo.
      const controle = criarControle(page);
      await controle.soltarTudo();
      await page.clock.runFor(1000);
      const depois = await lerEstado(page);
      expect(depois.livres).toBe(1);
      await expect(itemDoHud(page, 'livres')).toHaveText('1 de 8');
      await expect(page.locator('.mg-hud [role="progressbar"]')).toHaveAttribute('aria-valuenow', '13');
      await expect(page.locator('.mg-hud__aviso')).toContainText('livre!');
    });

    test('afundar logo na largada recolhe a rede de pesca do leito', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(3000);
      await expect(raiz(page)).toHaveAttribute('data-recolhidos', '1');
      await expect(itemDoHud(page, 'recolhidos')).toHaveText('1 de 12');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Rede de pesca recolhida');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
    });

    test('a pausa congela tudo, e a retomada continua de onde parou', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.keyboard.down('ArrowRight');
      await page.clock.runFor(1500);
      await page.keyboard.up('ArrowRight');
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const antes = await lerEstado(page);

      await page.clock.runFor(20000);
      const parado = await lerEstado(page);
      expect(parado.mergulhador).toEqual(antes.mergulhador);
      expect(parado.tempo).toBe(antes.tempo);
      expect(parado.ar).toBe(antes.ar);

      await clicar(page, '#mg-continuar');
      await expect(page.locator('#mg-cena')).toBeHidden();
      await page.clock.runFor(3000);
      const depois = await lerEstado(page);
      expect(depois.tempo).toBeLessThan(antes.tempo);
      expect(depois.tempo).toBeGreaterThanOrEqual(antes.tempo - 4);
      expect(depois.mergulhador[1]).toBeGreaterThan(antes.mergulhador[1]);
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarMadagascar(page, 'rede');
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'derrota');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(raiz(page)).toHaveAttribute('data-livres', '0');
      await expect(raiz(page)).toHaveAttribute('data-recolhidos', '0');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
      await expect(itemDoHud(page, 'tempo')).toHaveText('90 s');
      await expect(itemDoHud(page, 'ar')).toHaveText(/^(100|99)%$/);
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });
  });

  test.describe('toque e encaixe na tela', () => {
    // Cada teste abre o site do zero, às vezes num contexto de celular próprio.
    test.setTimeout(150_000);

    const TELAS = [
      { nome: 'celular de pé', viewport: { width: 375, height: 667 } },
      { nome: 'celular deitado', viewport: { width: 667, height: 375 } },
      { nome: 'celular grande de pé', viewport: { width: 393, height: 852 } },
      { nome: 'celular maior de pé', viewport: { width: 412, height: 915 } },
      { nome: 'tablet de pé', viewport: { width: 768, height: 1024 } },
      { nome: 'tablet deitado', viewport: { width: 1024, height: 768 } },
      { nome: 'notebook', viewport: { width: 1366, height: 768 } },
      { nome: 'monitor', viewport: { width: 1920, height: 1080 } }
    ];

    async function conferirEncaixe(page, viewport, { comBotoes }) {
      const canvas = await page.locator('.m5-canvas').boundingBox();
      expect(canvas.x).toBeGreaterThanOrEqual(0);
      expect(canvas.y).toBeGreaterThanOrEqual(0);
      expect(canvas.x + canvas.width).toBeLessThanOrEqual(viewport.width + 0.5);
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(viewport.height + 0.5);
      // O mundo inteiro, da superfície ao leito, cabe na altura do canvas;
      // ele precisa de altura para os animais não ficarem minúsculos.
      expect(canvas.height).toBeGreaterThan(Math.min(viewport.height * 0.45, 200));
      expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);

      const botoes = page.locator('.m5-botao');
      if (!comBotoes) {
        await expect(botoes.first()).toBeHidden();
        return;
      }
      const caixas = await botoes.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      expect(caixas).toHaveLength(3);
      const toca = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const areaDoCanvas = { left: canvas.x, top: canvas.y, right: canvas.x + canvas.width, bottom: canvas.y + canvas.height };
      for (const caixa of caixas) {
        expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
        expect(caixa.left).toBeGreaterThanOrEqual(0);
        expect(caixa.bottom).toBeLessThanOrEqual(viewport.height + 0.5);
        expect(caixa.right).toBeLessThanOrEqual(viewport.width + 0.5);
        expect(toca(caixa, areaDoCanvas), 'botão por cima do jogo').toBe(false);
      }
      for (let a = 0; a < caixas.length; a++) {
        for (let b = a + 1; b < caixas.length; b++) expect(toca(caixas[a], caixas[b]), `botões ${a} e ${b}`).toBe(false);
      }
    }

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): o jogo inteiro cabe, sem rolar`, async ({ page }) => {
        await page.setViewportSize(tela.viewport);
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 5);
        await iniciarMissao(page);
        await conferirEncaixe(page, tela.viewport, { comBotoes: false });
      });
    }

    for (const viewport of [{ width: 667, height: 375 }, { width: 375, height: 667 }, { width: 1024, height: 768 }]) {
      test(`com toque em ${viewport.width}×${viewport.height}, os botões têm tamanho de dedo e ficam fora do jogo`, async ({ browser }) => {
        const { contexto, page } = await celularComToque(browser, viewport);
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 5);
        await page.locator('#btn-start-mission').tap();
        await page.locator('#mg-jogar').tap();
        await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
        await conferirEncaixe(page, viewport, { comBotoes: true });
        await contexto.close();
      });
    }

    test('um toque simples no botão da direita, sem arrastar, move o mergulhador', async ({ browser }) => {
      const { contexto, page } = await celularComToque(browser, { width: 667, height: 375 });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 5);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      const [x0] = (await lerEstado(page)).mergulhador;
      await page.locator('.m5-botao[data-acao="direita"]').tap();
      await expect.poll(async () => (await lerEstado(page)).mergulhador[0]).toBeGreaterThan(x0);
      await expect(page.locator('.m5-botao--ativo')).toHaveCount(0);
      await contexto.close();
    });

    test('dois dedos ao mesmo tempo (direita e subir) funcionam, andar no fundo não sobe e o cancelamento do sistema solta os botões', async ({ browser }) => {
      const { contexto, page } = await celularComToque(browser, { width: 667, height: 375 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 5);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await congelarRelogio(page);

      // Sem nada apertado, afunda até o leito.
      await page.clock.runFor(3000);
      const noFundo = (await lerEstado(page)).mergulhador;

      // Só a direita: anda pelo leito sem subir.
      await tocar(page, 'direita', 'pointerdown');
      await page.clock.runFor(800);
      const andando = (await lerEstado(page)).mergulhador;
      expect(andando[0]).toBeGreaterThan(noFundo[0] + 40);
      expect(andando[1]).toBe(noFundo[1]);

      // Direita e subir juntos, com dois dedos.
      await tocar(page, 'nadar', 'pointerdown', { primario: false });
      await page.clock.runFor(800);
      const subindo = (await lerEstado(page)).mergulhador;
      expect(subindo[0]).toBeGreaterThan(andando[0] + 40);
      expect(subindo[1]).toBeLessThan(andando[1] - 40);
      await expect(page.locator('.m5-botao--ativo')).toHaveCount(2);

      // O sistema cancela os dois toques: nada fica preso, e ele afunda.
      await tocar(page, 'direita', 'pointercancel');
      await tocar(page, 'nadar', 'pointercancel', { primario: false });
      await expect(page.locator('.m5-botao--ativo')).toHaveCount(0);
      await page.clock.runFor(400);
      const parou = (await lerEstado(page)).mergulhador;
      await page.clock.runFor(800);
      const depois = (await lerEstado(page)).mergulhador;
      expect(depois[0] - parou[0]).toBeLessThan(6);
      expect(depois[1]).toBeGreaterThan(parou[1]);
      await contexto.close();
    });

    test('pelos botões da tela, em aparelho de toque, também dá para vencer', async ({ browser }) => {
      // Partida inteira, com um evento de dedo por botão a cada passo: é o teste mais longo.
      test.setTimeout(300_000);
      const { contexto, page } = await celularComToque(browser, { width: 667, height: 375 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 5);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await congelarRelogio(page);
      await jogarMadagascar(page, 'vencer', { modo: 'botoes', passoMs: 150 });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ page }) => {
      await page.setViewportSize({ width: 667, height: 375 });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 5);
      await iniciarMissao(page);
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(600);
      await page.keyboard.up('ArrowRight');
      const deitado = await page.locator('.m5-canvas').boundingBox();
      const antes = await lerEstado(page);

      await page.setViewportSize({ width: 375, height: 667 });
      await expect.poll(async () => (await page.locator('.m5-canvas').boundingBox()).width).toBeLessThan(380);
      const dePe = await page.locator('.m5-canvas').boundingBox();
      expect(dePe.width).not.toBeCloseTo(deitado.width, 0);
      expect(dePe.y + dePe.height).toBeLessThanOrEqual(667.5);
      const depois = await lerEstado(page);
      expect(depois.estado).toBe('jogando');
      expect(Math.abs(depois.mergulhador[0] - antes.mergulhador[0])).toBeLessThan(80);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 5);
      await iniciarMissao(page);
      const [x0] = (await lerEstado(page)).mergulhador;
      await page.keyboard.down('ArrowRight');
      await expect.poll(async () => (await lerEstado(page)).mergulhador[0]).toBeGreaterThan(x0 + 30);
      await page.keyboard.up('ArrowRight');
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
    });
  });
});
