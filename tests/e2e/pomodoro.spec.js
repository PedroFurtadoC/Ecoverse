import { test, expect, abrirSite, lerSave } from './apoio/base.js';

const MINUTO = 60_000;

// O botão do Pomodoro pulsa sem parar e, com o relógio simulado, os botões
// nunca ficam "parados" para o Playwright. Os cliques vão forçados.
async function abrirPomodoro(page) {
  await page.locator('#btn-pomodoro').click({ force: true });
  await expect(page.locator('#modal-pomodoro')).toHaveClass(/active/);
}

test.describe('Pomodoro', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
  });

  // Enquanto o cronômetro contar por tique, o relógio simulado precisa passar
  // por cada segundo, com o globo desenhando junto. Por isso o teste é lento.
  test('uma sessão de 25 minutos rende 2 de energia, 5 moedas e a primeira conquista', async ({ page }) => {
    test.slow();
    await abrirSite(page);
    await abrirPomodoro(page);
    await expect(page.locator('#pomo-time')).toHaveText('25:00');

    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(24 * MINUTO);
    await expect(page.locator('#pomo-time')).toHaveText('01:00');
    expect((await lerSave(page))?.pomodorosCompleted ?? 0).toBe(0);

    await page.clock.runFor(MINUTO);
    await expect(page.locator('#hud-energy')).toHaveText('5');
    await expect(page.locator('#hud-coins')).toHaveText('5');
    await expect(page.locator('#pomo-phase')).toContainText('Pausa');

    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(1);
    expect(save.energy).toBe(5);
    expect(save.coins).toBe(5);
    expect(save.achievements).toContain('first_pomodoro');
    expect(save.plantedTrees).toHaveLength(1);
  });

  test('pausar segura o tempo e continuar retoma de onde parou', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(MINUTO);
    await page.locator('#pomo-btn-pause').click({ force: true });
    await expect(page.locator('#pomo-time')).toHaveText('24:00');

    await page.clock.runFor(2 * MINUTO);
    await expect(page.locator('#pomo-time')).toHaveText('24:00');

    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(MINUTO);
    await expect(page.locator('#pomo-time')).toHaveText('23:00');
  });

  test('reiniciar no meio não rende nada', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(2 * MINUTO);
    await page.locator('#pomo-btn-reset').click({ force: true });
    await expect(page.locator('#pomo-time')).toHaveText('25:00');
    await page.clock.runFor(MINUTO);
    await expect(page.locator('#hud-energy')).toHaveText('3');
    expect((await lerSave(page))?.pomodorosCompleted ?? 0).toBe(0);
  });

  // Três sessões passam de uma hora de relógio simulado, tique a tique. Volta a
  // rodar quando o cronômetro contar pelo relógio do aparelho.
  test.fixme('três sessões seguidas, com as pausas, liberam a Sequência Tripla', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await page.locator('#pomo-btn-start').click({ force: true });

    // foco, pausa curta, foco, pausa curta, foco
    await page.clock.runFor(25 * MINUTO + 2000);
    await page.clock.runFor(5 * MINUTO + 2000);
    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(25 * MINUTO + 2000);
    await page.clock.runFor(5 * MINUTO + 2000);
    await page.locator('#pomo-btn-start').click({ force: true });
    await page.clock.runFor(25 * MINUTO + 2000);

    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(3);
    expect(save.bestStreak).toBe(3);
    expect(save.energy).toBe(9);
    expect(save.achievements).toEqual(expect.arrayContaining(['first_pomodoro', 'streak_3']));
  });
});
