import { test, expect, abrirSite, lerSave } from './apoio/base.js';
import { fazerPomodoro } from './apoio/jornada.js';
import { congelarRelogio } from './apoio/partidas.js';

// O botão do Pomodoro pulsa sem parar, e o Playwright nunca o considera
// parado. Os cliques nos controles vão forçados.
const clicar = (page, seletor) => page.locator(seletor).click({ force: true });

// Faz o relógio do aparelho pular para a frente sem disparar nenhum timer,
// como acontece com a aba escondida ou a página fechada.
async function pularRelogio(page, minutos) {
  const agora = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(new Date(agora + minutos * 60_000));
}

async function abrirPomodoro(page) {
  await clicar(page, '#btn-pomodoro');
  await expect(page.locator('#modal-pomodoro')).toHaveClass(/active/);
}

test.describe('Pomodoro', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
  });

  test('uma sessão de 25 minutos rende 2 de energia, 5 moedas e a primeira conquista', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await expect(page.locator('#pomo-time')).toHaveText('25:00');

    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('24:00');
    await expect(page.locator('#pomo-time')).toHaveText('01:00');
    expect((await lerSave(page))?.pomodorosCompleted ?? 0).toBe(0);

    await page.clock.fastForward('01:00');
    await expect(page.locator('#hud-energy')).toHaveText('5');
    await expect(page.locator('#hud-coins')).toHaveText('5');
    await expect(page.locator('#pomo-phase')).toContainText('Pausa');
    await expect(page.locator('#pomo-time')).toHaveText('05:00');

    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(1);
    expect(save.energy).toBe(5);
    expect(save.coins).toBe(5);
    expect(save.achievements).toContain('first_pomodoro');
    expect(save.plantedTrees).toHaveLength(1);
  });

  test('conta pelo relógio do aparelho: aba escondida não atrasa a sessão', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await clicar(page, '#pomo-btn-start');

    // Aba escondida: o navegador para de entregar os tiques, mas a hora passa.
    // O relógio parado é o que garante que nenhum tique escape no teste.
    await congelarRelogio(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await pularRelogio(page, 26);
    expect((await lerSave(page))?.pomodorosCompleted ?? 0).toBe(0);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.resume();

    await expect(page.locator('#hud-energy')).toHaveText('5');
    expect((await lerSave(page)).pomodorosCompleted).toBe(1);
  });

  test('pausar segura o tempo e continuar retoma de onde parou', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('05:00');
    await clicar(page, '#pomo-btn-pause');
    await expect(page.locator('#pomo-time')).toHaveText('20:00');

    await page.clock.fastForward('40:00');
    await expect(page.locator('#pomo-time')).toHaveText('20:00');
    expect((await lerSave(page))?.pomodorosCompleted ?? 0).toBe(0);

    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('01:00');
    await expect(page.locator('#pomo-time')).toHaveText('19:00');
  });

  test('reiniciar no meio não rende nada e zera a sequência', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await fazerPomodoro(page);
    await expect(page.locator('#pomo-streak')).toContainText('Sequência: 1');

    await clicar(page, '#pomo-btn-skip');
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('24:00');
    await clicar(page, '#pomo-btn-reset');
    await expect(page.locator('#pomo-time')).toHaveText('25:00');
    await expect(page.locator('#pomo-streak')).toContainText('Sequência: 0');

    await page.clock.fastForward('30:00');
    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(1);
    expect(save.energy).toBe(5);
  });

  test('três sessões seguidas, com as pausas, liberam a Sequência Tripla', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);

    // foco, pausa curta, foco, pausa curta, foco
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('25:00');
    await expect(page.locator('#pomo-phase')).toContainText('Pausa');
    await page.clock.fastForward('00:02');
    await page.clock.fastForward('05:00');
    await expect(page.locator('#pomo-phase')).toContainText('Foco');

    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('25:00');
    await page.clock.fastForward('00:02');
    await page.clock.fastForward('05:00');
    await expect(page.locator('#pomo-phase')).toContainText('Foco');

    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('25:00');

    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(3);
    expect(save.bestStreak).toBe(3);
    expect(save.energy).toBe(9);
    expect(save.coins).toBe(15);
    expect(save.achievements).toEqual(expect.arrayContaining(['first_pomodoro', 'streak_3']));
  });

  test('a quarta sessão dá a pausa longa de 15 minutos', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    for (let i = 0; i < 3; i++) {
      await fazerPomodoro(page);
      await expect(page.locator('#pomo-time')).toHaveText('05:00');
    }
    await fazerPomodoro(page);
    await expect(page.locator('#pomo-time')).toHaveText('15:00');
  });

  test('recarregar a página no meio do foco não perde a sessão', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('10:00');

    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await abrirPomodoro(page);
    await expect(page.locator('#pomo-time')).toHaveText(/^1[45]:\d\d$/);
    await expect(page.locator('#pomo-btn-pause')).toBeVisible();

    await page.clock.fastForward('15:00');
    await expect(page.locator('#hud-energy')).toHaveText('5');
    expect((await lerSave(page)).pomodorosCompleted).toBe(1);
  });

  test('sessão que termina com a página fechada é paga uma vez ao voltar', async ({ page }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('10:00');

    // A página fica fora do ar por 20 minutos e volta.
    await pularRelogio(page, 20);
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await expect(page.locator('#hud-energy')).toHaveText('5');

    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    const save = await lerSave(page);
    expect(save.pomodorosCompleted).toBe(1);
    expect(save.energy).toBe(5);
    expect(save.coins).toBe(5);
  });

  test('aba duplicada não ganha a mesma sessão duas vezes', async ({ page, context }) => {
    await abrirSite(page);
    await abrirPomodoro(page);
    await clicar(page, '#pomo-btn-start');
    await page.clock.fastForward('10:00');
    const sessao = await page.evaluate(() => sessionStorage.getItem('ecoverse_pomodoro_sessao'));
    expect(JSON.parse(sessao).isRunning).toBe(true);

    // Duplicar a aba copia o sessionStorage, e com ele a sessão em andamento.
    const copia = await context.newPage();
    await copia.addInitScript((valor) => {
      if (!sessionStorage.getItem('ecoverse_pomodoro_sessao')) sessionStorage.setItem('ecoverse_pomodoro_sessao', valor);
    }, sessao);
    await abrirSite(copia);
    expect(await copia.evaluate(() => JSON.parse(sessionStorage.getItem('ecoverse_pomodoro_sessao')).isRunning)).toBe(true);

    // O relógio simulado vale para as duas abas: as duas sessões vencem juntas.
    await page.clock.fastForward('30:00');
    await expect(copia.locator('#pomo-phase')).toContainText('Pausa');
    await expect(page.locator('#pomo-phase')).toContainText('Pausa');

    // Aba em segundo plano não anima o HUD, então cada uma vem para a frente na sua vez.
    await copia.bringToFront();
    await expect(copia.locator('#hud-energy')).toHaveText('5');
    await expect(copia.locator('#hud-coins')).toHaveText('5');
    await page.bringToFront();
    await expect(page.locator('#hud-energy')).toHaveText('5');
    await expect(page.locator('#hud-coins')).toHaveText('5');
    const save = await lerSave(copia);
    expect(save.pomodorosCompleted).toBe(1);
    expect(save.energy).toBe(5);
    expect(save.coins).toBe(5);
  });
});
