import { test, expect, abrirSite, marcador, recarregar } from './apoio/base.js';

const CHAVE = 'ecoverse_globo_qualidade';
const qualidade = (page) => page.evaluate(() => document.documentElement.dataset.globo);
const larguraDoCanvas = (page) => page.evaluate(() => document.querySelector('#globe-wrapper canvas').width);

test.describe('globo: qualidade ajustada ao aparelho', () => {
  test('aparelho lento: a resolução desce sozinha, e a escolha vale na visita seguinte', async ({ page }) => {
    test.setTimeout(120_000);
    // Um aparelho que só entrega uns 15 quadros por segundo.
    await page.addInitScript(() => {
      window.requestAnimationFrame = (aoDesenhar) => setTimeout(() => aoDesenhar(performance.now()), 66);
      window.cancelAnimationFrame = (id) => clearTimeout(id);
    });
    await abrirSite(page);
    // Com placa de vídeo o globo abre em resolução cheia. Sem ela (o servidor
    // dos testes desenha pela CPU), já abre dois degraus abaixo.
    const inicial = await qualidade(page);
    expect(['alta', 'baixa']).toContain(inicial);
    const noComeco = await larguraDoCanvas(page);

    await expect.poll(() => qualidade(page), { timeout: 60_000, intervals: [500] }).toBe('minima');
    const noFim = await larguraDoCanvas(page);
    expect(noFim).toBeLessThan(noComeco);
    expect(noFim).toBeLessThanOrEqual(Math.ceil(1366 * 0.4) + 1);
    // O que é HTML continua no lugar e nítido: só o desenho do planeta muda.
    await expect(marcador(page, 1)).toBeAttached();
    expect((await page.locator('#globe-wrapper canvas').boundingBox()).width).toBe(1366);
    expect(JSON.parse(await page.evaluate((chave) => localStorage.getItem(chave), CHAVE)).degrau).toBe(3);

    await recarregar(page);
    expect(await qualidade(page)).toBe('minima');
  });

  test('o degrau guardado é respeitado ao abrir, e um valor estragado é ignorado', async ({ page }) => {
    await abrirSite(page, { extras: { [CHAVE]: JSON.stringify({ degrau: 1, quando: Date.now() }) } });
    expect(await qualidade(page)).toBe('media');

    await page.evaluate((chave) => localStorage.setItem(chave, '{"degrau":"x"}'), CHAVE);
    await recarregar(page);
    expect(['alta', 'baixa']).toContain(await qualidade(page));
  });
});

// Centro do pino da missão na tela, ou null se o marcador saiu da face visível.
const xDoPino = (page, missao) => page.evaluate((id) => {
  const pino = document.querySelector(`.globe-marker[aria-label^="Missão ${id},"] .gm-pin`);
  if (!pino) return null;
  const caixa = pino.getBoundingClientRect();
  return Math.round(caixa.x + caixa.width / 2);
}, missao);

test.describe('globo: balanço em torno da missão da vez', () => {
  test('o globo vai e volta, e a missão que dá para jogar não sai da tela', async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 412, height: 915 });
    await abrirSite(page);

    // O giro inverte quando passa da abertura. Com o globo girando sem parar,
    // como era antes, o marcador só andaria para um lado até sumir.
    const leituras = [await xDoPino(page, 1)];
    let viradas = 0;
    let sentido = 0;
    const prazo = Date.now() + 120_000;
    while (viradas < 2 && Date.now() < prazo) {
      await page.waitForTimeout(2000);
      const x = await xDoPino(page, 1);
      expect(x, 'marcador da missão 1 na face visível').not.toBeNull();
      expect(x).toBeGreaterThan(40);
      expect(x).toBeLessThan(372);
      const passo = Math.sign(x - leituras.at(-1));
      if (passo !== 0 && sentido !== 0 && passo !== sentido) viradas++;
      if (passo !== 0) sentido = passo;
      leituras.push(x);
    }
    expect(viradas, `posições do marcador: ${leituras.join(' ')}`).toBeGreaterThanOrEqual(2);
  });

  test('quem arrasta o globo fica com ele onde deixou', async ({ page }) => {
    await abrirSite(page);
    const y = 600;
    expect(await page.evaluate((y) => document.elementFromPoint(700, y)?.tagName, y)).toBe('CANVAS');
    await page.mouse.move(700, y);
    await page.mouse.down();
    await page.mouse.move(640, y, { steps: 5 });
    await page.mouse.up();
    // O arrasto tem inércia, e ela dura mais em máquina lenta: espera duas
    // leituras iguais antes de comparar. Com o balanço ligado isso nunca viria.
    let parado = await xDoPino(page, 1);
    await expect.poll(async () => {
      await page.waitForTimeout(1000);
      const anterior = parado;
      parado = await xDoPino(page, 1);
      return parado !== null && parado === anterior;
    }, { timeout: 20_000, intervals: [0] }).toBe(true);
    await page.waitForTimeout(4000);
    expect(Math.abs((await xDoPino(page, 1)) - parado)).toBeLessThanOrEqual(1);
  });

  test('com movimento reduzido o globo abre parado', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirSite(page);
    const parado = await xDoPino(page, 1);
    await page.waitForTimeout(4000);
    expect(await xDoPino(page, 1)).toBe(parado);
  });
});

test.describe('globo: marcadores das missões', () => {
  test('só a missão que dá para jogar mostra o nome; as outras mostram com o mouse ou o foco', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirSite(page);
    const aberta = marcador(page, 1);
    await expect(aberta.locator('.gm-label')).toBeVisible();
    await expect(aberta.locator('.gm-label')).toHaveText('Plásticos no rio Amazonas');

    const bloqueada = page.locator('.globe-marker.locked').first();
    await expect(bloqueada).toBeAttached();
    await expect(bloqueada.locator('.gm-label')).toBeHidden();
    await expect(bloqueada.locator('.gm-location')).toBeHidden();
    // O nome continua no rótulo para quem usa leitor de tela.
    await expect(bloqueada).toHaveAttribute('aria-label', /^Missão \d, .+, bloqueada$/);

    await bloqueada.locator('.gm-pin').hover();
    await expect(bloqueada.locator('.gm-label')).toBeVisible();
    await page.mouse.move(5, 400);
    await expect(bloqueada.locator('.gm-label')).toBeHidden();

    await bloqueada.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(bloqueada).toBeFocused();
    await expect(bloqueada.locator('.gm-label')).toBeVisible();
  });

  test('missão concluída guarda o nome para o mouse, e a seguinte passa a mostrar o dela', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirSite(page, { save: { energy: 3, coins: 10, completed: [1], achievements: ['first_mission', 'minigame_perfect'] } });
    // A câmera abre na missão 2, na África; a 1 pode estar do outro lado.
    const seguinte = marcador(page, 2);
    await expect(seguinte).toBeAttached();
    await expect(seguinte.locator('.gm-label')).toBeVisible();
    const concluidas = page.locator('.globe-marker.complete');
    if (await concluidas.count()) await expect(concluidas.first().locator('.gm-label')).toBeHidden();
  });
});
