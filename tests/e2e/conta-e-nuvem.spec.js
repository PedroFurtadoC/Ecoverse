import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, sairDoJogo, lerSave, lerHud, marcador } from './apoio/base.js';
import { sessaoFalsa, mockNuvem } from './apoio/nuvem.js';

const linhaDaNuvem = (userId, extra = {}) => ({
  user_id: userId, energy: 3, coins: 0, impact: 0, completed: [], achievements: [], planted_trees: [],
  pomodoros_completed: 0, best_streak: 0, perfect_minigames: 0, quizzes: {}, ...extra
});

async function abrirMenu(page) {
  await page.locator('#btn-menu').click();
  await expect(page.locator('#modal-menu')).toHaveClass(/active/);
}

test.describe('sem conta', () => {
  test('o jogo não fala com o banco de progresso', async ({ page }) => {
    const nuvem = await mockNuvem(page);
    await abrirSite(page);
    await abrirMenu(page);
    await expect(page.locator('[data-menu-action="auth"]').first()).toBeVisible();
    expect(nuvem.pedidos.filter((p) => p.includes('/rest/v1/progress'))).toEqual([]);
    expect(nuvem.gravacoes).toEqual([]);
  });

  test('o ranking mostra apelido e números, e trata o apelido como texto', async ({ page }) => {
    await mockNuvem(page, {
      ranking: [
        { user_id: 'a', display_name: 'Eco-explorador-A4F8', avatar_url: null, coins: 120, impact: 6, pomodoros_completed: 9, missions_count: 5, last_active: '2026-11-01T12:00:00Z' },
        { user_id: 'b', display_name: '<img src=x onerror="window.__xss=1">', avatar_url: null, coins: 80, impact: 3, pomodoros_completed: 4, missions_count: 3, last_active: '2026-11-02T12:00:00Z' }
      ]
    });
    await abrirSite(page);
    await abrirMenu(page);
    await page.locator('[data-menu-action="leaderboard"]').click();
    await expect(page.locator('.lb-row')).toHaveCount(2);
    await expect(page.locator('.lb-row').first()).toContainText('Eco-explorador-A4F8');
    await expect(page.locator('.lb-row').nth(1).locator('.lb-name')).toHaveText('<img src=x onerror="window.__xss=1">');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await expect(page.locator('#lb-body')).not.toContainText('@');
  });
});

test.describe('ranking geral: só aparece quem pede', () => {
  const linha = (nome, moedas, eu = false) => ({
    display_name: nome, coins: moedas, impact: 1, pomodoros_completed: 2, missions_count: 1, last_active: '2026-11-01T12:00:00Z', eu
  });
  const abrirRanking = async (page) => {
    await abrirMenu(page);
    await page.locator('[data-menu-action="leaderboard"]').click();
    await expect(page.locator('#modal-leaderboard')).toHaveClass(/active/);
  };

  test('banco ainda sem a migração da adesão: a lista antiga, com todo mundo, não é mostrada', async ({ page, erros }) => {
    erros.tolerar(/status of 404/);
    const nuvem = await mockNuvem(page, { rankingPorAdesao: false, ranking: [linha('Eco-explorador-B2C3', 90)] });
    await abrirSite(page);
    await abrirRanking(page);
    await expect(page.locator('#lb-body')).toHaveText('O ranking geral está sendo atualizado e volta em breve.');
    await expect(page.locator('.lb-row')).toHaveCount(0);
    await expect(page.locator('#lb-adesao')).toBeEmpty();
    expect(nuvem.pedidos.filter((p) => p.includes('get_leaderboard'))).toEqual([]);
  });

  test('visitante vê quem aderiu e a explicação de quem pode entrar', async ({ page }) => {
    await mockNuvem(page, { ranking: [linha('Eco-explorador-B2C3', 90)] });
    await abrirSite(page);
    await abrirRanking(page);
    await expect(page.locator('.lb-row')).toHaveCount(1);
    await expect(page.locator('#lb-adesao')).toContainText('18 anos ou mais');
    await expect(page.locator('#lb-form')).toHaveCount(0);
  });

  test('ranking vazio diz que ninguém pediu para aparecer', async ({ page }) => {
    await mockNuvem(page, { ranking: [] });
    await abrirSite(page);
    await abrirRanking(page);
    await expect(page.locator('#lb-body')).toHaveText('Ninguém pediu para aparecer no ranking ainda.');
  });

  test('quem tem conta só entra com as duas confirmações, e sai quando quiser', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      perfis: { [sessao.id]: { id: sessao.id, display_name: 'Eco-explorador-A4F8' } },
      ranking: [linha('Eco-explorador-B2C3', 90)]
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    await abrirRanking(page);

    const area = page.locator('#lb-adesao');
    await expect(area).toContainText('Você não aparece no ranking.');
    await expect(area).toContainText('Você apareceria como Eco-explorador-A4F8.');
    await expect(page.locator('.lb-row--me')).toHaveCount(0);

    // Sem as duas caixas marcadas, o pedido nem sai.
    await page.locator('#lb-entrar').click();
    await page.locator('#lb-maior-de-idade').check();
    await page.locator('#lb-entrar').click();
    await page.locator('#lb-maior-de-idade').uncheck();
    await page.locator('#lb-apelido-inventado').check();
    await page.locator('#lb-entrar').click();
    expect(nuvem.adesoes).toEqual([]);

    nuvem.ranking.push(linha('Eco-explorador-A4F8', 40, true));
    await page.locator('#lb-maior-de-idade').check();
    await page.locator('#lb-entrar').click();
    await expect(area).toContainText('Você aparece no ranking como Eco-explorador-A4F8.');
    expect(nuvem.adesoes).toEqual([{ maior_de_idade: true, apelido_inventado: true }]);
    await expect(page.locator('.lb-row')).toHaveCount(2);
    await expect(page.locator('.lb-row--me .lb-name')).toHaveText('Eco-explorador-A4F8');

    nuvem.ranking.pop();
    await page.locator('#lb-sair').click();
    await expect(area).toContainText('Você não aparece no ranking.');
    await expect(page.locator('.lb-row')).toHaveCount(1);
    expect(nuvem.noRanking.size).toBe(0);
  });

  test('quem já aderiu abre o ranking e vê a própria linha e a saída', async ({ page }) => {
    const sessao = sessaoFalsa();
    await mockNuvem(page, {
      perfis: { [sessao.id]: { id: sessao.id, display_name: 'Eco-explorador-A4F8' } },
      noRanking: [sessao.id],
      ranking: [linha('Eco-explorador-B2C3', 90), linha('Eco-explorador-A4F8', 40, true)]
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    await abrirRanking(page);
    await expect(page.locator('.lb-row--me .lb-name')).toHaveText('Eco-explorador-A4F8');
    await expect(page.locator('#lb-sair')).toBeVisible();
    await expect(page.locator('#lb-form')).toHaveCount(0);
  });

  test('a adesão funciona pelo teclado e não tem violação de acessibilidade', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      perfis: { [sessao.id]: { id: sessao.id, display_name: 'Eco-explorador-A4F8' } },
      ranking: [linha('Eco-explorador-B2C3', 90)]
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    await abrirRanking(page);
    await expect(page.locator('#lb-form')).toBeVisible();
    const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).include('#modal-leaderboard').analyze();
    expect(resultado.violations.map((v) => `${v.id} ${v.nodes[0].target.join(' ')}`)).toEqual([]);

    await page.locator('#lb-maior-de-idade').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await expect(page.locator('#lb-entrar')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#lb-adesao')).toContainText('Você aparece no ranking como');
    expect(nuvem.adesoes).toHaveLength(1);
  });
});

test.describe('com conta', () => {
  test('progresso que só existe na nuvem aparece ao abrir', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      perfis: { [sessao.id]: { display_name: 'Eco-explorador-A4F8', avatar_url: null, school: 'UNAERP', created_at: '2026-01-01T00:00:00Z' } },
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { energy: 6, coins: 80, impact: 2.5, completed: [1, 2, 3], achievements: ['first_mission', 'missions_3'] }) }
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });

    expect(await lerHud(page)).toEqual({ energia: 6, moedas: 80, missoes: '3/8' });
    expect(await page.evaluate(() => localStorage.getItem('ecoverse_save_v6_conta'))).toBe(sessao.id);
    await abrirMenu(page);
    await expect(page.locator('#menu-user-name')).toHaveText('Eco-explorador-A4F8');
    expect(nuvem.pedidos).toContain('GET /rest/v1/progress');
  });

  test('nuvem lenta: o globo abre virado para a missão da vez da conta, não para a primeira', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const sessao = sessaoFalsa();
    await mockNuvem(page, {
      demoraDaLeitura: 2000,
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { coins: 40, completed: [1, 2, 3, 4], achievements: ['first_mission', 'missions_3'] }) }
    });
    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });

    // A missão 5 fica em Madagascar, do outro lado do globo para quem olha a
    // Amazônia: o marcador dela só existe na página se a câmera virou.
    await expect(marcador(page, 5)).toHaveClass(/available/);
    await expect(marcador(page, 5).locator('.gm-label')).toBeVisible();
    expect(await lerHud(page)).toEqual({ energia: 3, moedas: 40, missoes: '4/8' });
  });

  test('progresso jogado sem conta só entra na conta se a pessoa aceitar', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { coins: 10, completed: [1], achievements: ['first_mission'] }) }
    });
    const perguntas = [];
    page.on('dialog', (dialogo) => { perguntas.push(dialogo.message()); dialogo.accept(); });

    await abrirSite(page, {
      save: { energy: 5, coins: 60, impact: 2.5, completed: [1, 2, 3], achievements: ['missions_3'] },
      extras: { [sessao.chave]: sessao.valor }
    });

    expect(perguntas).toHaveLength(1);
    expect(perguntas[0]).toContain('3 missões e 60 moedas');
    expect(await lerHud(page)).toEqual({ energia: 5, moedas: 60, missoes: '3/8' });

    await expect.poll(() => nuvem.gravacoes.length, { timeout: 8000 }).toBeGreaterThan(0);
    const gravado = nuvem.gravacoes.at(-1);
    expect(gravado.user_id).toBe(sessao.id);
    expect([...gravado.completed].sort()).toEqual([1, 2, 3]);
    // As conquistas dos dois lados se juntam, e a de moedas, que o progresso
    // sem conta já merecia, entra na hora.
    expect([...gravado.achievements].sort()).toEqual(['coins_50', 'first_mission', 'missions_3']);
    expect(gravado.coins).toBe(60);
  });

  test('recusar a junção descarta o progresso sem dono e fica só com a conta', async ({ page }) => {
    const sessao = sessaoFalsa();
    await mockNuvem(page, {
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { energy: 2, coins: 10, completed: [1] }) }
    });
    page.on('dialog', (dialogo) => dialogo.dismiss());

    await abrirSite(page, {
      save: { energy: 5, coins: 60, completed: [1, 2, 3] },
      extras: { [sessao.chave]: sessao.valor }
    });
    expect(await lerHud(page)).toEqual({ energia: 2, moedas: 10, missoes: '1/8' });
    expect((await lerSave(page)).completed).toEqual([1]);
  });

  test('save de outra conta no mesmo navegador não se mistura', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { energy: 4, coins: 15, completed: [1] }) }
    });
    const perguntas = [];
    page.on('dialog', (dialogo) => { perguntas.push(dialogo.message()); dialogo.accept(); });

    await abrirSite(page, {
      save: { energy: 9, coins: 500, completed: [1, 2, 3, 4, 5], achievements: ['logistics_5'] },
      extras: {
        [sessao.chave]: sessao.valor,
        ecoverse_save_v6_conta: 'conta-de-outra-pessoa',
        m1_best_score: '999'
      }
    });

    expect(perguntas).toEqual([]);
    expect(await lerHud(page)).toEqual({ energia: 4, moedas: 15, missoes: '1/8' });
    expect(await page.evaluate(() => localStorage.getItem('m1_best_score'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('ecoverse_save_v6_conta'))).toBe(sessao.id);
    await page.waitForTimeout(3000);
    for (const linha of nuvem.gravacoes) expect(linha.coins).toBeLessThan(500);
  });

  test('se a leitura da nuvem falha, nada é gravado por cima', async ({ page, erros }) => {
    erros.tolerar(/\[sync\]|Failed to load resource/);
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, { falharLeitura: true });

    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await sairDoJogo(page);
    await expect(page.locator('#hud-energy')).toHaveText('3');

    await page.waitForTimeout(3500);
    expect(nuvem.gravacoes).toEqual([]);
    expect((await lerSave(page)).energy).toBe(3);
  });

  test('depois de uma leitura boa, a jogada sobe uma vez, na linha da própria conta', async ({ page }) => {
    const sessao = sessaoFalsa();
    const nuvem = await mockNuvem(page, {
      progresso: { [sessao.id]: linhaDaNuvem(sessao.id, { coins: 20, completed: [1], energy: 5, achievements: ['first_mission'] }) }
    });

    await abrirSite(page, { extras: { [sessao.chave]: sessao.valor } });
    const antes = nuvem.gravacoes.length;
    await abrirCardDaMissao(page, 2);
    await iniciarMissao(page);
    await sairDoJogo(page);

    await expect.poll(() => nuvem.gravacoes.length, { timeout: 8000 }).toBe(antes + 1);
    const gravado = nuvem.gravacoes.at(-1);
    expect(gravado.user_id).toBe(sessao.id);
    expect(gravado.energy).toBe(5);
    expect(gravado.coins).toBe(20);
    expect(Object.keys(gravado).sort()).toEqual([
      'achievements', 'best_streak', 'coins', 'completed', 'energy', 'impact',
      'perfect_minigames', 'planted_trees', 'pomodoros_completed', 'quizzes', 'user_id'
    ]);
  });
});
