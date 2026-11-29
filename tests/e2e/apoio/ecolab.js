// Jogador automático do EcoLab. Sabe as respostas pelo catálogo (o jogo não
// as expõe na página) e joga pela interface: clique nos botões ou teclado,
// lendo o item da vez em data-item, data-vez e data-situacao.

import { expect, janelaAssentada } from './base.js';
import { EXPERIMENTOS, experimentoPorId } from '../../../src/js/modules/ecolab/catalogo.js';
import { estrelasPorErros, estrelasPorRastro } from '../../../src/js/modules/ecolab/progresso.js';

export { EXPERIMENTOS, experimentoPorId };

// Save com os nove experimentos liberados (cada anterior com uma estrela).
export const TUDO_ABERTO = Object.fromEntries(EXPERIMENTOS.slice(0, -1).map((e) => [e.id, 1]));

export const raiz = (page) => page.locator('.eco-jogo');
export const cartaoDoPainel = (page, id) => page.locator(`.ecolab-cartao[data-experimento="${id}"]`);

export async function abrirEcoLab(page) {
  await page.locator('#btn-menu').click();
  await page.locator('[data-menu-action="ecolab"]').click();
  await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
  await expect(page.locator('.ecolab-cartao')).toHaveCount(EXPERIMENTOS.length);
  await janelaAssentada(page);
}

export async function abrirExperimento(page, id, { jogar = true } = {}) {
  await cartaoDoPainel(page, id).click();
  await expect(page.locator('#minigame-container')).toHaveClass(/active/);
  await expect(page.locator('#mg-jogar')).toBeVisible({ timeout: 30_000 });
  if (!jogar) return;
  await page.locator('#mg-jogar').click();
  await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
}

async function seguir(page, teclado) {
  await expect(raiz(page)).toHaveAttribute('data-estado', 'explicando');
  const botao = page.locator('.eco-retorno__seguir');
  await expect(botao).toBeVisible();
  if (teclado) {
    await expect(botao).toBeFocused();
    await page.keyboard.press('Enter');
  } else {
    await botao.click();
  }
}

async function classificar(page, experimento, { erros, teclado, inicio, errosAntes }) {
  let errosFeitos = 0;
  for (let n = inicio; n < experimento.itens.length; n++) {
    await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
    await expect(raiz(page)).toHaveAttribute('data-vez', String(n + 1));
    const id = await raiz(page).getAttribute('data-item');
    const item = experimento.itens.find((i) => i.id === id);
    const certo = experimento.alvos.findIndex((a) => a.id === item.alvo);
    if (errosFeitos < erros) {
      const usados = await page.locator('.eco-alvo[data-usado="true"]').evaluateAll((els) => els.map((el) => el.dataset.alvo));
      const errado = experimento.alvos.findIndex((a, i) => i !== certo && !usados.includes(a.id));
      if (errado >= 0) {
        if (teclado) await page.keyboard.press(String(errado + 1));
        else await page.locator(`.eco-alvo[data-alvo="${experimento.alvos[errado].id}"]`).click();
        await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'errado');
        errosFeitos++;
      }
    }
    if (teclado) await page.keyboard.press(String(certo + 1));
    else await page.locator(`.eco-alvo[data-alvo="${item.alvo}"]`).click();
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'certo');
    await seguir(page, teclado);
  }
  return estrelasPorErros(errosAntes + errosFeitos);
}

// No teclado, Tab até o primeiro cartão e setas até o certo.
async function focarCartao(page, alvoId) {
  const focado = () => page.evaluate(() => document.activeElement?.dataset?.passo ?? null);
  for (let i = 0; i < 20 && !(await focado()); i++) await page.keyboard.press('Tab');
  const ids = await page.locator('.eco-cartao').evaluateAll((els) => els.map((el) => el.dataset.passo));
  const atual = ids.indexOf(await focado());
  const destino = ids.indexOf(alvoId);
  expect(atual).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < (destino - atual + ids.length) % ids.length; i++) await page.keyboard.press('ArrowRight');
  expect(await focado()).toBe(alvoId);
}

async function ordenar(page, experimento, { erros, teclado, inicio, errosAntes }) {
  let errosFeitos = 0;
  for (let n = inicio; n < experimento.passos.length; n++) {
    await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
    await expect(raiz(page)).toHaveAttribute('data-vez', String(n + 1));
    const passo = experimento.passos[n];
    if (errosFeitos < erros && n < experimento.passos.length - 1) {
      const errado = experimento.passos[n + 1].id;
      if (teclado) {
        await focarCartao(page, errado);
        await page.keyboard.press('Enter');
      } else {
        await page.locator(`.eco-cartao[data-passo="${errado}"]`).click();
      }
      await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'errado');
      errosFeitos++;
    }
    if (teclado) {
      await focarCartao(page, passo.id);
      await page.keyboard.press(n % 2 ? 'Enter' : ' ');
    } else {
      await page.locator(`.eco-cartao[data-passo="${passo.id}"]`).click();
    }
    await expect(page.locator(`.eco-trilha .eco-degrau[data-passo="${passo.id}"]`)).toHaveCount(1);
  }
  await seguir(page, teclado);
  return estrelasPorErros(errosAntes + errosFeitos);
}

// escolha(situacao) devolve o índice da opção; por padrão, a de menos rastro.
const menosRastro = (s) => s.opcoes.reduce((m, o, i) => (o.rastro < s.opcoes[m].rastro ? i : m), 0);
export const maisRastro = (s) => s.opcoes.reduce((m, o, i) => (o.rastro > s.opcoes[m].rastro ? i : m), 0);

async function decidir(page, experimento, { teclado, inicio, rastroAntes, escolha = menosRastro }) {
  let rastro = rastroAntes;
  for (let n = inicio; n < experimento.situacoes.length; n++) {
    await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
    const id = await raiz(page).getAttribute('data-situacao');
    const situacao = experimento.situacoes.find((s) => s.id === id);
    const i = escolha(situacao);
    rastro += situacao.opcoes[i].rastro;
    if (teclado) await page.keyboard.press(String(i + 1));
    else await page.locator(`.eco-opcao[data-opcao="${i}"]`).click();
    await expect(page.locator('.eco-medidor')).toHaveAttribute('aria-valuenow', String(rastro));
    await seguir(page, teclado);
  }
  return estrelasPorRastro(rastro);
}

const MECANICAS = { classificar, ordenar, decidir };

// Joga o experimento aberto de onde ele estiver até o fim e devolve as
// estrelas que a partida tem de dar, contando o que já foi feito antes.
// Termina na tela de resultado do shell.
export async function jogarExperimento(page, id, { erros = 0, teclado = false, escolha } = {}) {
  const experimento = experimentoPorId(id);
  await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
  const inicio = Number(await raiz(page).getAttribute('data-vez')) - 1;
  const hudErros = page.locator('.mg-hud__item[data-hud="erros"] dd');
  const errosAntes = (await hudErros.count()) ? Number(await hudErros.textContent()) : 0;
  const medidor = page.locator('.eco-medidor');
  const rastroAntes = (await medidor.count()) ? Number(await medidor.getAttribute('aria-valuenow')) : 0;
  if (teclado) await page.locator('#mg-grid').focus();
  const estrelas = await MECANICAS[experimento.mecanica](page, experimento, { erros, teclado, escolha, inicio, errosAntes, rastroAntes });
  await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'resultado');
  return estrelas;
}

// Sai pela tela de resultado e espera o painel do EcoLab reabrir.
export async function voltarAoPainel(page) {
  await page.locator('#mg-resultado-continuar').click();
  await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
  await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
  await expect(page.locator('.ecolab-cartao')).toHaveCount(EXPERIMENTOS.length);
}
