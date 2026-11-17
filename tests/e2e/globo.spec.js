import { test, expect, abrirSite, marcador } from './apoio/base.js';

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
    expect(await qualidade(page)).toBe('alta');
    const cheia = await larguraDoCanvas(page);

    await expect.poll(() => qualidade(page), { timeout: 60_000, intervals: [500] }).toBe('minima');
    expect(await larguraDoCanvas(page)).toBeLessThan(cheia * 0.5);
    // O que é HTML continua no lugar e nítido: só o desenho do planeta muda.
    await expect(marcador(page, 1)).toBeAttached();
    expect((await page.locator('#globe-wrapper canvas').boundingBox()).width).toBe(1366);
    expect(JSON.parse(await page.evaluate((chave) => localStorage.getItem(chave), CHAVE)).degrau).toBe(3);

    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    expect(await qualidade(page)).toBe('minima');
  });

  test('o degrau guardado é respeitado ao abrir, e um valor estragado é ignorado', async ({ page }) => {
    await abrirSite(page, { extras: { [CHAVE]: JSON.stringify({ degrau: 1, quando: Date.now() }) } });
    expect(await qualidade(page)).toBe('media');

    await page.evaluate((chave) => localStorage.setItem(chave, '{"degrau":"x"}'), CHAVE);
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    expect(['alta', 'baixa']).toContain(await qualidade(page));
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
