import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { jogarAmazonia, congelarRelogio, cenaDoResultado, clicar, COLETOR_NA_AMAZONIA } from './apoio/partidas.js';

const raiz = (page) => page.locator('.m1-jogo');

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, { dev });
  await abrirCardDaMissao(page, 1);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

test.describe('missão 1, Amazônia', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
    });

    test('acertar todos vence, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await jogarAmazonia(page, 'acertar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Rio mais limpo!');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('O problema:');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('não chegaram ao igarapé');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 6 · Água Potável e Saneamento', 'ODS 12 · Consumo Responsável']);

      const pontos = Number(await cena.locator('.mg-resultado__numero dd').first().textContent());
      expect(pontos).toBeGreaterThanOrEqual(60);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('1/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1]);
      expect(save.coins).toBe(10);
      expect(save.perfectMinigames).toBe(1);
      expect(save.achievements).toEqual(expect.arrayContaining(['first_mission', 'minigame_perfect']));
      expect(Number(await page.evaluate(() => localStorage.getItem('m1_best_score')))).toBe(pontos);
    });

    test('jogar pelo teclado, com as teclas de 1 a 6, também vence', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarAmazonia(page, 'acertar', { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('errar todos acaba com as vidas, mostra onde cada resíduo vai e devolve a energia', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('2');
      await jogarAmazonia(page, 'errar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('As vidas acabaram.');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar:');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('vai no coletor de');
      // Na derrota, a nova tentativa é o botão principal.
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('3');
      expect((await lerSave(page)).completed ?? []).toEqual([]);
    });

    test('resíduo que ninguém separa escapa para o igarapé e custa uma vida', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const vidas = page.locator('.mg-hud__vidas');
      await expect(vidas).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      // Anda aos poucos até a vida cair: o aviso da fuga dura pouco mais de um
      // segundo, até o próximo resíduo ser anunciado.
      for (let i = 0; i < 40 && (await vidas.getAttribute('aria-label')) !== 'Vidas: 4 de 5'; i++) {
        await page.clock.runFor(250);
      }
      await expect(vidas).toHaveAttribute('aria-label', 'Vidas: 4 de 5');
      await expect(page.locator('.mg-hud__aviso')).toContainText('escapou para o igarapé');
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarAmazonia(page, 'errar');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'derivando');
      await expect(page.locator('.mg-hud__vidas')).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await expect(page.locator('.mg-hud__item[data-hud="pontos"] dd')).toHaveText('0');
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });

    test('quem venceu e saiu no meio da revanche continua com a missão concluída', async ({ page }) => {
      await abrirPartida(page);
      await jogarAmazonia(page, 'acertar');
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');

      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(1000);
      await clicar(page, '#mg-exit-btn');
      await clicar(page, '#mg-sair-da-partida');
      await page.clock.resume();

      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('1/8');
      expect((await lerSave(page)).completed).toEqual([1]);
    });

    test('o tempo e o objetivo ficam na tela, e o progresso acompanha os pontos', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText('Faça 60 pontos antes de o tempo acabar');
      const barra = page.locator('.mg-hud [role="progressbar"]');
      await expect(barra).toHaveAttribute('aria-valuenow', '0');

      // Um acerto: 10 pontos de 60.
      const residuo = await raiz(page).getAttribute('data-residuo');
      await clicar(page, `.m1-coletor[data-coletor="${COLETOR_NA_AMAZONIA[residuo]}"]`);
      await page.clock.runFor(900);
      await expect(page.locator('.mg-hud__item[data-hud="pontos"] dd')).toHaveText('10');
      await expect(barra).toHaveAttribute('aria-valuenow', '17');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Certo:');
    });
  });

  test.describe('toque e encaixe na tela', () => {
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

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e cada coletor tem tamanho de dedo`, async ({ page }) => {
        await page.setViewportSize(tela.viewport);
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 1);
        await iniciarMissao(page);

        const canvas = await page.locator('.m1-canvas').boundingBox();
        expect(canvas.x).toBeGreaterThanOrEqual(0);
        expect(canvas.y).toBeGreaterThanOrEqual(0);
        expect(canvas.x + canvas.width).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        expect(canvas.y + canvas.height).toBeLessThanOrEqual(tela.viewport.height + 0.5);
        // O jogo ocupa pelo menos 70% da altura que sobra abaixo da barra.
        expect(canvas.height).toBeGreaterThan(tela.viewport.height * 0.55);

        const caixas = await page.locator('.m1-coletor').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        expect(caixas).toHaveLength(6);
        for (const caixa of caixas) {
          expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
          expect(caixa.bottom).toBeLessThanOrEqual(tela.viewport.height + 0.5);
          expect(caixa.right).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        }
        // Nenhum coletor por cima de outro.
        for (let a = 0; a < caixas.length; a++) {
          for (let b = a + 1; b < caixas.length; b++) {
            const sobrepoe = caixas[a].left < caixas[b].right - 1 && caixas[b].left < caixas[a].right - 1
              && caixas[a].top < caixas[b].bottom - 1 && caixas[b].top < caixas[a].bottom - 1;
            expect(sobrepoe, `coletores ${a} e ${b}`).toBe(false);
          }
        }
        // Nada de rolagem: a página do jogo é do tamanho da tela.
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);
      });
    }

    test('um toque simples no coletor, sem arrastar, arremessa o resíduo', async ({ browser }) => {
      const contexto = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 1);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'derivando');

      await page.locator('.m1-coletor[data-coletor="glass"]').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', /voando|resultado/);
      // E o toque seguinte vai para o coletor tocado, não para o anterior.
      await expect(raiz(page)).toHaveAttribute('data-estado', 'derivando', { timeout: 8000 });
      const vidasAntes = await page.locator('.mg-hud__vidas').getAttribute('aria-label');
      const residuo = await raiz(page).getAttribute('data-residuo');
      await page.locator(`.m1-coletor[data-coletor="${COLETOR_NA_AMAZONIA[residuo]}"]`).tap();
      await expect(page.locator('.mg-hud__aviso')).toContainText('Certo:', { timeout: 5000 });
      expect(await page.locator('.mg-hud__vidas').getAttribute('aria-label')).toBe(vidasAntes);
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 852 });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 1);
      await iniciarMissao(page);
      const vez = await raiz(page).getAttribute('data-vez');
      const dePe = await page.locator('.m1-coletor').first().boundingBox();

      await page.setViewportSize({ width: 852, height: 393 });
      await expect.poll(async () => (await page.locator('.m1-canvas').boundingBox()).width).toBeGreaterThan(800);
      const deitado = await page.locator('.m1-coletor').first().boundingBox();
      expect(deitado.width).not.toBeCloseTo(dePe.width, 0);
      expect(await raiz(page).getAttribute('data-vez')).toBe(vez);
      await expect(page.locator('.mg-hud__vidas')).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      const canvas = await page.locator('.m1-canvas').boundingBox();
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(393.5);
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 1);
      await iniciarMissao(page);
      const residuo = await raiz(page).getAttribute('data-residuo');
      await page.locator(`.m1-coletor[data-coletor="${COLETOR_NA_AMAZONIA[residuo]}"]`).click();
      await expect(page.locator('.mg-hud__item[data-hud="pontos"] dd')).toHaveText('10', { timeout: 5000 });
    });
  });
});
