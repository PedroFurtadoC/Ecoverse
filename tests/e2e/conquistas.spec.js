import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, concluirPartida, lerSave, lerHud } from './apoio/base.js';
import { jogosDeMentira, jogarMissao, fazerPomodoro, fecharPomodoro, jogarTriagemPerfeita } from './apoio/jornada.js';
import { ACHIEVEMENTS, MISSIONS, QUIZ_ODS_DATA } from '../../src/js/config/data.js';

const conquistas = async (page) => ((await lerSave(page))?.achievements ?? []);

async function responderQuizPerfeito(page, odsId) {
  const ods = QUIZ_ODS_DATA.find((q) => q.id === odsId);
  await page.locator('#btn-quiz-ods').click();
  await page.locator(`.quiz-ods-card[data-ods="${odsId}"]`).click();
  for (let n = 1; n <= 5; n++) {
    await expect(page.locator('#qop-qnum')).toHaveText(`Pergunta ${n} de 5`);
    const enunciado = (await page.locator('#qop-question').textContent()).trim();
    const pergunta = ods.questions.find((p) => p.q === enunciado);
    await page.locator('.qop-option').nth(pergunta.correct).click();
    // Com o relógio simulado, o avanço para a próxima pergunta precisa de um empurrão.
    await page.clock.fastForward(1300);
  }
  await expect(page.locator('#qop-result')).toBeVisible();
  await page.locator('#qop-result-btn').click();
  await page.keyboard.press('Escape');
}

test.describe('conquistas', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
  });

  // A jornada inteira de um jogador novo, pelo caminho que o jogo oferece:
  // só inicia missão com energia, e a energia que falta vem de sessões de
  // foco. As partidas usam jogos de mentira (a vitória de verdade em cada
  // minigame tem teste próprio); o resto é o jogo real.
  test('um jogador novo chega às 16 conquistas, cada uma no momento esperado', async ({ page }) => {
    test.setTimeout(240_000);
    await jogosDeMentira(page, { 1: 'perfeito', 2: 'perfeito', 3: 'perfeito' });
    await abrirSite(page);
    expect(await conquistas(page)).toEqual([]);

    const liberadaEm = {};
    const anotar = async (momento) => {
      for (const id of await conquistas(page)) liberadaEm[id] ??= momento;
    };

    let pomodoros = 0;
    for (const missao of MISSIONS) {
      while ((await lerHud(page)).energia < missao.costEnergy) {
        await fazerPomodoro(page);
        pomodoros++;
        await anotar(`pomodoro ${pomodoros}`);
      }
      if (await page.locator('#modal-pomodoro.active').count()) await fecharPomodoro(page);
      await jogarMissao(page, missao.id);
      await anotar(`missão ${missao.id}`);
    }

    // Fechar as oito missões pede exatamente 11 sessões de foco.
    expect(pomodoros).toBe(11);
    expect(await lerHud(page)).toMatchObject({ energia: 0, missoes: '8/8' });
    expect((await lerSave(page)).coins).toBe(288 + 11 * 5);

    while (pomodoros < 25) {
      await fazerPomodoro(page);
      pomodoros++;
      await anotar(`pomodoro ${pomodoros}`);
    }
    await fecharPomodoro(page);

    await jogarTriagemPerfeita(page);
    await page.locator('#mg-resultado-continuar').click({ force: true });
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await anotar('triagem escondida');

    expect(liberadaEm).toEqual({
      first_mission: 'missão 1',
      minigame_perfect: 'missão 1',
      first_pomodoro: 'pomodoro 1',
      missions_3: 'missão 3',
      separates_3: 'missão 3',
      coins_50: 'missão 3',
      streak_3: 'pomodoro 3',
      pomo_5: 'pomodoro 5',
      logistics_5: 'missão 5',
      impact_5: 'missão 5',
      impact_10: 'missão 7',
      coins_200: 'missão 7',
      pomo_10: 'pomodoro 10',
      all_missions: 'missão 8',
      pomo_25: 'pomodoro 25',
      egg_triagem: 'triagem escondida'
    });
    expect(Object.keys(liberadaEm).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());

    // A galeria mostra as 16, e tudo continua lá depois de recarregar.
    await page.locator('#btn-achievements').click();
    await expect(page.locator('#achievements-counter')).toHaveText('16/16');
    await expect(page.locator('.achievement-card.unlocked')).toHaveCount(16);
    await expect(page.locator('.achievement-card.locked')).toHaveCount(0);

    const antes = await lerSave(page);
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    const depois = await lerSave(page);
    expect([...depois.achievements].sort()).toEqual([...antes.achievements].sort());
    expect(depois.coins).toBe(antes.coins);
    expect(depois.completed).toEqual(antes.completed);
    await page.locator('#btn-achievements').click();
    await expect(page.locator('#achievements-counter')).toHaveText('16/16');
  });

  test('cada conquista avisa na tela uma vez só', async ({ page }) => {
    await jogosDeMentira(page);
    await abrirSite(page);

    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await concluirPartida(page);
    await expect(page.locator('.achievement-notification')).toHaveCount(1);
    await expect(page.locator('.achievement-notification')).toContainText('Primeiro Passo');
    await page.clock.fastForward(6000);
    await expect(page.locator('.achievement-notification')).toHaveCount(0);

    await abrirCardDaMissao(page, 2);
    await iniciarMissao(page);
    await concluirPartida(page);
    await expect(page.locator('#hud-progress-text')).toHaveText('2/8');
    await expect(page.locator('.achievement-notification')).toHaveCount(0);
    expect(await conquistas(page)).toEqual(['first_mission']);
  });

  test('moeda de quiz também fecha a conquista de moedas, na hora', async ({ page }) => {
    await abrirSite(page, { save: { energy: 3, coins: 30, completed: [1], achievements: ['first_mission'] } });
    expect(await conquistas(page)).toEqual(['first_mission']);
    await responderQuizPerfeito(page, 1);
    const save = await lerSave(page);
    expect(save.coins).toBe(60);
    expect(save.achievements).toContain('coins_50');
  });

  test('vitória sem ser perfeita não conta para a Triagem Perfeita', async ({ page }) => {
    await jogosDeMentira(page);
    await abrirSite(page);
    await jogarMissao(page, 1);
    const save = await lerSave(page);
    expect(save.perfectMinigames ?? 0).toBe(0);
    expect(save.achievements).not.toContain('minigame_perfect');
  });

  test('revisita perfeita conta para a triagem, mas não paga moedas de novo', async ({ page }) => {
    await jogosDeMentira(page, { 1: 'perfeito' });
    await abrirSite(page, { save: { energy: 2, coins: 10, impact: 0.5, completed: [1], achievements: ['first_mission'] } });
    await jogarMissao(page, 1);
    const save = await lerSave(page);
    expect(save.perfectMinigames).toBe(1);
    expect(save.achievements).toContain('minigame_perfect');
    expect(save.coins).toBe(10);
    expect(save.energy).toBe(2);
    expect(save.completed).toEqual([1]);
  });

  test('derrota devolve a energia e não libera nada', async ({ page }) => {
    await jogosDeMentira(page, { 1: 'derrota' });
    await abrirSite(page);
    await jogarMissao(page, 1);
    const save = await lerSave(page);
    expect(save.energy).toBe(3);
    expect(save.completed ?? []).toEqual([]);
    expect(save.achievements ?? []).toEqual([]);
  });

  test('em modo de teste nenhuma conquista de missão é dada', async ({ page }) => {
    await jogosDeMentira(page, { 1: 'perfeito' });
    await abrirSite(page, { dev: true });
    await jogarMissao(page, 1);
    const save = await lerSave(page);
    expect(save?.achievements ?? []).toEqual([]);
    expect(save?.completed ?? []).toEqual([]);
  });

  test('save antigo com progresso que já vale conquista recebe a conquista ao abrir', async ({ page }) => {
    await abrirSite(page, { save: { energy: 1, coins: 120, impact: 6, completed: [1, 2, 3, 4, 5], pomodorosCompleted: 6, achievements: [] } });
    await expect.poll(() => conquistas(page)).toEqual(expect.arrayContaining([
      'first_mission', 'missions_3', 'logistics_5', 'coins_50', 'impact_5', 'first_pomodoro', 'pomo_5'
    ]));
  });
});
