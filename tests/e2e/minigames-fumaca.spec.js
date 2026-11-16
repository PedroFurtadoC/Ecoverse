import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, sairDoJogo, lerSave, lerHud } from './apoio/base.js';

const JOGOS = [
  { missao: 1, titulo: 'Amazônia' },
  { missao: 2, titulo: 'Bacia do Congo' },
  { missao: 3, titulo: 'Mata Atlântica' },
  { missao: 4, titulo: 'Bornéu' },
  { missao: 5, titulo: 'Madagascar' },
  { missao: 6, titulo: 'Pantanal' },
  { missao: 7, titulo: 'Grande Barreira de Coral' },
  { missao: 8, titulo: 'Cordilheira dos Andes' }
];

test.describe('minigames: abrem, rodam e fecham', () => {
  for (const { missao, titulo } of JOGOS) {
    test(`missão ${missao} (${titulo}) abre, roda sem erro, pausa no Esc e sai`, async ({ page }) => {
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, missao);
      await iniciarMissao(page);

      await expect(page.locator('#mg-title')).toHaveText(titulo);
      await expect(page.locator('#mg-grid > *').first()).toBeVisible();
      await page.waitForTimeout(2000);

      await page.keyboard.press('Escape');
      await expect(page.locator('#mg-continuar')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.locator('#mg-cena')).toBeHidden();

      await sairDoJogo(page);
    });
  }

  test('em modo de teste a partida não gasta energia nem conclui a missão', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 1);
    await expect(page.locator('#mission-cost')).toHaveText('Grátis (modo dev)');
    await iniciarMissao(page);
    await sairDoJogo(page);
    expect(await lerHud(page)).toEqual({ energia: 3, moedas: 0, missoes: '0/8' });
    expect((await lerSave(page))?.completed ?? []).toEqual([]);
  });

  test('sair de uma missão de verdade devolve a energia', async ({ page }) => {
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await expect(page.locator('#hud-energy')).toHaveText('2');
    await sairDoJogo(page);
    await expect(page.locator('#hud-energy')).toHaveText('3');
    await expect(page.locator('.toast')).toContainText('Energia devolvida');
    expect((await lerSave(page)).energy).toBe(3);
  });

  test('digitar "eco" abre a triagem escondida', async ({ page }) => {
    await abrirSite(page);
    await page.keyboard.type('eco');
    await expect(page.locator('#minigame-container')).toHaveClass(/active/);
    await expect(page.locator('#mg-title')).toHaveText('Triagem relâmpago');
    await expect(page.locator('#mg-jogar')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
  });
});
