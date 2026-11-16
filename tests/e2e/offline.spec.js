import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao } from './apoio/base.js';

// Estes testes precisam do service worker, que só existe no build.
test.use({ serviceWorkers: 'allow' });
test.skip(process.env.E2E_DEV === '1', 'o service worker não é registrado no servidor de desenvolvimento');

const noCache = (page, trecho) => page.evaluate(async (trecho) => {
  const cache = await caches.open('ecoverse-v3');
  const chaves = await cache.keys();
  return chaves.filter((pedido) => new RegExp(trecho).test(pedido.url)).length;
}, trecho);

test.describe('sem internet, depois da primeira visita', () => {
  test('a instalação guarda a página e o código de todos os minigames', async ({ page }) => {
    await abrirSite(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => noCache(page, '/assets/modulo[1-8]-[^/]+[.]js$'), { timeout: 30_000 }).toBe(8);
    await expect.poll(() => noCache(page, '/assets/modulo[1-8]-[^/]+[.]css$')).toBe(7);
    await expect.poll(() => noCache(page, '/assets/gamekit-[^/]+[.]js$')).toBe(1);
    await expect.poll(() => noCache(page, '/assets/globe-[^/]+[.]js$')).toBe(1);
    await expect.poll(() => noCache(page, '/assets/triagem-demo-[^/]+[.]js$')).toBe(1);
  });

  test('o protótipo do EcoSquad fica fora do que é guardado para todo mundo', async ({ page }) => {
    await abrirSite(page);
    const comOSquad = await page.evaluate(async () => {
      const { arquivos } = await (await fetch('/offline.json', { cache: 'no-store' })).json();
      const achados = [];
      for (const arquivo of arquivos) {
        const texto = await (await fetch(arquivo)).text();
        if (texto.includes('ecoverse_squad_aula') || texto.includes('.sq-meta')) achados.push(arquivo);
      }
      return { total: arquivos.length, achados };
    });
    expect(comOSquad.total).toBeGreaterThan(20);
    expect(comOSquad.achados).toEqual([]);
  });

  test('o site abre e uma missão roda inteira sem rede', async ({ page, context, erros }) => {
    test.slow();
    erros.tolerar(/ERR_INTERNET_DISCONNECTED|Failed to load resource/);
    await abrirSite(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Espera o aquecimento em segundo plano guardar os sprites do primeiro jogo.
    await expect.poll(() => noCache(page, '/assets/sprites/'), { timeout: 60_000 }).toBeGreaterThanOrEqual(20);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 30_000 });
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });

    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await expect(page.locator('.m1-canvas')).toBeVisible();
    await expect(page.locator('.mg-hud__item[data-hud="tempo"] dd')).not.toHaveText('45 s', { timeout: 5000 });
  });
});
