import { test, expect, abrirSite, janelaAssentada, recarregar } from './apoio/base.js';

async function abrirLista(page) {
  await page.locator('#btn-menu').click();
  await page.locator('[data-menu-action="missions"]').click();
  await expect(page.locator('#modal-missions')).toHaveClass(/active/);
  await janelaAssentada(page);
}

test.describe('lista de missões', () => {
  test('mostra as oito missões com a situação de cada uma', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 25, completed: [1, 2] } });
    await abrirLista(page);
    const itens = page.locator('.missions-list__item');
    await expect(itens).toHaveCount(8);
    await expect(itens.nth(0)).toContainText('Plásticos no rio Amazonas');
    await expect(itens.nth(0).locator('.missions-list__situacao')).toHaveText('Concluída');
    await expect(itens.nth(2).locator('.missions-list__situacao')).toHaveText('Disponível');
    await expect(itens.nth(3).locator('.missions-list__situacao')).toHaveText('Bloqueada');
    await expect(itens.nth(3)).toHaveAttribute('aria-disabled', 'true');
    // Cada item tem tamanho de dedo: é a alternativa aos marcadores do globo,
    // que podem ficar um em cima do outro.
    for (const caixa of await itens.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
      expect(caixa).toBeGreaterThanOrEqual(44);
    }
  });

  test('só com o teclado dá para chegar a uma missão do outro lado do globo', async ({ page }) => {
    // A missão 5 fica em Madagascar, fora da face do globo que abre na tela.
    await abrirSite(page, { save: { energy: 9, coins: 0, completed: [1, 2, 3, 4] } });
    await page.locator('#btn-menu').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#modal-menu')).toHaveClass(/active/);
    await expect(page.locator('[data-menu-action="missions"]')).toBeVisible();
    for (let i = 0; i < 6 && !(await page.evaluate(() => document.activeElement?.dataset.menuAction === 'missions')); i++) {
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('#modal-missions')).toHaveClass(/active/);

    for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.dataset.mission === '5')); i++) {
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('#modal-mission')).toHaveClass(/active/);
    await expect(page.locator('#mission-title')).toHaveText('Pesca-fantasma em Madagascar');
    await expect(page.locator('#btn-start-mission')).toBeEnabled();
  });

  test('missão bloqueada avisa em vez de abrir', async ({ page }) => {
    await abrirSite(page);
    await abrirLista(page);
    // O Playwright não clica em item marcado como indisponível; o teclado chega nele.
    await page.locator('.missions-list__item[data-mission="4"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.toast')).toContainText('Complete a missão anterior');
    await expect(page.locator('#modal-mission')).not.toHaveClass(/active/);
  });

  test('em tela baixa, o card da missão abre do começo, e não de onde o anterior foi deixado', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await abrirSite(page, { save: { energy: 3, coins: 10, completed: [1] } });
    const janela = page.locator('#modal-mission .modal');
    for (const missao of [1, 2]) {
      await abrirLista(page);
      await page.locator(`.missions-list__item[data-mission="${missao}"]`).click();
      await expect(page.locator('#modal-mission')).toHaveClass(/active/);
      expect(await janela.evaluate((el) => el.scrollTop)).toBe(0);
      await expect(page.locator('#mission-title')).toBeInViewport();
      // Rola até o botão de iniciar, como quem vai jogar, e fecha.
      await janela.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      expect(await janela.evaluate((el) => el.scrollTop), 'o card rola nesta tela').toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('#modal-mission')).not.toHaveClass(/active/);
    }
  });

  test('o botão do Pomodoro só chama atenção quando falta energia para a próxima missão', async ({ page }) => {
    await abrirSite(page);
    await expect(page.locator('#btn-pomodoro')).not.toHaveClass(/precisa-de-energia/);
    await page.evaluate(() => localStorage.setItem('ecoverse_save_v6', JSON.stringify({ energy: 0, coins: 25, completed: [1, 2] })));
    await recarregar(page);
    await expect(page.locator('#btn-pomodoro')).toHaveClass(/precisa-de-energia/);
  });
});
