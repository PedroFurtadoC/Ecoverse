import { test, expect, abrirSite, lerSave } from './apoio/base.js';
import { QUIZ_ODS_DATA } from '../../src/js/config/data.js';

async function abrirGaleria(page) {
  await page.locator('#btn-quiz-ods').click();
  await expect(page.locator('#quiz-ods-container')).toHaveClass(/active/);
}

// Responde as cinco perguntas. `acertos` diz quantas devem sair certas.
async function responderQuiz(page, odsId, acertos) {
  const ods = QUIZ_ODS_DATA.find((q) => q.id === odsId);
  await page.locator(`.quiz-ods-card[data-ods="${odsId}"]`).click();
  for (let n = 1; n <= 5; n++) {
    await expect(page.locator('#qop-qnum')).toHaveText(`Pergunta ${n} de 5`);
    const enunciado = await page.locator('#qop-question').textContent();
    const pergunta = ods.questions.find((p) => p.q === enunciado.trim());
    expect(pergunta, `pergunta não encontrada: ${enunciado}`).toBeTruthy();
    const indice = n <= acertos ? pergunta.correct : (pergunta.correct + 1) % 4;
    await page.locator('.qop-option').nth(indice).click();
  }
  await expect(page.locator('#qop-result')).toBeVisible();
}

test.describe('quizzes dos ODS', () => {
  test('sem missão concluída, todos os quizzes ficam bloqueados', async ({ page }) => {
    await abrirSite(page);
    await abrirGaleria(page);
    await expect(page.locator('.quiz-ods-card')).toHaveCount(17);
    await expect(page.locator('.quiz-ods-card.locked')).toHaveCount(17);
  });

  test('uma missão libera a fase 1; três liberam a 2; cinco liberam a 3', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await abrirGaleria(page);
    await expect(page.locator('.quiz-ods-card.available')).toHaveCount(6);

    await page.evaluate(() => localStorage.setItem('ecoverse_save_v6', JSON.stringify({ energy: 3, coins: 0, completed: [1, 2, 3] })));
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await abrirGaleria(page);
    await expect(page.locator('.quiz-ods-card.available')).toHaveCount(12);

    await page.evaluate(() => localStorage.setItem('ecoverse_save_v6', JSON.stringify({ energy: 3, coins: 0, completed: [1, 2, 3, 4, 5] })));
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await abrirGaleria(page);
    await expect(page.locator('.quiz-ods-card.available')).toHaveCount(17);
  });

  test('quiz perfeito paga em dobro e sai da lista de quizzes para refazer', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await abrirGaleria(page);

    await responderQuiz(page, 1, 5);
    await expect(page.locator('#qop-result-title')).toHaveText('PERFEITO!');
    await expect(page.locator('#qop-result-reward')).toContainText('+30 moedas');
    const save = await lerSave(page);
    expect(save.coins).toBe(30);
    expect(save.quizzes['1']).toEqual({ score: 5, perfect: true, attempts: 1 });

    await page.locator('#qop-result-btn').click();
    const cartao = page.locator('.quiz-ods-card[data-ods="1"]');
    await expect(cartao).toHaveClass(/perfect/);
    await expect(cartao).not.toHaveAttribute('role', 'button');
  });

  test('refazer com a mesma pontuação não paga de novo', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await abrirGaleria(page);

    await responderQuiz(page, 4, 4);
    await expect(page.locator('#qop-result-reward')).toContainText('+15 moedas');
    await page.locator('#qop-result-btn').click();

    await responderQuiz(page, 4, 4);
    await expect(page.locator('#qop-result-reward')).toContainText('não rende moedas de novo');
    const save = await lerSave(page);
    expect(save.coins).toBe(15);
    expect(save.quizzes['4']).toEqual({ score: 4, perfect: false, attempts: 2 });
  });

  test('menos de três acertos não paga nem marca o quiz como feito', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await abrirGaleria(page);
    await responderQuiz(page, 2, 2);
    await expect(page.locator('#qop-result-title')).toHaveText('Tente novamente!');
    const save = await lerSave(page);
    expect(save.coins).toBe(0);
    expect(save.quizzes?.['2']).toBeUndefined();
  });

  test('melhorar a pontuação paga a recompensa da nova faixa', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await abrirGaleria(page);
    await responderQuiz(page, 3, 3);
    await expect(page.locator('#qop-result-reward')).toContainText('+15 moedas');
    await page.locator('#qop-result-btn').click();

    await responderQuiz(page, 3, 5);
    await expect(page.locator('#qop-result-reward')).toContainText('+30 moedas');
    expect((await lerSave(page)).coins).toBe(45);
  });

  test('Esc fecha a galeria', async ({ page }) => {
    await abrirSite(page);
    await abrirGaleria(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#quiz-ods-container')).not.toHaveClass(/active/);
  });
});
