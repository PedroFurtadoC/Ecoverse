import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, sairDoJogo } from './apoio/base.js';

const emTelaCheia = (page) => page.evaluate(() => document.fullscreenElement?.id ?? null);
const numeroDoTimer = async (page) => parseInt(await page.locator('.mg-hud__item[data-hud="tempo"] dd').textContent(), 10);

test.describe('tela cheia', () => {
  test('o botão entra e sai da tela cheia, e sair do jogo desfaz a tela cheia', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    // No computador, "Jogar" não mexe na tela: a escolha é do botão.
    expect(await emTelaCheia(page)).toBeNull();

    const botao = page.locator('#mg-fullscreen-btn');
    await expect(botao).toBeVisible();
    await botao.click();
    await expect.poll(() => emTelaCheia(page)).toBe('minigame-container');
    await botao.click();
    await expect.poll(() => emTelaCheia(page)).toBeNull();

    await botao.click();
    await expect.poll(() => emTelaCheia(page)).toBe('minigame-container');
    await sairDoJogo(page);
    await expect.poll(() => emTelaCheia(page)).toBeNull();
  });

  test.describe('no celular deitado', () => {
    test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

    test('"Jogar" leva o jogo para a tela cheia, e a partida corre', async ({ page }) => {
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await iniciarMissao(page);
      await expect.poll(() => emTelaCheia(page)).toBe('minigame-container');
      const noComeco = await numeroDoTimer(page);
      await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(noComeco);
      await sairDoJogo(page);
      await expect.poll(() => emTelaCheia(page)).toBeNull();
    });

    test('aparelho sem tela cheia, como o iPhone: o botão some e a partida roda na janela', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });
        delete Element.prototype.requestFullscreen;
      });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await iniciarMissao(page);
      await expect(page.locator('#mg-fullscreen-btn')).toBeHidden();
      expect(await emTelaCheia(page)).toBeNull();
      const noComeco = await numeroDoTimer(page);
      await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(noComeco);
      // Sem tela cheia, o jogo ocupa a janela inteira mesmo assim.
      const caixa = await page.locator('#minigame-container').boundingBox();
      expect(caixa.width).toBe(667);
      expect(caixa.height).toBe(375);
    });

    test('tela cheia e trava de orientação recusadas pelo navegador não impedem a partida', async ({ page }) => {
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('tela cheia recusada'));
        if (screen.orientation) screen.orientation.lock = () => Promise.reject(new DOMException('sem trava', 'NotSupportedError'));
      });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await iniciarMissao(page);
      expect(await emTelaCheia(page)).toBeNull();
      const noComeco = await numeroDoTimer(page);
      await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(noComeco);
      await sairDoJogo(page);
    });
  });
});

test.describe('rede lenta', () => {
  // Os números do perfil "Slow 4G" das ferramentas do Chrome.
  const SLOW_4G = {
    offline: false,
    latency: 150 * 3.75,
    downloadThroughput: (1.6 * 1024 * 1024 / 8) * 0.9,
    uploadThroughput: (750 * 1024 / 8) * 0.9
  };

  test('em Slow 4G o site abre, o jogo carrega por inteiro e só então libera o "Jogar"', async ({ page }) => {
    test.setTimeout(300_000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', SLOW_4G);

    const pedidos = new Set();
    const prontos = new Set();
    const sprite = (r) => r.url().includes('/assets/sprites/');
    page.on('request', (r) => { if (sprite(r)) pedidos.add(r.url()); });
    page.on('requestfinished', (r) => { if (sprite(r)) prontos.add(r.url()); });

    await page.goto('/', { timeout: 120_000 });
    await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 120_000 });
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 120_000 });

    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').click();
    await expect(page.locator('#minigame-container')).toHaveClass(/active/);

    // Acompanha a barra até o botão aparecer: ela só sobe, e o botão não
    // aparece antes de ela encher.
    const leituras = [];
    for (;;) {
      const agora = await page.evaluate(() => ({
        jogar: Boolean(document.getElementById('mg-jogar')),
        barra: document.querySelector('#mg-cena [role="progressbar"]')?.getAttribute('aria-valuenow') ?? null
      }));
      if (agora.jogar) break;
      if (agora.barra !== null) leituras.push(Number(agora.barra));
      await page.waitForTimeout(150);
    }
    expect(leituras.length, 'o carregamento ficou à vista').toBeGreaterThanOrEqual(2);
    expect(leituras).toEqual([...leituras].sort((a, b) => a - b));
    expect(Math.max(...leituras)).toBeLessThanOrEqual(100);

    // Com o botão na tela, todo sprite pedido já chegou.
    expect(pedidos.size).toBe(20);
    expect(prontos.size).toBe(20);
    await expect(page.locator('.m1-canvas')).toBeVisible();
    expect(await numeroDoTimer(page)).toBe(45);

    await page.locator('#mg-jogar').click();
    await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(45);
  });
});
