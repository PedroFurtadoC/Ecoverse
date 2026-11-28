import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, trazerMarcador, marcador, lerHud, recarregar } from './apoio/base.js';

test.describe('abertura', () => {
  test('jogo novo abre com 3 de energia, sem moedas e com as oito missões no globo', async ({ page }) => {
    await abrirSite(page);
    expect(await lerHud(page)).toEqual({ energia: 3, moedas: 0, missoes: '0/8' });
    await expect(page.locator('#loading-screen')).toBeHidden();
    await expect(page.locator('#globe-wrapper canvas')).toBeVisible();
  });

  test('só a primeira missão vem liberada', async ({ page }) => {
    await abrirSite(page);
    await expect(await trazerMarcador(page, 1)).toHaveClass(/available/);
    for (const id of [2, 3, 4, 5, 6, 7, 8]) await expect(await trazerMarcador(page, id)).toHaveClass(/locked/);
  });

  test('missão bloqueada avisa em vez de abrir', async ({ page }) => {
    await abrirSite(page);
    await (await trazerMarcador(page, 2)).dispatchEvent('click');
    await expect(page.locator('.toast')).toContainText('Complete a missão anterior');
    await expect(page.locator('#modal-mission')).not.toHaveClass(/active/);
  });

  test('o card da missão mostra custo, recompensa e o crédito da foto', async ({ page }) => {
    await abrirSite(page);
    await abrirCardDaMissao(page, 1, { peloGlobo: true });
    await expect(page.locator('#mission-title')).toHaveText('Plásticos no rio Amazonas');
    await expect(page.locator('#mission-cost')).toHaveText('-1 energia');
    await expect(page.locator('#mission-reward')).toHaveText('+10 moedas');
    await expect(page.locator('#mission-impact')).toHaveText('+0,5 de impacto');
    await expect(page.locator('#mission-photo-credit')).toContainText('Neil Palmer');
    await expect(page.locator('#btn-start-mission')).toBeEnabled();
  });

  test('o progresso salvo volta depois de recarregar', async ({ page }) => {
    await abrirSite(page, {
      save: { energy: 4, coins: 25, impact: 1.3, completed: [1, 2], achievements: ['first_mission'] }
    });
    expect(await lerHud(page)).toEqual({ energia: 4, moedas: 25, missoes: '2/8' });
    await expect(await trazerMarcador(page, 3)).toHaveClass(/available/);
    await recarregar(page);
    expect(await lerHud(page)).toEqual({ energia: 4, moedas: 25, missoes: '2/8' });
  });

  test('a tela de carregamento só sai com o globo montado e as missões marcadas', async ({ page }) => {
    // Anota o que já existia na página no instante em que o jogo apareceu.
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (window.__naAbertura || !document.getElementById('game-container')?.classList.contains('visible')) return;
        window.__naAbertura = {
          canvas: Boolean(document.querySelector('#globe-wrapper canvas')),
          marcadores: document.querySelectorAll('.globe-marker').length,
          anel: document.getElementById('progress-text')?.textContent ?? null
        };
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await abrirSite(page);
    const naAbertura = await page.evaluate(() => window.__naAbertura);
    expect(naAbertura.canvas).toBe(true);
    expect(naAbertura.marcadores).toBeGreaterThan(0);
    expect(naAbertura.anel).toBe('100%');
    await expect(page.locator('#loading-screen')).toBeHidden();
  });

  for (const { nome, largura, altura, textura } of [
    { nome: 'celular', largura: 412, altura: 915, textura: 'earth-texture-2k.webp' },
    { nome: 'notebook', largura: 1366, altura: 768, textura: 'earth-texture.webp' }
  ]) {
    test(`${nome} baixa só a textura do tamanho dele`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const texturas = new Set();
      page.on('request', (pedido) => {
        const arquivo = new URL(pedido.url()).pathname.split('/').pop();
        if (arquivo.startsWith('earth-texture')) texturas.add(arquivo);
      });
      await abrirSite(page);
      expect([...texturas]).toEqual([textura]);
    });
  }

  for (const { nome, preparar } of [
    {
      nome: 'aparelho sem WebGL',
      preparar: (page) => page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
          return /webgl/i.test(tipo) ? null : original.call(this, tipo, ...resto);
        };
      })
    },
    { nome: 'código do globo barrado pela rede', preparar: (page) => page.route(/\/assets\/globe-[^/]+\.js$/, (rota) => rota.abort()) }
  ]) {
    test(`${nome}: o jogo abre assim mesmo e as missões ficam no menu`, async ({ page, erros }) => {
      erros.tolerar(/WebGL/i);
      erros.tolerar(/Failed to load resource/);
      await preparar(page);
      await page.goto('/');
      await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 30_000 });
      await expect(page.locator('#loading-screen')).toBeHidden();
      await expect(page.locator('.toast', { hasText: 'O globo não abriu neste aparelho' })).toBeVisible();
      expect(await lerHud(page)).toEqual({ energia: 3, moedas: 0, missoes: '0/8' });

      await abrirCardDaMissao(page, 1);
      await expect(page.locator('#mission-title')).toHaveText('Plásticos no rio Amazonas');
      await iniciarMissao(page, { jogar: false });
    });
  }

  test('textura do globo que não chega: o globo abre liso, com as missões no lugar', async ({ page, erros }) => {
    erros.tolerar(/Failed to load resource/);
    await page.route(/\/assets\/earth-texture[^/]*\.webp$/, (rota) => rota.abort());
    await abrirSite(page);
    await expect(page.locator('#loading-screen')).toBeHidden();
    await expect(marcador(page, 1)).toHaveClass(/available/);
    await expect(marcador(page, 1).locator('.gm-label')).toBeVisible();
    await expect(page.locator('.toast', { hasText: 'O globo não abriu' })).toHaveCount(0);
  });

  test('as conquistas abrem com as 16, uma delas secreta', async ({ page }) => {
    await abrirSite(page);
    await page.locator('#btn-achievements').click();
    await expect(page.locator('#modal-achievements')).toHaveClass(/active/);
    await expect(page.locator('.achievement-card')).toHaveCount(16);
    await expect(page.locator('.achievement-card.secret')).toHaveCount(1);
    await expect(page.locator('#achievements-counter')).toHaveText('0/16');
  });
});
