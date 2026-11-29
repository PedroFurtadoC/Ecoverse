import { expect } from './base.js';
import { QUIZ_ODS_DATA } from '../../../src/js/config/data.js';

export async function abrirGaleria(page) {
  await page.locator('#btn-quiz-ods').click();
  await expect(page.locator('#quiz-ods-container')).toHaveClass(/active/);
}

// Responde as cinco perguntas. `acertos` diz quantas devem sair certas.
export async function responderQuiz(page, odsId, acertos) {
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
