import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarCongo, chegarAoIntervalo, COLETOR_NO_CONGO } from './apoio/partida-2.js';

const raiz = (page) => page.locator('.m2-jogo');
const vidas = (page) => page.locator('.mg-hud__vidas');
const pontos = (page) => page.locator('.mg-hud__item[data-hud="pontos"] dd');

// Quem já fez a missão 1: a missão 2 fica liberada fora do modo de teste.
const SAVE_COM_MISSAO_1 = { energy: 3, coins: 10, completed: [1], achievements: ['first_mission'] };

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev } : { save: SAVE_COM_MISSAO_1 });
  await abrirCardDaMissao(page, 2);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

async function acertarDaVez(page) {
  const item = await raiz(page).getAttribute('data-item');
  await clicar(page, `.m2-coletor[data-coletor="${COLETOR_NO_CONGO[item]}"]`);
}

test.describe('missão 2, Bacia do Congo', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
    });

    test('acertar todos passa pelas cinco ondas, vence, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await jogarCongo(page, 'acertar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Congo mais seguro!');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Onda' }).locator('dd')).toHaveText('5 de 5');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Acertos' }).locator('dd')).toHaveText('20 de 20');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('logística reversa');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('não ficaram no solo');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 12 · Consumo Responsável']);

      const total = Number(await cena.locator('.mg-resultado__numero dd').first().textContent());
      expect(total).toBeGreaterThanOrEqual(200);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('2/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2]);
      expect(save.perfectMinigames).toBe(1);
      expect(Number(await page.evaluate(() => localStorage.getItem('m2_best_score')))).toBe(total);
      expect(await page.evaluate(() => localStorage.getItem('m2_completed'))).toBe('true');
    });

    test('jogar pelo teclado, com as teclas 1, 2 e 3 e o Enter na pausa, também vence', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarCongo(page, 'acertar', { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('errar todos acaba com as vidas na hora, mostra onde cada resíduo vai e devolve a energia', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarCongo(page, 'errar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('As vidas acabaram.');
      // Cinco erros na onda 1 e na 2: as vidas acabam antes de as ondas acabarem.
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Acertos' }).locator('dd')).toHaveText('0 de 5');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar:');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('vai no coletor de');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('3');
      expect((await lerSave(page)).completed).toEqual([1]);
    });

    test('resíduo que toca o solo custa uma vida, conta como erro e a dica é a dele', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      // Primeiro um erro de coletor, para a dica antiga existir.
      const primeiro = await raiz(page).getAttribute('data-item');
      const errado = COLETOR_NO_CONGO[primeiro] === 'metal' ? 'perigoso' : 'metal';
      await clicar(page, `.m2-coletor[data-coletor="${errado}"]`);
      for (let i = 0; i < 10 && (await raiz(page).getAttribute('data-vez')) !== '2'; i++) await page.clock.runFor(300);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 4 de 5');

      // Agora deixa o segundo cair: onda 1 leva 400 quadros, uns 6,7 s.
      const segundo = await raiz(page).getAttribute('data-item');
      await page.clock.runFor(7000);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 5');
      const aviso = page.locator('.mg-hud__aviso');
      await expect(aviso).toContainText('tocou o solo');
      const certo = { metal: 'metal', eletronico: 'resíduo eletrônico', perigoso: 'resíduo perigoso' }[COLETOR_NO_CONGO[segundo]];
      await expect(aviso).toContainText(`Ia no coletor de ${certo}`);
    });

    test('a pausa entre ondas é pausa de verdade, e o "Continuar" segue para a onda 2', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText('Separe os 20 resíduos sem perder as 5 vidas');
      await chegarAoIntervalo(page);

      const painel = page.locator('.m2-intervalo');
      await expect(painel).toBeVisible();
      await expect(painel).toContainText('GEM 2024');
      const vez = await raiz(page).getAttribute('data-vez');
      const placar = await pontos(page).textContent();

      // Na pausa nada cai e os coletores não respondem.
      await page.clock.runFor(5000);
      await clicar(page, '.m2-coletor[data-coletor="metal"]');
      await page.keyboard.press('2');
      await page.clock.runFor(500);
      await expect(raiz(page)).toHaveAttribute('data-estado', 'intervalo');
      expect(await raiz(page).getAttribute('data-vez')).toBe(vez);
      await expect(pontos(page)).toHaveText(placar);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');

      await clicar(page, '.m2-continuar');
      await expect(painel).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'caindo');
      await expect(raiz(page)).toHaveAttribute('data-onda', '2');
      await expect(page.locator('.mg-hud__item[data-hud="onda"] dd')).toHaveText('2 de 5');
    });

    test('sem o "Continuar", a pausa entre ondas acaba sozinha', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await chegarAoIntervalo(page);
      await page.clock.runFor(9500);
      await expect(raiz(page)).toHaveAttribute('data-onda', '2');
      await expect(raiz(page)).toHaveAttribute('data-estado', /caindo|resultado/);
    });

    test('a pausa do jogo congela a queda, e a retomada continua de onde parou', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(2000);
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const vez = await raiz(page).getAttribute('data-vez');

      // Parado, o resíduo nunca chega ao solo.
      await page.clock.runFor(20000);
      expect(await raiz(page).getAttribute('data-vez')).toBe(vez);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await expect(raiz(page)).toHaveAttribute('data-estado', 'caindo');

      await clicar(page, '#mg-continuar');
      await expect(page.locator('#mg-cena')).toBeHidden();
      // Faltavam uns 4,7 s de queda.
      await page.clock.runFor(3500);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await page.clock.runFor(2000);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 4 de 5');
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarCongo(page, 'errar');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'caindo');
      await expect(raiz(page)).toHaveAttribute('data-onda', '1');
      await expect(raiz(page)).toHaveAttribute('data-vez', '1');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await expect(pontos(page)).toHaveText('0');
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });

    test('o objetivo fica na tela, e o progresso acompanha os resíduos já separados', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const barra = page.locator('.mg-hud [role="progressbar"]');
      await expect(barra).toHaveAttribute('aria-valuenow', '0');
      await acertarDaVez(page);
      await page.clock.runFor(900);
      await expect(pontos(page)).toHaveText('10');
      await expect(barra).toHaveAttribute('aria-valuenow', '5');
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
        await page.clock.install();
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 2);
        await iniciarMissao(page);
        await congelarRelogio(page);

        const canvas = await page.locator('.m2-canvas').boundingBox();
        expect(canvas.x).toBeGreaterThanOrEqual(0);
        expect(canvas.y).toBeGreaterThanOrEqual(0);
        expect(canvas.x + canvas.width).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        expect(canvas.y + canvas.height).toBeLessThanOrEqual(tela.viewport.height + 0.5);
        expect(canvas.height).toBeGreaterThan(tela.viewport.height * 0.55);

        const caixas = await page.locator('.m2-coletor').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        expect(caixas).toHaveLength(3);
        for (const caixa of caixas) {
          expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
          expect(caixa.bottom).toBeLessThanOrEqual(tela.viewport.height + 0.5);
          expect(caixa.right).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        }
        for (let a = 0; a < caixas.length; a++) {
          for (let b = a + 1; b < caixas.length; b++) {
            const sobrepoe = caixas[a].left < caixas[b].right - 1 && caixas[b].left < caixas[a].right - 1
              && caixas[a].top < caixas[b].bottom - 1 && caixas[b].top < caixas[a].bottom - 1;
            expect(sobrepoe, `coletores ${a} e ${b}`).toBe(false);
          }
        }
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);

        // A pausa entre ondas também cabe, com o "Continuar" inteiro na tela.
        await chegarAoIntervalo(page);
        const continuar = await page.locator('.m2-continuar').boundingBox();
        expect(continuar.height).toBeGreaterThanOrEqual(44);
        expect(continuar.y + continuar.height).toBeLessThanOrEqual(tela.viewport.height + 0.5);
        expect(continuar.x + continuar.width).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        const cartao = page.locator('.m2-intervalo__cartao');
        expect(await cartao.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      });
    }

    test('um toque simples no coletor, sem arrastar, separa o resíduo', async ({ browser }) => {
      const contexto = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 2);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'caindo');

      const primeiro = await raiz(page).getAttribute('data-item');
      await page.locator(`.m2-coletor[data-coletor="${COLETOR_NO_CONGO[primeiro]}"]`).tap();
      await expect(page.locator('.mg-hud__aviso')).toContainText('Certo:', { timeout: 5000 });
      // E o toque seguinte vai para o coletor tocado.
      await expect(raiz(page)).toHaveAttribute('data-vez', '2', { timeout: 8000 });
      await expect(raiz(page)).toHaveAttribute('data-estado', 'caindo');
      const segundo = await raiz(page).getAttribute('data-item');
      await page.locator(`.m2-coletor[data-coletor="${COLETOR_NO_CONGO[segundo]}"]`).tap();
      await expect(pontos(page)).toHaveText('20', { timeout: 5000 });
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 852 });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 2);
      await iniciarMissao(page);
      const vez = await raiz(page).getAttribute('data-vez');
      const dePe = await page.locator('.m2-coletor').first().boundingBox();

      await page.setViewportSize({ width: 852, height: 393 });
      await expect.poll(async () => (await page.locator('.m2-canvas').boundingBox()).width).toBeGreaterThan(800);
      const deitado = await page.locator('.m2-coletor').first().boundingBox();
      expect(deitado.width).not.toBeCloseTo(dePe.width, 0);
      expect(deitado.y + deitado.height).toBeLessThanOrEqual(393.5);
      expect(await raiz(page).getAttribute('data-vez')).toBe(vez);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      const canvas = await page.locator('.m2-canvas').boundingBox();
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(393.5);
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 2);
      await iniciarMissao(page);
      await acertarDaVez(page);
      await expect(pontos(page)).toHaveText('10', { timeout: 5000 });
    });
  });
});
