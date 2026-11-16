import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, abrirCardDaMissao } from './apoio/base.js';

// Regras do WCAG 2.2 A e AA. O canvas do globo fica de fora: é desenho, e o
// acesso às missões por teclado é conferido nos testes do globo.
async function violacoes(page, seletor) {
  let analise = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (seletor) analise = analise.include(seletor);
  const resultado = await analise.exclude('#globe-wrapper canvas').analyze();
  return resultado.violations
    .map((v) => ({ ...v, nodes: v.nodes.filter((no) => !excecao(v.id, no)) }))
    .filter((v) => v.nodes.length > 0)
    .map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
}

// Num globo que gira, dois marcadores podem ficar um em cima do outro, e o
// axe acusa o espaço entre os alvos (WCAG 2.5.8). O critério aceita isso
// quando a mesma função tem outro controle na página que cumpre a regra: é
// a lista de missões do menu, que tem teste próprio de tamanho e teclado.
function excecao(regra, no) {
  return regra === 'target-size' && no.target.some((alvo) => String(alvo).includes('.globe-marker'));
}

const TELAS = [
  { nome: 'tela principal', abrir: async () => {}, seletor: null },
  {
    nome: 'card da missão',
    abrir: async (page) => abrirCardDaMissao(page, 1),
    seletor: '#modal-mission'
  },
  {
    nome: 'lista de missões',
    abrir: async (page) => {
      await page.locator('#btn-menu').click();
      await page.locator('[data-menu-action="missions"]').click();
      await expect(page.locator('#modal-missions')).toHaveClass(/active/);
    },
    seletor: '#modal-missions'
  },
  {
    nome: 'painel dos biomas',
    abrir: async (page) => {
      await page.locator('#btn-impact').click();
      await expect(page.locator('#modal-biomes')).toHaveClass(/active/);
      await expect(page.locator('.imp-cartao')).toHaveCount(8);
    },
    seletor: '#modal-biomes'
  },
  {
    nome: 'menu',
    abrir: async (page) => { await page.locator('#btn-menu').click(); await expect(page.locator('#modal-menu')).toHaveClass(/active/); },
    seletor: '#modal-menu'
  },
  {
    nome: 'Pomodoro',
    abrir: async (page) => { await page.locator('#btn-pomodoro').dispatchEvent('click'); await expect(page.locator('#modal-pomodoro')).toHaveClass(/active/); },
    seletor: '#modal-pomodoro'
  },
  {
    nome: 'conquistas',
    abrir: async (page) => { await page.locator('#btn-achievements').click(); await expect(page.locator('#modal-achievements')).toHaveClass(/active/); },
    seletor: '#modal-achievements'
  },
  {
    nome: 'galeria de quizzes',
    abrir: async (page) => { await page.locator('#btn-quiz-ods').click(); await expect(page.locator('#quiz-ods-container')).toHaveClass(/active/); },
    seletor: '#quiz-ods-container'
  }
];

test.describe('acessibilidade automática (axe)', () => {
  for (const tela of TELAS) {
    test(`${tela.nome} sem violação de WCAG 2.2 AA`, async ({ page }) => {
      await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
      await tela.abrir(page);
      await page.waitForTimeout(600);
      expect(await violacoes(page, tela.seletor)).toEqual([]);
    });
  }

  // No celular o HUD muda de forma (botões em coluna, rótulos menores), e um
  // rótulo escondido ali deixava o botão dos quizzes sem nome.
  test('tela principal no celular sem violação de WCAG 2.2 AA', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await abrirSite(page, { save: { energy: 3, coins: 0, completed: [1] } });
    await page.waitForTimeout(600);
    expect(await violacoes(page, TELAS[0].seletor)).toEqual([]);
    await expect(page.locator('#btn-quiz-ods')).toHaveAccessibleName('Quizzes');
    await expect(page.locator('#btn-quiz-ods .hud-btn-label')).toBeVisible();
  });
});
