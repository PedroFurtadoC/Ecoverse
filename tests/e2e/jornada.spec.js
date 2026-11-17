import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, lerSave } from './apoio/base.js';

const quiz = (score, perfect = false) => ({ score, perfect, attempts: 1 });
const NO_MEIO = {
  energy: 1,
  coins: 73,
  impact: 2.5,
  completed: [1, 2, 3],
  perfectMinigames: 1,
  pomodorosCompleted: 2,
  bestStreak: 2,
  achievements: ['first_mission', 'missions_3', 'coins_50', 'minigame_perfect', 'first_pomodoro'],
  quizzes: { 6: quiz(4), 1: quiz(5, true), 12: quiz(2) },
  ecolab: { separacao: 3, reciclagem: 2, reutilizacao: 1 }
};

const jornada = (page) => page.locator('#modal-journey');
const numero = (page, id) => page.locator(`.jor-numero[data-numero="${id}"] dd`);
const trilha = (page, id) => page.locator(`.jor-trilha[data-trilha="${id}"]`);

async function abrirJornada(page) {
  await page.locator('#btn-menu').click();
  await page.locator('[data-menu-action="journey"]').click();
  await expect(jornada(page)).toHaveClass(/active/);
  await expect(page.locator('.jor-topo__titulo')).toBeVisible();
}

async function violacoes(page) {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .include('#modal-journey')
    .analyze();
  return resultado.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
}

test.describe('Minha jornada', () => {
  test('jogador novo é Visitante, sem nada feito, e o botão leva às missões', async ({ page }) => {
    await abrirSite(page);
    await abrirJornada(page);
    await expect(page.locator('.jor-topo__titulo')).toHaveText('Visitante');
    await expect(page.locator('.jor-topo__falta')).toHaveText('Falta 1 passo para Aprendiz.');
    await expect(numero(page, 'missoes')).toHaveText('0 de 8');
    await expect(numero(page, 'quizzes')).toHaveText('0 de 17');
    await expect(numero(page, 'estrelas')).toHaveText('0 de 27');
    await expect(numero(page, 'conquistas')).toHaveText('0 de 16');
    await expect(numero(page, 'foco')).toHaveText('0');
    await expect(page.locator('.jor-trilha')).toHaveCount(6);
    await expect(page.locator('.jor-trilha__conta')).toHaveText(['0 de 6', '0 de 6', '0 de 4', '0 de 6', '0 de 4', '0 de 4']);
    await expect(page.locator('.jor-vazio')).toBeVisible();
    await expect(page.locator('.jor-licao')).toHaveCount(0);

    await expect(page.locator('.jor-proximo__texto')).toHaveText('Comece pela missão 1, na Amazônia.');
    await page.locator('.jor-proximo .jor-ir').click();
    await expect(jornada(page)).not.toHaveClass(/active/);
    await expect(page.locator('#modal-missions')).toHaveClass(/active/);
  });

  test('com progresso salvo, mostra título, números, trilhas e o que cada missão ensinou', async ({ page }) => {
    await abrirSite(page, { save: NO_MEIO });
    await abrirJornada(page);
    await expect(page.locator('.jor-topo__titulo')).toHaveText('Protagonista');
    await expect(page.locator('.jor-topo__falta')).toHaveText('Faltam 6 passos para Especialista.');
    await expect(numero(page, 'missoes')).toHaveText('3 de 8');
    await expect(numero(page, 'quizzes')).toHaveText('2 de 17');
    await expect(numero(page, 'estrelas')).toHaveText('6 de 27');
    await expect(numero(page, 'conquistas')).toHaveText('5 de 16');
    await expect(numero(page, 'foco')).toHaveText('2');

    const separar = trilha(page, 'separar');
    await expect(separar.locator('.jor-trilha__conta')).toHaveText('4 de 6');
    await expect(separar.locator('.jor-itens')).toBeHidden();
    await separar.locator('summary').click();
    await expect(separar.locator('.jor-item[data-feito="true"] .jor-item__texto')).toHaveText([
      'Missão 1: Amazônia', 'Missão 2: Bacia do Congo', 'EcoLab: Cada um no seu coletor', 'Uma partida perfeita em qualquer missão'
    ]);
    await expect(separar.locator('.jor-item[data-feito="false"] .jor-item__texto')).toHaveText([
      'Missão 8: Cordilheira dos Andes', 'EcoLab: Tudo misturado'
    ]);

    await expect(page.locator('.jor-licao__origem > span:first-child')).toHaveText([
      'Missão 1 · Amazônia', 'Missão 2 · Bacia do Congo', 'Missão 3 · Mata Atlântica',
      'EcoLab · Cada um no seu coletor', 'EcoLab · O caminho da garrafa', 'EcoLab · Antes de descartar'
    ]);
    await expect(page.locator('.jor-licao__texto').nth(1)).toContainText('logística reversa');

    // Abrir a jornada não mexe no progresso.
    const save = await lerSave(page);
    expect(save.completed).toEqual([1, 2, 3]);
    expect(save.coins).toBe(73);
    expect(save.energy).toBe(1);
  });

  test('sem energia para a próxima missão, o próximo passo é estudar, e o botão abre o Pomodoro', async ({ page }) => {
    await abrirSite(page, { save: NO_MEIO });
    await abrirJornada(page);
    await expect(page.locator('.jor-proximo__texto')).toHaveText('Falta energia para a missão 4. Uma sessão de foco rende 2.');
    await page.locator('.jor-proximo .jor-ir').click();
    await expect(jornada(page)).not.toHaveClass(/active/);
    await expect(page.locator('#modal-pomodoro')).toHaveClass(/active/);
  });

  test('o botão de uma trilha leva aonde falta fazer: EcoLab e quizzes', async ({ page }) => {
    await abrirSite(page, { save: NO_MEIO });
    await abrirJornada(page);
    const ciclo = trilha(page, 'ciclo');
    await ciclo.locator('summary').click();
    await expect(ciclo.locator('.jor-ir')).toHaveText('Abrir o EcoLab');
    await ciclo.locator('.jor-ir').click();
    await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-ecolab')).not.toHaveClass(/active/);

    await abrirJornada(page);
    const ods = trilha(page, 'ods');
    await ods.locator('summary').click();
    await ods.locator('.jor-ir').click();
    await expect(page.locator('#quiz-ods-container')).toHaveClass(/active/);
  });

  test('só com o teclado: abre uma trilha com Enter e fecha a janela com Esc', async ({ page }) => {
    await abrirSite(page, { save: NO_MEIO });
    await abrirJornada(page);
    const resumo = trilha(page, 'agua').locator('summary');
    await resumo.focus();
    await page.keyboard.press('Enter');
    await expect(trilha(page, 'agua').locator('.jor-itens')).toBeVisible();
    await expect(trilha(page, 'agua').locator('.jor-item')).toHaveCount(6);
    await page.keyboard.press('Escape');
    await expect(jornada(page)).not.toHaveClass(/active/);
  });

  for (const [largura, altura] of [[375, 667], [667, 375], [768, 1024], [1366, 768]]) {
    test(`cabe em ${largura}×${altura}, sem rolagem lateral e com botões de 44 px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      await abrirSite(page, { save: NO_MEIO });
      await abrirJornada(page);
      await trilha(page, 'separar').locator('summary').click();
      const medidas = await page.evaluate(() => {
        const corpo = document.getElementById('journey-body');
        const caixas = [...corpo.querySelectorAll('.jor-ir, summary')].map((el) => el.getBoundingClientRect().toJSON());
        return {
          pagina: document.documentElement.scrollWidth - window.innerWidth,
          corpo: corpo.scrollWidth - corpo.clientWidth,
          caixas
        };
      });
      expect(medidas.pagina).toBeLessThanOrEqual(0);
      expect(medidas.corpo).toBeLessThanOrEqual(0);
      expect(medidas.caixas.length).toBeGreaterThan(6);
      for (const c of medidas.caixas) {
        expect(c.height, JSON.stringify(c)).toBeGreaterThanOrEqual(43.99);
        expect(c.left).toBeGreaterThanOrEqual(0);
        expect(c.right).toBeLessThanOrEqual(largura + 0.5);
      }
    });
  }

  test('sem violação de WCAG 2.2 AA, vazia e com progresso', async ({ page }) => {
    await abrirSite(page);
    await abrirJornada(page);
    await page.waitForTimeout(500);
    expect(await violacoes(page)).toEqual([]);
    await page.keyboard.press('Escape');

    await page.evaluate((save) => localStorage.setItem('ecoverse_save_v6', JSON.stringify(save)), NO_MEIO);
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await abrirJornada(page);
    await trilha(page, 'separar').locator('summary').click();
    await page.waitForTimeout(500);
    expect(await violacoes(page)).toEqual([]);
  });
});
