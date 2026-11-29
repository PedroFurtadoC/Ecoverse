import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, janelaAssentada, lerSave, lerHud } from './apoio/base.js';
import { painel, relatorio, APELIDO_DO_JOGADOR } from '../../src/js/modules/squad/demo.js';

// Texto que só existe no pacote do protótipo: serve para saber se ele foi baixado.
const MARCA_DO_PACOTE = 'ecoverse_squad_aula';

const SAVE = {
  energy: 3,
  coins: 50,
  completed: [1, 2],
  quizzes: { 6: { score: 4, perfect: false, attempts: 1 }, 12: { score: 2, perfect: false, attempts: 1 } },
  pomodorosCompleted: 0
};

const aba = (page, id) => page.locator(`#sq-aba-${id}`);
const painelDaAba = (page, id) => page.locator(`#sq-painel-${id}`);

// Liga o protótipo como quem abriu o site com ?squad=1 antes.
async function abrirComChave(page, opcoes) {
  await page.addInitScript(() => sessionStorage.setItem('ecoverse_squad', '1'));
  await abrirSite(page, opcoes);
}

// Com o relógio simulado parado, o atraso do menu só passa com runFor.
async function abrirTurma(page, { relogioParado = false } = {}) {
  await page.locator('#btn-menu').click();
  await page.locator('[data-menu-action="squad"]').click();
  if (relogioParado) await page.clock.runFor(500);
  await expect(page.locator('#modal-squad')).toHaveClass(/active/);
  await expect(page.locator('#squad-corpo .sq')).toBeVisible();
  await janelaAssentada(page);
}

// Pula o relógio do aparelho e deixa passar só o último segundo, para o
// tique do painel rodar. Rodar minutos inteiros com runFor desenharia o globo
// milhares de vezes, e a máquina dos testes não aguenta.
async function avancar(page, ms) {
  const agora = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(new Date(agora + ms - 1000));
  await page.clock.runFor(1000);
}

async function fecharTurma(page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-squad')).not.toHaveClass(/active/);
}

function vigiarPacotes(page) {
  const pacotes = [];
  page.on('response', async (resposta) => {
    const url = resposta.url();
    if (!/\.(js|css)(\?|$)/.test(url) || !url.startsWith('http://localhost:')) return;
    try {
      pacotes.push({ url, temMarca: (await resposta.text()).includes(MARCA_DO_PACOTE) });
    } catch (e) {
      pacotes.push({ url, temMarca: false });
    }
  });
  return pacotes;
}

test.describe('EcoSquad: protótipo da turma', () => {
  test('sem a chave, o item do menu não aparece e o pacote do protótipo não é baixado', async ({ page }) => {
    const pacotes = vigiarPacotes(page);
    await abrirSite(page);
    await page.locator('#btn-menu').click();
    await expect(page.locator('#modal-menu')).toHaveClass(/active/);
    await expect(page.locator('[data-menu-action="squad"]')).toBeHidden();
    await page.waitForTimeout(500);
    expect(pacotes.length).toBeGreaterThan(0);
    expect(pacotes.filter((p) => p.temMarca || /squad/i.test(p.url))).toEqual([]);
  });

  test('com ?squad=1, o item aparece e o painel abre com o aviso de demonstração', async ({ page }) => {
    const pacotes = vigiarPacotes(page);
    await page.goto('/?squad=1');
    await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 30_000 });
    await abrirTurma(page);
    await expect(page.locator('#sq-aviso')).toContainText(
      'Protótipo com uma turma de demonstração. Nada do que aparece aqui é enviado ou guardado fora deste aparelho.'
    );
    await expect(page.locator('.sq-cabeca__turma')).toHaveText('6º B (demonstração)');
    await expect(page.locator('.sq-apelido')).toHaveText(APELIDO_DO_JOGADOR);
    await expect.poll(() => pacotes.some((p) => p.temMarca)).toBe(true);
  });

  test('as três abas funcionam pelo clique e pelas setas', async ({ page }) => {
    await abrirComChave(page);
    await abrirTurma(page);
    await expect(page.locator('#modal-squad [role="tab"]')).toHaveText(['Turma', 'Professor', 'Aula de 50 minutos']);
    await expect(aba(page, 'turma')).toHaveAttribute('aria-selected', 'true');
    await expect(painelDaAba(page, 'turma')).toBeVisible();
    await expect(painelDaAba(page, 'professor')).toBeHidden();

    await aba(page, 'professor').click();
    await expect(aba(page, 'professor')).toHaveAttribute('aria-selected', 'true');
    await expect(aba(page, 'turma')).toHaveAttribute('aria-selected', 'false');
    await expect(painelDaAba(page, 'professor')).toBeVisible();
    await expect(painelDaAba(page, 'turma')).toBeHidden();

    await aba(page, 'aula').click();
    await expect(painelDaAba(page, 'aula')).toBeVisible();

    await aba(page, 'turma').click();
    await aba(page, 'turma').focus();
    await page.keyboard.press('ArrowRight');
    await expect(aba(page, 'professor')).toBeFocused();
    await expect(aba(page, 'professor')).toHaveAttribute('aria-selected', 'true');
    await expect(painelDaAba(page, 'professor')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(aba(page, 'aula')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(aba(page, 'turma')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(aba(page, 'aula')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(aba(page, 'turma')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(aba(page, 'aula')).toHaveAttribute('aria-selected', 'true');

    // Só a aba escolhida entra no Tab: dela, o próximo Tab vai para o conteúdo.
    await expect(page.locator('#modal-squad [role="tab"][tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(painelDaAba(page, 'aula')).toBeFocused();
  });

  test('a visão do aluno mostra as metas, a própria parte vinda do save e as conquistas', async ({ page }) => {
    await abrirComChave(page, { save: SAVE });
    await abrirTurma(page);
    const turma = painelDaAba(page, 'turma');

    await expect(turma.locator('.sq-parte__frase')).toHaveText('Você somou 2 missões, 1 quiz e 0 sessões de foco.');

    const esperado = painel(SAVE);
    const metas = turma.locator('.sq-meta');
    await expect(metas).toHaveCount(3);
    await expect(turma.locator('[role="progressbar"]')).toHaveCount(3);
    const missoes = esperado.metas[0];
    await expect(metas.nth(0).locator('.sq-meta__numero')).toHaveText(`${missoes.feito} de ${missoes.alvo} missões`);
    await expect(metas.nth(0).locator('[role="progressbar"]')).toHaveAttribute('aria-valuetext', `${missoes.feito} de ${missoes.alvo} missões`);
    await expect(metas.nth(0)).toHaveAttribute('data-batida', 'true');
    await expect(metas.nth(0).locator('.sq-meta__situacao')).toHaveText('✓Meta batida');
    await expect(metas.nth(1)).toHaveAttribute('data-batida', 'false');
    await expect(metas.nth(1).locator('.sq-meta__situacao')).toHaveText(/^Faltam? \d+ quiz/);
    await expect(metas.nth(2).locator('.sq-meta__situacao')).toHaveText(/^Faltam? \d+ sess/);

    await expect(turma.locator('.sq-conquista')).toHaveCount(1);
    await expect(turma.locator('.sq-conquista__titulo')).toHaveText('Missões em equipe');

    const semana = turma.locator('.sq-semana__item');
    const apelidos = esperado.participaram_na_semana;
    await expect(semana).toHaveCount(apelidos.length);
    await expect(semana).toHaveText(apelidos.map((a) => (a === APELIDO_DO_JOGADOR ? `${a} (você)` : a)));

    // O relatório do professor mostra a mesma parte, na linha do jogador.
    await aba(page, 'professor').click();
    const linha = page.locator('.sq-tabela tbody tr[data-voce="true"]');
    await expect(linha.locator('td')).toHaveText(['2', '1', '0', 'Hoje']);
  });

  test('a visão do aluno não mostra número de colega nem ranking', async ({ page }) => {
    await abrirComChave(page, { save: SAVE });
    await abrirTurma(page);
    const turma = painelDaAba(page, 'turma');
    await expect(turma.locator('.sq-meta')).toHaveCount(3);

    const esperado = painel(SAVE);
    // Os números que podem aparecer: somas, alvos, quanto falta, a própria
    // parte, o tamanho da turma e os números fixos dos textos.
    const permitidos = new Set([
      esperado.membros,
      ...Object.values(esperado.totais),
      ...Object.values(esperado.minha_parte),
      ...esperado.metas.flatMap((m) => [m.alvo, m.feito, Math.max(0, m.alvo - m.feito)]),
      3, 7, 25
    ].map(String));

    let texto = await turma.innerText();
    const apelidos = relatorio(SAVE).map((l) => l.apelido);
    for (const nome of [...apelidos, esperado.turma]) texto = texto.split(nome).join(' ');
    const numeros = texto.match(/\d+/g) ?? [];
    expect(numeros.filter((n) => !permitidos.has(n))).toEqual([]);

    // Cada colega aparece só com o apelido, sem nada do lado.
    for (const item of await turma.locator('.sq-semana__item:not([data-voce])').allInnerTexts()) {
      expect(apelidos).toContain(item.trim());
    }
    await expect(turma.locator('table')).toHaveCount(0);
    await expect(page.locator('#modal-squad')).not.toContainText(/ranking|posição|colocação|lugar/i);
  });

  test('o professor vê a tabela por apelido, em ordem alfabética, com o aviso', async ({ page }) => {
    await abrirComChave(page, { save: SAVE });
    await abrirTurma(page);
    await aba(page, 'professor').click();
    const professor = painelDaAba(page, 'professor');
    await expect(professor.locator('.sq-alerta')).toContainText('Não projete na sala');
    await expect(professor.locator('thead th[scope="col"]')).toHaveText(['Apelido', 'Missões', 'Quizzes aprovados', 'Sessões de foco', 'Último dia']);
    const linhas = relatorio(SAVE);
    await expect(professor.locator('tbody th[scope="row"]')).toHaveText(
      linhas.map((l) => (l.apelido === APELIDO_DO_JOGADOR ? `${l.apelido} (você)` : l.apelido))
    );
    await expect(professor.locator('tbody tr')).toHaveCount(24);
  });

  test('o relógio da aula anda, pausa, zera, segue com a aba escondida e sobrevive a fechar a janela', async ({ page }) => {
    test.setTimeout(120_000);
    await page.clock.install();
    await abrirComChave(page);
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await abrirTurma(page, { relogioParado: true });
    await aba(page, 'aula').click();
    const aula = painelDaAba(page, 'aula');
    const tempo = page.locator('#sq-tempo');
    await expect(tempo).toHaveText('00:00');
    await expect(page.locator('#sq-agora')).toHaveText('Aperte Iniciar quando a aula começar.');
    await expect(page.locator('.sq-etapa[aria-current="step"]')).toHaveCount(0);
    await expect(page.locator('#sq-pausar')).toBeDisabled();

    await page.locator('#sq-iniciar').click();
    await expect(page.locator('#sq-pausar')).toBeFocused();
    await avancar(page, 5 * 60_000 + 2_000);
    await expect(tempo).toHaveText('05:02');
    await expect(page.locator('.sq-etapa[aria-current="step"]')).toHaveAttribute('data-etapa', '1');
    await expect(page.locator('#sq-agora')).toHaveText('Agora: Missão 1 (5 a 12 min).');

    await page.locator('#sq-pausar').click();
    await expect(aula.locator('.sq-aula')).toHaveAttribute('data-relogio', 'pausado');
    await avancar(page, 3 * 60_000);
    await expect(tempo).toHaveText('05:02');
    await expect(page.locator('#sq-iniciar')).toHaveText('Continuar');

    // Fecha e abre: o relógio continua pausado no mesmo ponto.
    await fecharTurma(page);
    await avancar(page, 60_000);
    await abrirTurma(page, { relogioParado: true });
    await aba(page, 'aula').click();
    await expect(tempo).toHaveText('05:02');

    // Rodando com a janela fechada, o tempo conta do mesmo jeito (mais o meio
    // segundo de abrir a janela).
    await page.locator('#sq-iniciar').click();
    await fecharTurma(page);
    await avancar(page, 60_000);
    await abrirTurma(page, { relogioParado: true });
    await aba(page, 'aula').click();
    await expect(tempo).toHaveText('06:02');

    // Aba escondida: o navegador segura os timers, mas o relógio do sistema anda.
    const agora = await page.evaluate(() => Date.now());
    await page.clock.setSystemTime(new Date(agora + 10 * 60_000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(tempo).toHaveText('16:02');
    await expect(page.locator('.sq-etapa[aria-current="step"]')).toHaveAttribute('data-etapa', '2');

    // No fim dos 50 minutos ele para sozinho.
    await avancar(page, 40 * 60_000);
    await expect(tempo).toHaveText('50:00');
    await expect(page.locator('#sq-agora')).toHaveText('A aula chegou aos 50 minutos.');
    await expect(page.locator('#sq-iniciar')).toBeDisabled();

    await page.locator('#sq-zerar').click();
    await expect(tempo).toHaveText('00:00');
    await expect(page.locator('#sq-iniciar')).toBeFocused();
    await expect(page.locator('#sq-zerar')).toBeDisabled();
  });

  test('as etapas marcadas continuam marcadas ao fechar e abrir', async ({ page }) => {
    await abrirComChave(page);
    await abrirTurma(page);
    await aba(page, 'aula').click();
    const caixas = page.locator('.sq-etapa__marcar');
    await expect(caixas).toHaveCount(7);
    await expect(page.locator('.sq-etapa__faixa')).toHaveText(['0 a 5 min', '5 a 12 min', '12 a 18 min', '18 a 30 min', '30 a 38 min', '38 a 48 min', '48 a 50 min']);
    await page.locator('.sq-etapa').nth(0).locator('.sq-etapa__descricao').click();
    await caixas.nth(2).focus();
    await page.keyboard.press('Space');
    await expect(caixas.nth(0)).toBeChecked();
    await expect(caixas.nth(2)).toBeChecked();
    const rotulo = await page.locator('.sq-etapa__rotulo').first().boundingBox();
    expect(rotulo.height).toBeGreaterThanOrEqual(44);

    await fecharTurma(page);
    await abrirTurma(page);
    await aba(page, 'aula').click();
    await expect(caixas.nth(0)).toBeChecked();
    await expect(caixas.nth(1)).not.toBeChecked();
    await expect(caixas.nth(2)).toBeChecked();
    const guardado = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ecoverse_squad_aula')));
    expect(guardado.marcadas).toEqual([0, 2]);
  });

  test('usar o protótipo não muda energia, moedas nem o save', async ({ page }) => {
    await abrirComChave(page, { save: SAVE });
    const antes = await lerHud(page);
    const saveAntes = await lerSave(page);
    await abrirTurma(page);
    await aba(page, 'professor').click();
    await aba(page, 'aula').click();
    await page.locator('#sq-iniciar').click();
    await page.locator('.sq-etapa__marcar').first().check();
    await page.locator('#sq-pausar').click();
    await fecharTurma(page);
    expect(await lerHud(page)).toEqual(antes);
    const saveDepois = await lerSave(page);
    expect(saveDepois.energy).toBe(saveAntes.energy);
    expect(saveDepois.coins).toBe(saveAntes.coins);
    expect(saveDepois.completed).toEqual(saveAntes.completed);
  });

  for (const tela of [{ width: 375, height: 667 }, { width: 667, height: 375 }, { width: 1366, height: 768 }]) {
    test(`cabe sem rolagem lateral em ${tela.width}×${tela.height}`, async ({ page }) => {
      await page.setViewportSize(tela);
      await abrirComChave(page, { save: SAVE });
      await abrirTurma(page);
      for (const id of ['turma', 'professor', 'aula']) {
        await aba(page, id).click();
        await expect(painelDaAba(page, id)).toBeVisible();
        const medidas = await page.evaluate(() => {
          const janela = document.querySelector('#modal-squad .modal');
          return {
            pagina: document.documentElement.scrollWidth <= window.innerWidth,
            janela: janela.scrollWidth <= janela.clientWidth,
            direita: janela.getBoundingClientRect().right <= window.innerWidth,
            menorAlvo: Math.min(...[...document.querySelectorAll('#modal-squad .sq-aba, #modal-squad .sq-botao')]
              .filter((b) => b.getClientRects().length)
              .map((b) => Math.min(b.getBoundingClientRect().height, b.getBoundingClientRect().width)))
          };
        });
        expect(medidas, `aba ${id}`).toEqual({ pagina: true, janela: true, direita: true, menorAlvo: expect.any(Number) });
        expect(medidas.menorAlvo, `alvos da aba ${id}`).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator('#sq-aviso')).toBeVisible();
    });
  }

  for (const id of ['turma', 'professor', 'aula']) {
    test(`aba ${id} sem violação de WCAG 2.2 AA`, async ({ page }) => {
      await abrirComChave(page, { save: SAVE });
      await abrirTurma(page);
      await aba(page, id).click();
      await page.waitForTimeout(600);
      const resultado = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .include('#modal-squad')
        .analyze();
      expect(resultado.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`)).toEqual([]);
    });
  }
});
