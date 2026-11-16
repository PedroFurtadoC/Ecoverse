import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarRecife, itensNoRecife, raizDoRecife as raiz } from './apoio/partida-7.js';

const hud = (page, id) => page.locator(`.mg-hud__item[data-hud="${id}"] dd`);
const numero = (cena, rotulo) => cena.locator('.mg-resultado__numero', { hasText: rotulo }).locator('dd');

// Quem já fez as seis primeiras missões: a 7 fica liberada fora do modo de
// teste. Ela custa 5 de energia.
const SAVE_ATE_A_6 = { energy: 6, coins: 0, completed: [1, 2, 3, 4, 5, 6], achievements: ['first_mission'] };

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev } : { save: SAVE_ATE_A_6 });
  await abrirCardDaMissao(page, 7);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

// Avança o tempo recolhendo o plástico até aparecer um item do tipo pedido.
async function esperarItem(page, tipo, { recolher = true, limite = 40 } = {}) {
  for (let i = 0; i < limite; i++) {
    const vivos = await itensNoRecife(page);
    const achado = vivos.find((it) => it.tipo === tipo);
    if (achado) return achado;
    if (recolher) {
      for (const it of vivos.filter((v) => v.tipo === 'plastico')) await clicar(page, `.m7-item[data-id="${it.id}"]`);
    }
    await page.clock.runFor(300);
  }
  throw new Error(`nenhum item do tipo ${tipo} apareceu`);
}

test.describe('missão 7, Grande Barreira de Coral', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      // Uma partida inteira são 60 s de jogo lidos e jogados item por item:
      // passa com folga do limite padrão de um teste.
      test.setTimeout(300_000);
      await page.clock.install();
    });

    test('recolher todo o plástico sem tocar em peixe chega ao fim do tempo, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarRecife(page, 'recolher');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Recife intacto!');
      // Muitos peixes atravessaram o recife, e nenhum custou saúde.
      await expect(numero(cena, 'Saúde dos corais')).toHaveText('100%');
      await expect(numero(cena, 'Plástico recolhido')).toHaveText(/^(\d+) de \1$/);
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('microplásticos');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('nenhuma passou');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Os peixes passaram em paz.');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 14 · Vida na Água', 'ODS 12 · Consumo Responsável']);

      const pontos = Number(await numero(cena, 'Pontos').textContent());
      expect(pontos).toBeGreaterThanOrEqual(300);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('7/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(save.perfectMinigames).toBe(1);
    });

    test('deixar duas peças passarem ainda vence, mas não é partida perfeita', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarRecife(page, 'recolher', { deixarPassar: 2 });

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Missão cumprida');
      await expect(cena.getByRole('status')).toHaveText('Recife protegido!');
      await expect(numero(cena, 'Saúde dos corais')).toHaveText('86%');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('e 2 passaram');
    });

    test('jogar pelo teclado, com as setas e o Enter, também chega ao fim com o recife vivo', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarRecife(page, 'recolher', { modo: 'teclado' });
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
    });

    test('quem não faz nada perde antes de o tempo acabar, e a energia volta', async ({ page }) => {
      await abrirPartida(page);
      await jogarRecife(page, 'esperar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('Os corais ficaram sem saúde.');
      await expect(numero(cena, 'Saúde dos corais')).toHaveText('0%');
      await expect(numero(cena, 'Plástico recolhido')).toHaveText(/^0 de \d+$/);
      const tempo = await numero(cena, 'Tempo').textContent();
      expect(Number(tempo.split(' ')[0])).toBeLessThan(60);
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Nenhum plástico foi recolhido');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('6');
      expect((await lerSave(page)).completed).toEqual([1, 2, 3, 4, 5, 6]);
    });

    test('tocar só nos peixes também acaba com a saúde dos corais', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarRecife(page, 'peixes', { passoMs: 400 });
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText(/Você tocou em \d+ peixes?/);
    });

    test('plástico que chega aos corais tira saúde, e a porcentagem aparece escrita nos corais e no placar', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const barra = page.locator('.mg-hud [role="progressbar"]');
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText('Proteja o recife até o tempo acabar');
      await expect(barra).toHaveAttribute('aria-valuenow', '100');
      await expect(hud(page, 'tempo')).toHaveText('60 s');
      await expect(page.locator('.m7-recife__rotulo')).toHaveText(/Corais\s*100%/);

      // Primeiro item leva 7 s para cruzar; com 10 s, algum plástico chegou.
      for (let i = 0; i < 80 && (await raiz(page).getAttribute('data-saude')) === '100'; i++) await page.clock.runFor(250);
      const saude = await raiz(page).getAttribute('data-saude');
      expect(Number(saude)).toBe(93);
      await expect(hud(page, 'recife')).toHaveText('93%');
      await expect(page.locator('.m7-recife__rotulo strong')).toHaveText('93%');
      await expect(barra).toHaveAttribute('aria-valuenow', '93');
      await expect(page.locator('.mg-hud__aviso')).toContainText('chegou aos corais');
      // Os corais ficam mais pálidos: a saturação acompanha a saúde.
      expect(await raiz(page).evaluate((el) => getComputedStyle(el).getPropertyValue('--saude').trim())).toBe('0.93');
    });

    test('tocar num peixe tira saúde e quebra o combo', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      // Cinco peças seguidas levam o combo a ×1,5.
      for (let i = 0; i < 60 && (await hud(page, 'combo').textContent()) === '×1'; i++) {
        const vivos = await itensNoRecife(page);
        for (const it of vivos.filter((v) => v.tipo === 'plastico')) await clicar(page, `.m7-item[data-id="${it.id}"]`);
        await page.clock.runFor(300);
      }
      await expect(hud(page, 'combo')).toHaveText('×1,5');
      const saudeAntes = Number(await raiz(page).getAttribute('data-saude'));

      const peixe = await esperarItem(page, 'peixe');
      await clicar(page, `.m7-item[data-id="${peixe.id}"]`);
      await expect(raiz(page)).toHaveAttribute('data-saude', String(saudeAntes - 10));
      await expect(hud(page, 'combo')).toHaveText('×1');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Era um peixe!');
      await expect(page.locator('.m7-aviso--ruim')).toContainText('Peixe!');
    });

    test('a pausa congela os itens e o relógio, e a retomada continua de onde parou', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(3000);
      const posicoes = () => page.locator('.m7-item').evaluateAll((els) => els.map((el) => `${el.dataset.id}:${el.style.transform}`));
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const antes = await posicoes();
      const tempo = await hud(page, 'tempo').textContent();
      expect(antes.length).toBeGreaterThan(0);

      await page.clock.runFor(20000);
      expect(await posicoes()).toEqual(antes);
      await expect(hud(page, 'tempo')).toHaveText(tempo);
      await expect(raiz(page)).toHaveAttribute('data-saude', '100');

      await clicar(page, '#mg-continuar');
      await expect(page.locator('#mg-cena')).toBeHidden();
      await page.clock.runFor(1500);
      expect(await posicoes()).not.toEqual(antes);
      await expect(hud(page, 'tempo')).not.toHaveText(tempo);
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarRecife(page, 'esperar');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(raiz(page)).toHaveAttribute('data-saude', '100');
      await expect(hud(page, 'tempo')).toHaveText('60 s');
      await expect(hud(page, 'recife')).toHaveText('100%');
      await expect(hud(page, 'pontos')).toHaveText('0');
      await expect(hud(page, 'combo')).toHaveText('×1');
      await expect(page.locator('#mg-grid .m7-jogo')).toHaveCount(1);
    });
  });

  test.describe('toque e encaixe na tela', () => {
    const TELAS = [
      { nome: 'celular de pé', viewport: { width: 375, height: 667 } },
      { nome: 'celular deitado', viewport: { width: 667, height: 375 } },
      { nome: 'celular grande de pé', viewport: { width: 393, height: 852 } },
      { nome: 'celular maior de pé', viewport: { width: 412, height: 915 } },
      { nome: 'tablet de pé', viewport: { width: 768, height: 1024 } },
      { nome: 'tablet deitado', viewport: { width: 1024, height: 768 } },
      { nome: 'notebook', viewport: { width: 1366, height: 768 } },
      { nome: 'monitor', viewport: { width: 1920, height: 1080 } }
    ];

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e cada item tem tamanho de dedo e fica à vista`, async ({ page }) => {
        const { width: W, height: H } = tela.viewport;
        await page.setViewportSize(tela.viewport);
        await page.clock.install();
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 7);
        await iniciarMissao(page);
        await congelarRelogio(page);
        await page.clock.runFor(4500);

        const dentro = (caixa, de) => {
          expect(caixa.left).toBeGreaterThanOrEqual(de.left - 0.5);
          expect(caixa.top).toBeGreaterThanOrEqual(de.top - 0.5);
          expect(caixa.right).toBeLessThanOrEqual(de.right + 0.5);
          expect(caixa.bottom).toBeLessThanOrEqual(de.bottom + 0.5);
        };
        const caixa = (seletor) => page.locator(seletor).first().evaluate((el) => el.getBoundingClientRect().toJSON());

        const tudo = { left: 0, top: 0, right: W, bottom: H };
        const area = await caixa('.m7-area');
        dentro(area, tudo);
        expect(area.height).toBeGreaterThan(H * 0.5);
        const campo = await caixa('.m7-campo');
        dentro(await caixa('.m7-recife'), tudo);
        dentro(await caixa('.m7-recife__rotulo'), tudo);
        dentro(await caixa('.mg-hud__objetivo-texto'), tudo);
        dentro(await caixa('.mg-hud__item[data-hud="combo"]'), tudo);

        // De pé o fluxo desce; deitado, corre para a direita.
        await expect(raiz(page)).toHaveAttribute('data-fluxo', area.height > area.width * 1.05 ? 'vertical' : 'horizontal');

        const itens = await page.locator('.m7-item[data-estado="nadando"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        expect(itens.length).toBeGreaterThan(1);
        for (const item of itens) {
          expect(Math.min(item.width, item.height)).toBeGreaterThanOrEqual(44);
          dentro(item, campo);
        }
        for (let a = 0; a < itens.length; a++) {
          for (let b = a + 1; b < itens.length; b++) {
            const sobrepoe = itens[a].left < itens[b].right - 1 && itens[b].left < itens[a].right - 1
              && itens[a].top < itens[b].bottom - 1 && itens[b].top < itens[a].bottom - 1;
            expect(sobrepoe, `itens ${a} e ${b}`).toBe(false);
          }
        }
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);
      });
    }

    test('um toque simples no plástico, sem arrastar, recolhe', async ({ browser }) => {
      const contexto = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 7);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');

      const plastico = page.locator('.m7-item[data-tipo="plastico"][data-estado="nadando"]').first();
      await expect(plastico).toBeAttached({ timeout: 8000 });
      const id = await plastico.getAttribute('data-id');
      await page.locator(`.m7-item[data-id="${id}"]`).tap({ force: true });
      await expect(hud(page, 'pontos')).not.toHaveText('0', { timeout: 5000 });
      await expect(page.locator('.mg-hud__aviso')).toContainText('Mais 10 pontos');
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 852 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 7);
      await iniciarMissao(page);
      await congelarRelogio(page);
      await page.clock.runFor(4000);
      await expect(raiz(page)).toHaveAttribute('data-fluxo', 'vertical');
      const tempo = await hud(page, 'tempo').textContent();
      const ids = (await itensNoRecife(page)).map((i) => i.id);
      expect(ids.length).toBeGreaterThan(0);

      await page.setViewportSize({ width: 852, height: 393 });
      await expect.poll(() => raiz(page).getAttribute('data-fluxo')).toBe('horizontal');
      await expect(hud(page, 'tempo')).toHaveText(tempo);
      expect((await itensNoRecife(page)).map((i) => i.id)).toEqual(ids);

      const campo = await page.locator('.m7-campo').evaluate((el) => el.getBoundingClientRect().toJSON());
      expect(campo.bottom).toBeLessThanOrEqual(393.5);
      const itens = await page.locator('.m7-item[data-estado="nadando"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      for (const item of itens) {
        expect(item.left).toBeGreaterThanOrEqual(campo.left - 0.5);
        expect(item.right).toBeLessThanOrEqual(campo.right + 0.5);
        expect(item.top).toBeGreaterThanOrEqual(campo.top - 0.5);
        expect(item.bottom).toBeLessThanOrEqual(campo.bottom + 0.5);
      }
      // E a partida segue.
      await page.clock.runFor(2000);
      await expect(hud(page, 'tempo')).not.toHaveText(tempo);
    });

    test('com movimento reduzido os itens andam igual, sem bolhas nem enfeites', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 7);
      await iniciarMissao(page);
      await congelarRelogio(page);

      const plastico = await (async () => {
        for (let i = 0; i < 30; i++) {
          const achado = (await itensNoRecife(page)).find((it) => it.tipo === 'plastico');
          if (achado) return achado;
          await page.clock.runFor(300);
        }
        throw new Error('nenhum plástico apareceu');
      })();
      const seletor = `.m7-item[data-id="${plastico.id}"]`;
      const antes = await page.locator(seletor).evaluate((el) => el.style.transform);
      await page.clock.runFor(500);
      expect(await page.locator(seletor).evaluate((el) => el.style.transform)).not.toBe(antes);
      // A arte não gira.
      expect(await page.locator(`${seletor} img`).evaluate((el) => el.style.transform)).toBe('');

      await clicar(page, seletor);
      await expect(hud(page, 'pontos')).toHaveText('10');
      // Sai na hora, sem animação.
      await expect(page.locator(seletor)).toHaveCount(0);
      await page.clock.runFor(3000);
      await expect(page.locator('.m7-bolha')).toHaveCount(0);
      await expect(page.locator('.m7-neve')).toHaveCount(0);
      await expect(page.locator('.m7-dano--ativo')).toHaveCount(0);
    });
  });
});
