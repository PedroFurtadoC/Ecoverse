import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, abrirCardDaMissao } from './apoio/base.js';

// Violações que a versão 1.0.4 já tinha, medidas em 15/11/2026. A lista serve
// para o teste acusar qualquer violação nova; cada linha sai daqui quando a
// correção entrar.
const CONHECIDAS = [
  'label-content-name-mismatch #btn-pomodoro',
  'label-content-name-mismatch div[data-ods="1"]'
];

// Regras do WCAG 2.2 A e AA. O canvas do globo fica de fora: é desenho, e o
// acesso às missões por teclado é conferido nos testes do globo.
async function violacoes(page, seletor) {
  let analise = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  if (seletor) analise = analise.include(seletor);
  const resultado = await analise.exclude('#globe-wrapper canvas').analyze();
  return resultado.violations
    .filter((v) => !CONHECIDAS.includes(`${v.id} ${v.nodes[0].target.join(' ')}`))
    .map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
}

const TELAS = [
  { nome: 'tela principal', abrir: async () => {}, seletor: null },
  {
    nome: 'card da missão',
    abrir: async (page) => abrirCardDaMissao(page, 1),
    seletor: '#modal-mission'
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
});
