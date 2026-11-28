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
    await expect.poll(() => noCache(page, '/assets/modulo[1-8]-[^/]+[.]css$')).toBe(8);
    await expect.poll(() => noCache(page, '/assets/gamekit-[^/]+[.]js$')).toBe(1);
    await expect.poll(() => noCache(page, '/assets/globe-[^/]+[.]js$')).toBe(1);
    await expect.poll(() => noCache(page, '/assets/triagem-demo-[^/]+[.]js$')).toBe(1);
  });

  test('o que a abertura baixou antes de o service worker existir também fica guardado', async ({ page }) => {
    await abrirSite(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => noCache(page, '/assets/earth-texture[.]webp$'), { timeout: 30_000 }).toBe(1);
    await expect.poll(() => noCache(page, '/assets/logo[.]svg$')).toBe(1);
    await expect.poll(() => noCache(page, '/assets/icon-[^/]+[.]svg$')).toBeGreaterThanOrEqual(7);
    // Só entra o que é imagem, fonte ou manifesto do site: a página não
    // consegue mandar o service worker guardar outra coisa.
    await page.evaluate(async () => {
      const registro = await navigator.serviceWorker.ready;
      registro.active.postMessage({ tipo: 'guardar', arquivos: ['/offline.json', '//exemplo.invalid/assets/x.png', 42] });
    });
    await page.waitForTimeout(500);
    expect(await noCache(page, 'offline[.]json|exemplo')).toBe(0);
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
    await expect.poll(() => noCache(page, '/assets/earth-texture[.]webp$')).toBe(1);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 30_000 });
    // O globo só mostra os marcadores depois de a textura carregar.
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    const quebradas = await page.evaluate(() => [...document.images]
      .filter((img) => img.getClientRects().length > 0 && !(img.complete && img.naturalWidth > 0))
      .map((img) => img.getAttribute('src')));
    expect(quebradas, 'imagens da tela que não abriram sem rede').toEqual([]);

    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await expect(page.locator('.m1-canvas')).toBeVisible();
    await expect(page.locator('.mg-hud__item[data-hud="tempo"] dd')).not.toHaveText('45 s', { timeout: 5000 });
  });
});
