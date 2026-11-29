import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, concluirPartida, fecharRecompensa, janelaAssentada, lerSave } from './apoio/base.js';
import { jogosDeMentira } from './apoio/jornada.js';
import { abrirGaleria, responderQuiz } from './apoio/quiz.js';

const passou = (...ids) => Object.fromEntries(ids.map((id) => [id, { score: 4, perfect: false, attempts: 1 }]));
const cartao = (page, bioma) => page.locator(`.imp-cartao[data-bioma="${bioma}"]`);

async function abrirBiomas(page) {
  await page.locator('#btn-impact').click();
  await expect(page.locator('#modal-biomes')).toHaveClass(/active/);
  await expect(page.locator('.imp-cartao')).toHaveCount(8);
  await janelaAssentada(page);
}

test.describe('Ecoverse Impact: os biomas', () => {
  test('jogo novo: os oito biomas esperam a missão, e só o primeiro tem missão para ver', async ({ page }) => {
    await abrirSite(page);
    await abrirBiomas(page);
    for (let bioma = 1; bioma <= 8; bioma++) await expect(cartao(page, bioma)).toHaveAttribute('data-nivel', '0');
    await expect(cartao(page, 1).locator('.imp-cartao__etapa')).toHaveText('À espera da missão');
    await expect(cartao(page, 1).locator('.imp-cartao__proximo')).toContainText('Concluir a missão em Amazônia, Brasil');
    await expect(page.locator('.imp-cartao__acao')).toHaveCount(1);
    await expect(cartao(page, 1).locator('.imp-cena')).toHaveAttribute('aria-label', /ainda com resíduos espalhados/);
    await expect(page.locator('.imp-painel__nota')).toContainText('não uma medição do lugar de verdade');
  });

  test('o painel também abre pelo menu', async ({ page }) => {
    await abrirSite(page);
    await page.locator('#btn-menu').click();
    await page.locator('[data-menu-action="biomes"]').click();
    await expect(page.locator('#modal-biomes')).toHaveClass(/active/);
    await expect(page.locator('.imp-cartao')).toHaveCount(8);
  });

  test('"Ver a missão" leva ao card da missão', async ({ page }) => {
    await abrirSite(page);
    await abrirBiomas(page);
    await cartao(page, 1).locator('.imp-cartao__acao').click();
    await expect(page.locator('#modal-biomes')).not.toHaveClass(/active/);
    await expect(page.locator('#modal-mission')).toHaveClass(/active/);
    await expect(page.locator('#mission-title')).toHaveText('Plásticos no rio Amazonas');
  });

  test('cada bioma mostra a etapa que o progresso salvo dá', async ({ page }) => {
    // Missões 1 a 3 feitas e o quiz do ODS 6: Amazônia e Mata Atlântica na
    // etapa 2, Congo na 1 (falta o ODS 12) e o resto à espera.
    await abrirSite(page, { save: { energy: 3, coins: 50, completed: [1, 2, 3], quizzes: passou(6) } });
    await abrirBiomas(page);
    await expect(cartao(page, 1)).toHaveAttribute('data-nivel', '2');
    await expect(cartao(page, 2)).toHaveAttribute('data-nivel', '1');
    await expect(cartao(page, 3)).toHaveAttribute('data-nivel', '2');
    await expect(cartao(page, 4)).toHaveAttribute('data-nivel', '0');
    await expect(cartao(page, 1).locator('.imp-cartao__etapa')).toHaveText('Etapa 2 de 3: A vida volta');
    await expect(cartao(page, 1).locator('.imp-cartao__proximo')).toContainText('Concluir as 8 missões. Faltam 5 missões.');
    await expect(cartao(page, 2).locator('.imp-cartao__proximo')).toContainText('quiz do ODS 12');
    await expect(cartao(page, 2).locator('.imp-cartao__proximo')).toContainText('O quiz já está aberto');
    await cartao(page, 2).locator('.imp-cartao__acao').click();
    await expect(page.locator('#quiz-ods-container')).toHaveClass(/active/);
  });

  test('com as oito missões e os quizzes, todos chegam ao equilíbrio e os animais aparecem', async ({ page }) => {
    await abrirSite(page, { save: { energy: 0, coins: 288, completed: [1, 2, 3, 4, 5, 6, 7, 8], quizzes: passou(6, 12, 14, 15) } });
    await abrirBiomas(page);
    for (let bioma = 1; bioma <= 8; bioma++) await expect(cartao(page, bioma)).toHaveAttribute('data-nivel', '3');
    await expect(page.locator('.imp-cartao__proximo')).toHaveCount(0);
    await expect(cartao(page, 4).locator('.imp-cena')).toHaveAttribute('aria-label', /em equilíbrio.*orangotango/);
    const animal = cartao(page, 4).locator('.imp-animais > *').first();
    await expect(animal).toHaveCSS('opacity', '1');
    await expect(cartao(page, 4).locator('.imp-residuos > *').first()).toHaveCSS('opacity', '0');
  });

  test('concluir a missão mostra o que foi ganho, a cena mudando e o próximo passo', async ({ page }) => {
    await jogosDeMentira(page, { 1: 'perfeito' });
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await concluirPartida(page, { recompensa: 'deixar' });

    const recompensa = page.locator('.imp-recompensa');
    await expect(recompensa).toBeVisible();
    await expect(recompensa.locator('.imp-recompensa__selo')).toHaveText('Missão concluída');
    await expect(recompensa.locator('.imp-recompensa__titulo')).toHaveText('Plásticos no rio Amazonas');
    await expect(recompensa.locator('.imp-recompensa__ganhos li')).toHaveText(['+10 moedas', '+0,5 de impacto', '+3 árvores no globo']);
    await expect(recompensa.locator('.imp-cena')).toHaveAttribute('data-nivel', '1');
    await expect(recompensa.locator('.imp-recompensa__texto')).toContainText('Resíduos retirados');
    await expect(recompensa.locator('.imp-recompensa__proximo')).toContainText('quiz do ODS 6');
    await expect(recompensa.locator('.imp-recompensa__continuar')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(recompensa).toHaveCount(0);
    const save = await lerSave(page);
    expect(save.completed).toEqual([1]);
    expect(save.plantedTrees).toHaveLength(3);
  });

  test('Esc também fecha o cartão de recompensa', async ({ page }) => {
    await jogosDeMentira(page);
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await concluirPartida(page, { recompensa: 'deixar' });
    await expect(page.locator('.imp-recompensa')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.imp-recompensa')).toHaveCount(0);
  });

  test('passar no quiz do bioma avisa que ele avançou', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 10, completed: [1] } });
    await abrirGaleria(page);
    await responderQuiz(page, 6, 3);
    await expect(page.locator('.toast', { hasText: 'Amazônia, Brasil: a vida volta' })).toBeVisible();
    await page.keyboard.press('Escape');
    await abrirBiomas(page);
    await expect(cartao(page, 1)).toHaveAttribute('data-nivel', '2');
  });

  test('quiz com menos de três acertos não muda o bioma', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 10, completed: [1] } });
    await abrirGaleria(page);
    await responderQuiz(page, 6, 2);
    await expect(page.locator('.toast', { hasText: 'a vida volta' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await abrirBiomas(page);
    await expect(cartao(page, 1)).toHaveAttribute('data-nivel', '1');
  });

  test('a oitava missão leva ao equilíbrio os biomas que já tinham o quiz', async ({ page }) => {
    await jogosDeMentira(page);
    await abrirSite(page, { save: { energy: 9, coins: 200, completed: [1, 2, 3, 4, 5, 6, 7], quizzes: passou(6, 12, 15) } });
    await abrirCardDaMissao(page, 8);
    await iniciarMissao(page);
    await concluirPartida(page, { recompensa: 'deixar' });
    const recompensa = page.locator('.imp-recompensa');
    await expect(recompensa.locator('.imp-cena')).toHaveAttribute('data-nivel', '3');
    await expect(recompensa.locator('.imp-recompensa__texto')).toContainText('Em equilíbrio');
    await expect(recompensa.locator('.imp-recompensa__texto')).toContainText('6 biomas entraram em equilíbrio');
    await expect(recompensa.locator('.imp-recompensa__proximo')).toHaveCount(0);
    await fecharRecompensa(page);
  });

  for (const tela of [{ width: 375, height: 667 }, { width: 667, height: 375 }]) {
    test(`o painel e a recompensa cabem em ${tela.width}×${tela.height}`, async ({ page }) => {
      await page.setViewportSize(tela);
      await jogosDeMentira(page);
      await abrirSite(page);
      await abrirBiomas(page);
      const semRolagemLateral = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(await semRolagemLateral()).toBe(true);
      const caixa = await cartao(page, 1).boundingBox();
      expect(caixa.x).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(tela.width);
      await page.locator('[data-close="modal-biomes"]').click();

      await abrirCardDaMissao(page, 1);
      await iniciarMissao(page);
      await concluirPartida(page, { recompensa: 'deixar' });
      const continuar = page.locator('.imp-recompensa__continuar');
      await continuar.scrollIntoViewIfNeeded();
      await expect(continuar).toBeInViewport();
      const botao = await continuar.boundingBox();
      expect(botao.height).toBeGreaterThanOrEqual(44);
      expect(await semRolagemLateral()).toBe(true);
    });
  }
});
