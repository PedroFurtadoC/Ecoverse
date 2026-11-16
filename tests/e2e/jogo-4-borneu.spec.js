import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { semearAleatorio, jogarBorneu, lerFloresta, celula } from './apoio/partida-4.js';

const raiz = (page) => page.locator('.m4-jogo');
// Quem já fez as missões 1 a 3 pode abrir a 4 de verdade.
const SAVE = { energy: 4, coins: 30, completed: [1, 2, 3], achievements: ['first_mission', 'missions_3'] };

async function abrirPartida(page, { dev = false, semente = 7 } = {}) {
  await semearAleatorio(page, semente);
  await abrirSite(page, dev ? { dev } : { save: SAVE });
  await abrirCardDaMissao(page, 4);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

const fotografia = (page) => page.evaluate(() => ({
  tempo: document.querySelector('.mg-hud__item[data-hud="tempo"] dd').textContent,
  celulas: [...document.querySelectorAll('.m4-celula')].map((b) => `${b.dataset.estado}${b.dataset.orangotango ?? ''}`).join(',')
}));

test.describe('missão 4, Bornéu', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      test.setTimeout(240_000);
      await page.clock.install();
    });

    test('segurar o fogo e recolher os resíduos vence, sem perder orangotango, e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await jogarBorneu(page, 'proteger');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Floresta de pé!');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Resíduo largado na mata alimenta o fogo');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Você recolheu');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 12 · Consumo Responsável', 'ODS 15 · Vida Terrestre']);
      const floresta = await cena.locator('.mg-resultado__numero dd').first().textContent();
      expect(parseInt(floresta, 10)).toBeGreaterThanOrEqual(40);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('4/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3, 4]);
      expect(save.perfectMinigames).toBe(1);
      expect(Number(await page.evaluate(() => localStorage.getItem('m4_best_score')))).toBeGreaterThan(0);
      expect(await page.evaluate(() => localStorage.getItem('m4_completed'))).toBe('true');
    });

    test('jogar só pelo teclado, com setas, Enter e as teclas de 1 a 4, também vence', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.keyboard.press('2');
      await expect(raiz(page)).toHaveAttribute('data-ferramenta', 'balde');
      await expect(page.locator('.m4-ferramenta[data-ferramenta="balde"]')).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('1');
      await expect(raiz(page)).toHaveAttribute('data-ferramenta', 'mao');

      // A primeira seta traz o foco para o cursor; as outras o movem.
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('.m4-celula:focus')).toHaveCount(1);
      const antes = await raiz(page).getAttribute('data-cursor');
      await page.keyboard.press('ArrowRight');
      expect(await raiz(page).getAttribute('data-cursor')).not.toBe(antes);

      await jogarBorneu(page, 'proteger', { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('deixar o fogo correr perde, mostra os resíduos que viraram combustível e devolve a energia', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarBorneu(page, 'nada');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('viraram combustível');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('4');
      expect((await lerSave(page)).completed).toEqual([1, 2, 3]);
    });

    test('a meta fica no HUD e a barra mostra a floresta de pé agora', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const pct = await raiz(page).getAttribute('data-floresta');
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText(`Floresta de pé: ${pct}% (meta 40%)`);
      await expect(page.locator('.mg-hud [role="progressbar"]')).toHaveAttribute('aria-valuenow', pct);

      // Recolher um resíduo devolve a célula para a floresta, e a barra sobe.
      const residuo = (await lerFloresta(page)).celulas.find((c) => c.estado === 'residuo');
      await clicar(page, `.m4-celula[data-linha="${residuo.lin}"][data-coluna="${residuo.col}"]`);
      await expect(page.locator('.mg-hud__aviso')).toContainText('Resíduo recolhido');
      expect(Number(await raiz(page).getAttribute('data-floresta'))).toBeGreaterThanOrEqual(Number(pct));
    });

    test('a barreira acaba, não conta como floresta e não vai em cima de resíduo', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await clicar(page, '.m4-ferramenta[data-ferramenta="barreira"]');
      const floresta = await lerFloresta(page);
      const residuo = floresta.celulas.find((c) => c.estado === 'residuo');
      await clicar(page, `.m4-celula[data-linha="${residuo.lin}"][data-coluna="${residuo.col}"]`);
      await expect(page.locator('.mg-hud__aviso')).toContainText('Recolha o resíduo primeiro');

      const antes = Number(await raiz(page).getAttribute('data-floresta'));
      const matas = floresta.celulas.filter((c) => c.estado === 'mata' && !c.orango).slice(-6);
      for (const alvo of matas) {
        await clicar(page, '.m4-ferramenta[data-ferramenta="barreira"]');
        await clicar(page, `.m4-celula[data-linha="${alvo.lin}"][data-coluna="${alvo.col}"]`);
      }
      await expect(page.locator('.m4-celula[data-estado="barreira"]')).toHaveCount(4);
      await expect(page.locator('.m4-ferramenta[data-ferramenta="barreira"]')).toHaveAttribute('aria-disabled', 'true');
      expect(Number(await raiz(page).getAttribute('data-floresta'))).toBeLessThan(antes);
    });

    test('a pausa congela o fogo e o relógio, e a partida continua depois', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(3000);
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-continuar')).toBeVisible();
      const parado = await fotografia(page);
      await page.clock.runFor(15000);
      expect(await fotografia(page)).toEqual(parado);

      await clicar(page, '#mg-continuar');
      await page.clock.runFor(3000);
      const depois = await fotografia(page);
      expect(parseInt(depois.tempo, 10)).toBeLessThan(parseInt(parado.tempo, 10));
    });

    test('"Tentar de novo" recomeça direto, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarBorneu(page, 'nada');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(page.locator('.mg-hud__vidas')).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await expect(page.locator('.mg-hud__item[data-hud="tempo"] dd')).toHaveText(/^(60|59) s$/);
      await expect(page.locator('.m4-ferramenta[data-ferramenta="balde"] .m4-ferramenta__qtd')).toHaveText('× 3');
      await expect(page.locator('.m4-ferramenta[data-ferramenta="barreira"]')).toHaveAttribute('aria-disabled', 'false');
      expect(Number(await raiz(page).getAttribute('data-floresta'))).toBeGreaterThan(70);
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });
  });

  test.describe('toque e encaixe na tela', () => {
    const TELAS = [
      { nome: 'celular de pé', viewport: { width: 375, height: 667 } },
      { nome: 'celular deitado', viewport: { width: 667, height: 375 } },
      { nome: 'celular grande de pé', viewport: { width: 393, height: 852 } },
      { nome: 'celular comprido de pé', viewport: { width: 412, height: 915 } },
      { nome: 'tablet de pé', viewport: { width: 768, height: 1024 } },
      { nome: 'tablet deitado', viewport: { width: 1024, height: 768 } },
      { nome: 'notebook', viewport: { width: 1366, height: 768 } },
      { nome: 'monitor', viewport: { width: 1920, height: 1080 } }
    ];

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e cada célula e ferramenta tem tamanho de dedo`, async ({ page }) => {
        await page.setViewportSize(tela.viewport);
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 4);
        await iniciarMissao(page);

        const alvos = await page.locator('.m4-celula, .m4-ferramenta').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        expect(alvos).toHaveLength(45 + 4);
        for (const caixa of alvos) {
          expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
          expect(caixa.left).toBeGreaterThanOrEqual(0);
          expect(caixa.top).toBeGreaterThanOrEqual(0);
          expect(caixa.bottom).toBeLessThanOrEqual(tela.viewport.height + 0.5);
          expect(caixa.right).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        }
        for (let a = 0; a < alvos.length; a++) {
          for (let b = a + 1; b < alvos.length; b++) {
            const sobrepoe = alvos[a].left < alvos[b].right - 1 && alvos[b].left < alvos[a].right - 1
              && alvos[a].top < alvos[b].bottom - 1 && alvos[b].top < alvos[a].bottom - 1;
            expect(sobrepoe, `alvos ${a} e ${b}`).toBe(false);
          }
        }
        // A meta cabe inteira no HUD, sem reticências.
        expect(await page.locator('.mg-hud__objetivo-texto').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);
      });
    }

    test('um toque simples no fogo, sem arrastar, apaga', async ({ browser }) => {
      const contexto = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 4);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');

      const fogo = page.locator('.m4-celula[data-estado="fogo"]').first();
      const lin = await fogo.getAttribute('data-linha');
      const col = await fogo.getAttribute('data-coluna');
      await fogo.tap();
      await expect(page.locator('.mg-hud__aviso')).toContainText(/Fogo apagado|Orangotango/);
      await expect(celula(page, { lin, col })).not.toHaveAttribute('data-estado', 'fogo');
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a grade', async ({ page }) => {
      await page.clock.install();
      await page.setViewportSize({ width: 393, height: 852 });
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(2000);
      await expect(raiz(page)).toHaveAttribute('data-orientacao', 'de-pe');
      const antes = await fotografia(page);
      const caixaDePe = await page.locator('.m4-celula').first().boundingBox();

      await page.setViewportSize({ width: 852, height: 393 });
      await expect(raiz(page)).toHaveAttribute('data-orientacao', 'deitada');
      expect(await fotografia(page)).toEqual(antes);
      const caixaDeitada = await page.locator('.m4-celula').first().boundingBox();
      expect(caixaDeitada.x).not.toBeCloseTo(caixaDePe.x, 0);
      for (const caixa of await page.locator('.m4-celula, .m4-ferramenta').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
        expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
        expect(caixa.bottom).toBeLessThanOrEqual(393.5);
      }
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 4);
      await iniciarMissao(page);
      await page.locator('.m4-celula[data-estado="fogo"]').first().click();
      await expect(page.locator('.mg-hud__aviso')).toContainText(/Fogo apagado|Orangotango/, { timeout: 5000 });
    });
  });
});
