import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave, lerHud } from './apoio/base.js';
import { jogosDeMentira, jogarMissao } from './apoio/jornada.js';
import { sessaoFalsa, mockNuvem } from './apoio/nuvem.js';

const linhaVazia = (userId, extra = {}) => ({
  user_id: userId, energy: 3, coins: 0, impact: 0, completed: [], achievements: [], planted_trees: [],
  pomodoros_completed: 0, best_streak: 0, perfect_minigames: 0, quizzes: {}, ...extra
});

test.describe('integridade do progresso', () => {
  test('missão concluída paga uma vez e continua paga depois de recarregar', async ({ page }) => {
    await jogosDeMentira(page);
    await abrirSite(page);
    await jogarMissao(page, 1);
    expect(await lerHud(page)).toEqual({ energia: 2, moedas: 10, missoes: '1/8' });

    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    expect(await lerHud(page)).toEqual({ energia: 2, moedas: 10, missoes: '1/8' });

    // Jogar de novo é revisita: não cobra energia nem paga outra vez.
    await abrirCardDaMissao(page, 1);
    await expect(page.locator('#mission-cost')).toHaveText('Grátis (já completada)');
    await iniciarMissao(page);
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    const save = await lerSave(page);
    expect(save.completed).toEqual([1]);
    expect(save.coins).toBe(10);
    expect(save.energy).toBe(2);
  });

  test('a mesma missão aberta em duas abas conclui uma vez só', async ({ page, context }) => {
    await jogosDeMentira(page);
    await abrirSite(page);
    const outra = await context.newPage();
    await jogosDeMentira(outra);
    await abrirSite(outra);

    // As duas abas abrem a missão 1 antes de qualquer uma concluir.
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page, { jogar: false });
    await abrirCardDaMissao(outra, 1);
    await iniciarMissao(outra, { jogar: false });

    await page.locator('#mg-jogar').click();
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#hud-coins')).toHaveText('10');

    // A segunda aba recebe o save da primeira e só então termina a partida.
    await expect(outra.locator('#hud-progress-text')).toHaveText('1/8');
    await outra.locator('#mg-jogar').click();
    await expect(outra.locator('#minigame-container')).not.toHaveClass(/active/);

    for (const aba of [page, outra]) {
      await expect(aba.locator('#hud-coins')).toHaveText('10');
      await expect(aba.locator('#hud-progress-text')).toHaveText('1/8');
      await expect(aba.locator('#hud-energy')).toHaveText('2');
    }
    const save = await lerSave(outra);
    expect(save.completed).toEqual([1]);
    expect(save.coins).toBe(10);
    expect(save.energy).toBe(2);
    expect(save.achievements).toEqual(['first_mission']);
  });

  test('o que uma aba faz aparece na outra sem apagar o que ela já tinha', async ({ page, context }) => {
    await jogosDeMentira(page);
    await abrirSite(page, { save: { energy: 9, coins: 0, completed: [] } });
    const outra = await context.newPage();
    await jogosDeMentira(outra);
    await abrirSite(outra);

    await jogarMissao(page, 1);
    await expect(outra.locator('#hud-progress-text')).toHaveText('1/8');
    await jogarMissao(outra, 2);
    await expect(page.locator('#hud-progress-text')).toHaveText('2/8');

    const save = await lerSave(page);
    expect([...save.completed].sort()).toEqual([1, 2]);
    expect(save.coins).toBe(25);
  });

  test('progresso feito com a gravação fora do ar sobe quando a rede volta', async ({ page, erros }) => {
    erros.tolerar(/\[sync\]|Failed to load resource/);
    await jogosDeMentira(page);
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, { progresso: { [sessao.id]: linhaVazia(sessao.id) } });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });

    nuvem.falharGravacao = true;
    await jogarMissao(page, 1);
    await page.waitForTimeout(3000);
    expect(nuvem.progresso[sessao.id].completed).toEqual([]);
    expect((await lerSave(page)).completed).toEqual([1]);

    // A rede volta, e a pessoa volta para a aba: o jogo confere a nuvem e sobe o que faltava.
    nuvem.falharGravacao = false;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => nuvem.progresso[sessao.id].completed, { timeout: 10_000 }).toEqual([1]);
    expect(nuvem.progresso[sessao.id].coins).toBe(10);
    expect(nuvem.progresso[sessao.id].achievements).toEqual(['first_mission']);
  });

  test('progresso que chega da nuvem fecha as conquistas que ele merece', async ({ page }) => {
    const sessao = sessaoFalsa();
    await mockNuvem(page, {
      progresso: {
        [sessao.id]: linhaVazia(sessao.id, { energy: 2, coins: 120, impact: 6, completed: [1, 2, 3, 4, 5], achievements: ['first_mission'] })
      }
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    await expect.poll(async () => (await lerSave(page)).achievements).toEqual(
      expect.arrayContaining(['first_mission', 'missions_3', 'logistics_5', 'coins_50', 'impact_5'])
    );
  });
});
