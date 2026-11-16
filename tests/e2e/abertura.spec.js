import { test, expect, abrirSite, abrirCardDaMissao, trazerMarcador, lerHud } from './apoio/base.js';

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
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    expect(await lerHud(page)).toEqual({ energia: 4, moedas: 25, missoes: '2/8' });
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
