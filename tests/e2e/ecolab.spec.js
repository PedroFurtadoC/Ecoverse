import AxeBuilder from '@axe-core/playwright';
import { test, expect, abrirSite, lerSave, sairDoJogo } from './apoio/base.js';
import {
  EXPERIMENTOS, experimentoPorId, TUDO_ABERTO, maisRastro,
  raiz, cartaoDoPainel, abrirEcoLab, abrirExperimento, jogarExperimento, voltarAoPainel
} from './apoio/ecolab.js';

const SAVE_NOVO = { energy: 3, coins: 15 };
const comTudoAberto = { ...SAVE_NOVO, ecolab: TUDO_ABERTO };

async function violacoes(page, seletor) {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .include(seletor)
    .analyze();
  return resultado.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
}

test.describe('EcoLab', () => {
  // Uma partida inteira joga dezenas de cliques; numa máquina lenta passa de um minuto.
  test.describe.configure({ timeout: 150_000 });

  test('abre pelo menu com os nove experimentos, só o primeiro liberado', async ({ page }) => {
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await expect(page.locator('.ecolab-painel__nota')).toBeVisible();
    await expect(page.locator('.ecolab-resumo')).toContainText('0 de 27 estrelas');
    await expect(cartaoDoPainel(page, 'separacao')).toHaveAttribute('data-situacao', 'aberto');
    await expect(cartaoDoPainel(page, 'separacao')).not.toHaveAttribute('aria-disabled', 'true');
    for (const e of EXPERIMENTOS.slice(1)) {
      await expect(cartaoDoPainel(page, e.id)).toHaveAttribute('data-situacao', 'bloqueado');
      await expect(cartaoDoPainel(page, e.id)).toHaveAttribute('aria-disabled', 'true');
    }
    await expect(cartaoDoPainel(page, 'separacao').locator('.ecolab-estrelas')).toHaveAttribute('aria-label', '0 de 3 estrelas');
    await expect(cartaoDoPainel(page, 'reciclagem')).toContainText('Faça antes o experimento 1');
  });

  test('experimento 1 sem erro dá 3 estrelas, grava no save, libera o 2 e não mexe em moedas nem energia', async ({ page }) => {
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'separacao');
    await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText(experimentoPorId('separacao').objetivo);
    await expect(page.locator('.mg-hud__item[data-hud="vez"] dd')).toHaveText('1 de 8');

    expect(await jogarExperimento(page, 'separacao')).toBe(3);
    await expect(page.locator('#mg-cena')).toHaveAttribute('data-resultado', 'vitoria');
    await expect(page.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
    await expect(page.locator('.mg-resultado__numeros')).toContainText('★★★');
    await expect(page.locator('.mg-resultado__numeros')).toContainText('8 de 8');
    await expect(page.locator('.mg-resultado__aprendizado')).toContainText('CONAMA 275/2001');
    await expect(page.locator('.mg-resultado__aprendizado')).toContainText('logo na primeira tentativa');

    await voltarAoPainel(page);
    const save = await lerSave(page);
    expect(save.ecolab).toEqual({ separacao: 3 });
    expect(save.coins).toBe(SAVE_NOVO.coins);
    expect(save.energy).toBe(SAVE_NOVO.energy);
    await expect(cartaoDoPainel(page, 'separacao')).toHaveAttribute('data-situacao', 'concluido');
    await expect(cartaoDoPainel(page, 'separacao').locator('.ecolab-estrelas')).toHaveAttribute('aria-label', '3 de 3 estrelas');
    await expect(cartaoDoPainel(page, 'reciclagem')).toHaveAttribute('data-situacao', 'aberto');
    await expect(cartaoDoPainel(page, 'reutilizacao')).toHaveAttribute('data-situacao', 'bloqueado');
    await expect(page.locator('.ecolab-resumo')).toContainText('3 de 27 estrelas');
  });

  test('errar mostra o destino certo com o porquê e deixa tentar de novo o mesmo item', async ({ page }) => {
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'separacao');
    await expect(raiz(page)).toHaveAttribute('data-item', 'jornal');

    await page.locator('.eco-alvo[data-alvo="plastico"]').click();
    const retorno = page.locator('.eco-retorno');
    await expect(retorno).toHaveAttribute('data-tipo', 'errado');
    await expect(retorno).toContainText('Ainda não');
    await expect(retorno).toContainText('Jornal é papel: coletor azul.');
    await expect(page.locator('.mg-hud__aviso')).toContainText('Jornal é papel');
    await expect(page.locator('.mg-hud__item[data-hud="erros"] dd')).toHaveText('1');
    await expect(page.locator('.eco-alvo[data-alvo="plastico"]')).toHaveAttribute('data-errou', 'true');
    await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
    await expect(raiz(page)).toHaveAttribute('data-item', 'jornal');

    await page.locator('.eco-alvo[data-alvo="papel"]').click();
    await expect(retorno).toHaveAttribute('data-tipo', 'certo');
    await expect(page.locator('.mg-hud__trilho')).toHaveAttribute('aria-valuenow', '13');
    await page.locator('.eco-retorno__seguir').click();
    await expect(raiz(page)).toHaveAttribute('data-item', 'pet');
    await expect(page.locator('.eco-alvo[data-errou]')).toHaveCount(0);
  });

  test('classificar inteiro com erros dá menos estrelas e lembra o que errou', async ({ page }) => {
    await abrirSite(page, { save: comTudoAberto });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'descarte');
    expect(await jogarExperimento(page, 'descarte', { erros: 3 })).toBe(1);
    await expect(page.locator('.mg-resultado__numeros')).toContainText('★☆☆');
    await expect(page.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar: casca de banana vai no coletor marrom (Orgânico)');
    await voltarAoPainel(page);
    expect((await lerSave(page)).ecolab.descarte).toBe(1);
  });

  test('reutilização: cada uso recebe um objeto só e fica marcado', async ({ page }) => {
    await abrirSite(page, { save: comTudoAberto });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'reutilizacao');
    await page.locator('.eco-alvo[data-alvo="mantimentos"]').click();
    const usado = page.locator('.eco-alvo[data-alvo="mantimentos"]');
    await expect(usado).toHaveAttribute('data-usado', 'true');
    await expect(usado).toHaveAttribute('aria-disabled', 'true');
    await expect(usado).toContainText('Pote de vidro');
    await page.locator('.eco-retorno__seguir').click();
    // O Playwright não clica em botão com aria-disabled; a tecla 1 aciona o
    // mesmo caminho, e o toque é conferido com force.
    await page.keyboard.press('1');
    await expect(page.locator('.eco-retorno')).toContainText('já ficou com outro objeto');
    await usado.click({ force: true });
    await expect(page.locator('.eco-retorno')).toContainText('já ficou com outro objeto');
    await expect(page.locator('.mg-hud__item[data-hud="erros"] dd')).toHaveText('0');
    await expect(raiz(page)).toHaveAttribute('data-item', 'papelao');
  });

  test('ordenar inteiro: monta a trilha, erro explica e conta', async ({ page }) => {
    await abrirSite(page, { save: comTudoAberto });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'reciclagem');
    const ordemInicial = await page.locator('.eco-cartao').evaluateAll((els) => els.map((el) => el.dataset.passo));
    expect(ordemInicial).not.toEqual(experimentoPorId('reciclagem').passos.map((p) => p.id));

    await page.locator('.eco-cartao[data-passo="produto"]').click();
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'errado');
    await expect(page.locator('.eco-retorno')).toContainText('Antes dele acontece outra coisa');
    await expect(page.locator('.eco-trilha .eco-degrau[data-passo]')).toHaveCount(0);

    expect(await jogarExperimento(page, 'reciclagem', { erros: 1 })).toBe(2);
    await expect(page.locator('.mg-resultado__numeros')).toContainText('★★☆');
    await expect(page.locator('.mg-resultado__aprendizado')).toContainText('antes da hora');
    await voltarAoPainel(page);
    expect((await lerSave(page)).ecolab.reciclagem).toBe(2);
  });

  test('decidir inteiro: cada escolha soma no medidor e a explicação aparece', async ({ page }) => {
    await abrirSite(page, { save: comTudoAberto });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'consumo');
    await expect(page.locator('.eco-medidor')).toContainText('Resíduos do dia');
    await page.locator('.eco-opcao[data-opcao="1"]').click();
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'rastro');
    await expect(page.locator('.eco-retorno')).toContainText('Uma garrafa a mais para descartar');
    await expect(page.locator('.eco-medidor')).toHaveAttribute('aria-valuenow', '1');
    await expect(page.locator('.eco-opcao[data-opcao="0"]')).toBeDisabled();
    await page.locator('.eco-retorno__seguir').click();

    // O resto com a escolha de mais rastro: 7 no total, uma estrela.
    expect(await jogarExperimento(page, 'consumo', { escolha: maisRastro })).toBe(1);
    await expect(page.locator('.mg-resultado__numeros')).toContainText('7');
    await expect(page.locator('.mg-resultado__aprendizado')).toContainText('chegou a 7');
    await voltarAoPainel(page);
    expect((await lerSave(page)).ecolab.consumo).toBe(1);
  });

  test('os nove experimentos carregam e chegam ao resultado', async ({ page }) => {
    test.setTimeout(420_000);
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    for (const e of EXPERIMENTOS) {
      await abrirExperimento(page, e.id);
      expect(await jogarExperimento(page, e.id)).toBe(3);
      await voltarAoPainel(page);
    }
    const save = await lerSave(page);
    expect(save.ecolab).toEqual(Object.fromEntries(EXPERIMENTOS.map((e) => [e.id, 3])));
    expect(save.coins).toBe(SAVE_NOVO.coins);
    expect(save.energy).toBe(SAVE_NOVO.energy);
    await expect(page.locator('.ecolab-resumo')).toContainText('27 de 27 estrelas');
  });

  for (const id of ['separacao', 'circular', 'biodiversidade']) {
    test(`pelo teclado: ${experimentoPorId(id).mecanica} (${id})`, async ({ page }) => {
      test.setTimeout(180_000);
      await abrirSite(page, { save: comTudoAberto });
      await abrirEcoLab(page);
      await abrirExperimento(page, id);
      expect(await jogarExperimento(page, id, { teclado: true, erros: 1 })).toBeGreaterThanOrEqual(2);
      await voltarAoPainel(page);
      expect((await lerSave(page)).ecolab[id]).toBeGreaterThanOrEqual(2);
    });
  }

  test('pausa bloqueia as escolhas, e sair no meio não grava nada', async ({ page }) => {
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'separacao');
    await page.locator('.eco-alvo[data-alvo="papel"]').click();
    await page.locator('.eco-retorno__seguir').click();
    await expect(raiz(page)).toHaveAttribute('data-vez', '2');

    await page.keyboard.press('Escape');
    await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
    await page.keyboard.press('2');
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'dica');
    await page.locator('#mg-continuar').click();
    await expect(page.locator('#mg-cena')).not.toHaveAttribute('data-cena', 'pausa');
    await page.keyboard.press('2');
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'certo');

    await sairDoJogo(page);
    await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
    const save = await lerSave(page);
    expect(save?.ecolab ?? {}).toEqual({});
    await expect(cartaoDoPainel(page, 'reciclagem')).toHaveAttribute('data-situacao', 'bloqueado');
  });

  test('"Jogar de novo" recomeça zerado e a melhor partida é a que fica', async ({ page }) => {
    test.setTimeout(180_000);
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'separacao');
    expect(await jogarExperimento(page, 'separacao', { erros: 1 })).toBe(2);
    await page.locator('#mg-resultado-repetir').click();
    await expect(raiz(page)).toHaveAttribute('data-estado', 'escolhendo');
    await expect(raiz(page)).toHaveAttribute('data-vez', '1');
    await expect(page.locator('.mg-hud__item[data-hud="erros"] dd')).toHaveText('0');
    await expect(page.locator('.mg-hud__trilho')).toHaveAttribute('aria-valuenow', '0');
    expect(await jogarExperimento(page, 'separacao')).toBe(3);
    await page.locator('#mg-resultado-repetir').click();
    expect(await jogarExperimento(page, 'separacao', { erros: 3 })).toBe(1);
    await voltarAoPainel(page);
    expect((await lerSave(page)).ecolab.separacao).toBe(3);
  });

  test('experimento bloqueado não abre e diz qual falta', async ({ page }) => {
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    // O cartão fechado leva aria-disabled, e o Playwright não clica nisso sem
    // force. Pelo teclado e pelo mouse a resposta tem de ser a mesma.
    await cartaoDoPainel(page, 'reciclagem').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.ecolab-aviso')).toContainText('Faça antes o experimento 1, “Cada um no seu coletor”');
    await cartaoDoPainel(page, 'reutilizacao').click({ force: true });
    await expect(page.locator('.ecolab-aviso')).toContainText('Faça antes o experimento 2, “O caminho da garrafa”');
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
  });

  test('com movimento reduzido o experimento roda igual', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirSite(page, { save: SAVE_NOVO });
    await abrirEcoLab(page);
    await abrirExperimento(page, 'separacao');
    await expect(raiz(page)).toHaveAttribute('data-movimento', 'reduzido');
    await page.locator('.eco-alvo[data-alvo="papel"]').click();
    await expect(page.locator('.eco-retorno')).toHaveAttribute('data-tipo', 'certo');
  });

  test('sem violação de WCAG 2.2 AA no painel e durante um experimento de cada mecânica', async ({ page }) => {
    test.setTimeout(180_000);
    await abrirSite(page, { save: { ...SAVE_NOVO, ecolab: { separacao: 2, reciclagem: 3, reutilizacao: 1, eletronicos: 1, oceanos: 1 } } });
    await abrirEcoLab(page);
    await page.waitForTimeout(500);
    expect(await violacoes(page, '#modal-ecolab')).toEqual([]);

    // Depois de uma resposta a caixa de retorno muda de cor: confere as duas.
    const responder = {
      separacao: (p) => p.locator('.eco-alvo[data-alvo="plastico"]').click(),
      reciclagem: (p) => p.locator('.eco-cartao[data-passo="produto"]').click(),
      consumo: (p) => p.locator('.eco-opcao[data-opcao="1"]').click()
    };
    for (const [id, resposta] of Object.entries(responder)) {
      await abrirExperimento(page, id);
      await page.waitForTimeout(400);
      expect(await violacoes(page, '#minigame-container'), id).toEqual([]);
      await resposta(page);
      await page.waitForTimeout(400);
      expect(await violacoes(page, '#minigame-container'), `${id} depois de responder`).toEqual([]);
      await sairDoJogo(page);
      await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
    }
  });

  test.describe('encaixe na tela', () => {
    const TELAS = [
      [375, 667], [667, 375], [393, 852], [412, 915], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]
    ];
    // O pior caso de cada arranjo: sete coletores, cinco usos de texto longo,
    // os passos de texto mais longo e as situações.
    const CASOS = [
      { id: 'descarte', alvos: '.eco-alvo', responder: (p) => p.locator('.eco-alvo[data-alvo="papel"]').click() },
      { id: 'reutilizacao', alvos: '.eco-alvo', responder: (p) => p.locator('.eco-alvo[data-alvo="lapis"]').click() },
      { id: 'oceanos', alvos: '.eco-cartao', responder: (p) => p.locator('.eco-cartao[data-passo="rua"]').click() },
      { id: 'consumo', alvos: '.eco-opcao', responder: (p) => p.locator('.eco-opcao[data-opcao="1"]').click() }
    ];

    async function conferir(page, seletor, [largura, altura]) {
      const caixas = await page.locator(`${seletor}, .eco-retorno__seguir:visible`).evaluateAll((els) =>
        els.filter((el) => el.offsetParent !== null).map((el) => el.getBoundingClientRect().toJSON()));
      expect(caixas.length).toBeGreaterThan(1);
      for (const c of caixas) {
        // A medida vem em ponto flutuante: 44 px pode chegar como 43,99997.
        expect(Math.min(c.width, c.height), JSON.stringify(c)).toBeGreaterThanOrEqual(43.99);
        expect(c.left).toBeGreaterThanOrEqual(-0.5);
        expect(c.top).toBeGreaterThanOrEqual(-0.5);
        expect(c.right).toBeLessThanOrEqual(largura + 0.5);
        expect(c.bottom).toBeLessThanOrEqual(altura + 0.5);
      }
      for (let a = 0; a < caixas.length; a++) {
        for (let b = a + 1; b < caixas.length; b++) {
          const sobrepoe = caixas[a].left < caixas[b].right - 1 && caixas[b].left < caixas[a].right - 1
            && caixas[a].top < caixas[b].bottom - 1 && caixas[b].top < caixas[a].bottom - 1;
          expect(sobrepoe, `alvos ${a} e ${b}`).toBe(false);
        }
      }
      const rolagem = await page.evaluate(() => {
        const palco = document.querySelector('.mg-palco');
        const area = document.querySelector('.eco-area');
        return {
          pagina: document.documentElement.scrollWidth - window.innerWidth,
          palcoAlto: palco.scrollHeight - palco.clientHeight,
          palcoLargo: palco.scrollWidth - palco.clientWidth,
          area: area.scrollHeight - area.clientHeight
        };
      });
      expect(rolagem).toEqual({ pagina: 0, palcoAlto: 0, palcoLargo: 0, area: 0 });
      // O texto da retorno pode rolar por dentro, mas a caixa inteira cabe.
      const retorno = await page.locator('.eco-retorno').boundingBox();
      expect(retorno.y + retorno.height).toBeLessThanOrEqual(altura + 0.5);
    }

    for (const [largura, altura] of TELAS) {
      test(`${largura}×${altura}: painel e as três mecânicas cabem, com alvos de 44 px`, async ({ page }) => {
        test.setTimeout(180_000);
        await page.setViewportSize({ width: largura, height: altura });
        await abrirSite(page, { save: comTudoAberto });
        await abrirEcoLab(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        for (const c of await page.locator('.ecolab-cartao').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
          expect(c.left).toBeGreaterThanOrEqual(0);
          expect(c.right).toBeLessThanOrEqual(largura);
          expect(c.height).toBeGreaterThanOrEqual(44);
        }
        for (const caso of CASOS) {
          await abrirExperimento(page, caso.id);
          await conferir(page, caso.alvos, [largura, altura]);
          await caso.responder(page);
          await expect(raiz(page)).toHaveAttribute('data-estado', /escolhendo|explicando/);
          await conferir(page, caso.alvos, [largura, altura]);
          await sairDoJogo(page);
          await expect(page.locator('#modal-ecolab')).toHaveClass(/active/);
        }
      });
    }
  });
});
