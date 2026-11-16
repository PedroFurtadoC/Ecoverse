import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarAndes, esperarResiduos, COLETOR_NOS_ANDES, ORDEM_NOS_ANDES, coletorErrado } from './apoio/partida-8.js';

const raiz = (page) => page.locator('.m8-jogo');
const pontos = (page) => page.locator('.mg-hud__item[data-hud="pontos"] dd');
const tempo = (page) => page.locator('.mg-hud__item[data-hud="tempo"] dd');
const montanha = (page) => page.locator('.mg-hud__item[data-hud="montanha"] dd');
const objetivo = (page) => page.locator('.mg-hud__objetivo-texto');
const saude = async (page) => Number(await raiz(page).getAttribute('data-saude'));
const noChao = (page) => page.locator('.m8-residuo[data-estado="chao"]');

// Quem já fez as missões 1 a 7 e tem as 5 de energia que a missão 8 custa.
const SAVE_ATE_A_7 = { energy: 6, coins: 50, completed: [1, 2, 3, 4, 5, 6, 7], achievements: ['first_mission'] };

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev } : { save: SAVE_ATE_A_7 });
  await abrirCardDaMissao(page, 8);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

const numero = (cena, rotulo) => cena.locator('.mg-resultado__numero', { hasText: rotulo }).locator('dd');

test.describe('missão 8, Cordilheira dos Andes', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install();
    });

    test('separar tudo certo até o fim dos 60 s vence, é partida perfeita e conclui a missão', async ({ page }) => {
      test.setTimeout(300_000);
      await abrirPartida(page);
      await expect(objetivo(page)).toHaveText('Mantenha a montanha limpa até o tempo acabar');
      await expect(tempo(page)).toHaveText('60 s');
      await expect(montanha(page)).toHaveText('100%');
      await jogarAndes(page, 'acertar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Trilha impecável!');
      await expect(numero(cena, 'Tempo')).toHaveText('60 de 60 s');
      const [acertos, tentativas] = (await numero(cena, 'Acertos').textContent()).split(' de ').map(Number);
      expect(acertos).toBeGreaterThanOrEqual(15);
      expect(tentativas).toBe(acertos);
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('foram para o coletor certo');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('plástico no vermelho, metal no amarelo e orgânico no marrom');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 15 · Vida Terrestre', 'ODS 12 · Consumo Responsável']);
      const total = Number(await numero(cena, 'Pontos').textContent());
      expect(total).toBeGreaterThanOrEqual(acertos * 50);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(save.perfectMinigames).toBe(1);
    });

    test('vencer com um coletor errado no caminho não é partida perfeita, e o resumo lembra onde o resíduo ia', async ({ page }) => {
      test.setTimeout(300_000);
      await abrirPartida(page, { dev: true });
      await jogarAndes(page, 'um-erro');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Missão cumprida');
      await expect(cena.getByRole('status')).toHaveText('Montanha limpa!');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar:');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('vai no coletor de');
    });

    test('pelo teclado, só com as teclas 1, 2 e 3, também vence', async ({ page }) => {
      test.setTimeout(300_000);
      await abrirPartida(page, { dev: true });
      await jogarAndes(page, 'acertar', { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('errar sempre zera a montanha antes do tempo, e a derrota devolve a energia', async ({ page }) => {
      test.setTimeout(180_000);
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarAndes(page, 'errar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('A neve ficou suja demais.');
      await expect(numero(cena, 'Montanha')).toHaveText('0%');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar:');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('6');
      expect((await lerSave(page)).completed).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    test('quem não faz nada perde antes dos 60 s: resíduo parado suja a montanha', async ({ page }) => {
      test.setTimeout(180_000);
      await abrirPartida(page, { dev: true });
      await esperarResiduos(page, 1);
      const antes = await saude(page);
      await page.clock.runFor(3000);
      expect(await saude(page)).toBeLessThan(antes);

      await jogarAndes(page, 'esperar', { passoMs: 1000 });
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      const segundos = Number((await numero(cena, 'Tempo').textContent()).split(' ')[0]);
      expect(segundos).toBeLessThan(60);
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('ficaram na neve');
    });

    test('coletor errado tira saúde, zera o combo e devolve o resíduo ao chão, com o aviso de onde ele vai', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await esperarResiduos(page, 1);
      const item = noChao(page).first();
      const id = await item.getAttribute('data-id');
      const tipo = await item.getAttribute('data-residuo');
      const certo = COLETOR_NOS_ANDES[tipo];

      await item.click({ force: true });
      await expect(raiz(page)).toHaveAttribute('data-escolhido', id);
      const antes = await saude(page);
      await clicar(page, `.m8-coletor[data-coletor="${coletorErrado(certo)}"]`);
      expect(await saude(page)).toBeLessThanOrEqual(antes - 10);
      await expect(page.locator(`.m8-residuo[data-id="${id}"]`)).toHaveAttribute('data-estado', 'chao');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', id);
      await expect(pontos(page)).toHaveText('0');
      const nome = { plastic: 'plástico', metal: 'metal', organic: 'orgânico' }[certo];
      await expect(page.locator('.m8-aviso')).toContainText(`vai no coletor de ${nome}`);
      await expect(page.locator('.m8-aviso')).toContainText('✗');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Errado.');

      // Corrigido, ele sai da trilha e conta como acerto.
      await clicar(page, `.m8-coletor[data-coletor="${certo}"]`);
      await expect(pontos(page)).toHaveText('50');
      await expect(page.locator('.m8-aviso')).toContainText('✓ Certo!');
      await page.clock.runFor(400);
      await expect(page.locator(`.m8-residuo[data-id="${id}"]`)).toHaveCount(0);
    });

    test('as setas e A e D escolhem o resíduo a partir do mais antigo, e as teclas mandam o escolhido', async ({ page }) => {
      test.setTimeout(120_000);
      await abrirPartida(page, { dev: true });
      await esperarResiduos(page, 2);
      const ids = await noChao(page).evaluateAll((els) => els.map((el) => el.dataset.id));
      await expect(raiz(page)).toHaveAttribute('data-escolhido', '');

      await page.keyboard.press('ArrowRight');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', ids[0]);
      await expect(page.locator(`.m8-residuo[data-id="${ids[0]}"]`)).toHaveClass(/m8-residuo--escolhido/);
      await page.keyboard.press('d');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', ids[1]);
      await page.keyboard.press('a');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', ids[0]);
      await page.keyboard.press('ArrowLeft');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', ids.at(-1));

      // A tecla manda o escolhido, não o mais antigo.
      const escolhido = ids.at(-1);
      const tipo = await page.locator(`.m8-residuo[data-id="${escolhido}"]`).getAttribute('data-residuo');
      await page.keyboard.press(String(ORDEM_NOS_ANDES.indexOf(COLETOR_NOS_ANDES[tipo]) + 1));
      await expect(page.locator(`.m8-residuo[data-id="${escolhido}"]`)).toHaveAttribute('data-estado', 'saindo');
      await expect(page.locator(`.m8-residuo[data-id="${ids[0]}"]`)).toHaveAttribute('data-estado', 'chao');
      await expect(raiz(page)).toHaveAttribute('data-escolhido', '');

      // Sem escolha, a tecla age sobre o mais antigo.
      await expect(raiz(page)).toHaveAttribute('data-alvo', await page.locator(`.m8-residuo[data-id="${ids[0]}"]`).getAttribute('data-residuo'));
      const tipo0 = await page.locator(`.m8-residuo[data-id="${ids[0]}"]`).getAttribute('data-residuo');
      await page.keyboard.press(String(ORDEM_NOS_ANDES.indexOf(COLETOR_NOS_ANDES[tipo0]) + 1));
      await expect(page.locator(`.m8-residuo[data-id="${ids[0]}"]`)).toHaveAttribute('data-estado', 'saindo');
      await expect(pontos(page)).toHaveText('100');
    });

    test('arrastar com o mouse até o coletor separa; soltar longe devolve o resíduo ao lugar', async ({ page }) => {
      test.setTimeout(120_000);
      await abrirPartida(page, { dev: true });
      await esperarResiduos(page, 1);
      await page.waitForTimeout(500);
      const item = noChao(page).first();
      const id = await item.getAttribute('data-id');
      const certo = COLETOR_NOS_ANDES[await item.getAttribute('data-residuo')];
      const lugar = await item.boundingBox();
      const centro = { x: lugar.x + lugar.width / 2, y: lugar.y + lugar.height / 2 };

      // Solta fora de qualquer coletor, até fora da área do jogo.
      await page.mouse.move(centro.x, centro.y);
      await page.mouse.down();
      await page.mouse.move(centro.x + 30, centro.y + 10, { steps: 3 });
      await expect(page.locator(`.m8-residuo[data-id="${id}"]`)).toHaveAttribute('data-estado', 'arrastando');
      await page.mouse.move(5, 5, { steps: 3 });
      await page.mouse.up();
      const item1 = page.locator(`.m8-residuo[data-id="${id}"]`);
      await expect(item1).toHaveAttribute('data-estado', 'chao');
      const volta = await item1.boundingBox();
      expect(Math.abs(volta.x - lugar.x)).toBeLessThan(1);
      expect(Math.abs(volta.y - lugar.y)).toBeLessThan(1);
      await expect(pontos(page)).toHaveText('0');

      // Agora até o coletor certo.
      const alvo = await page.locator(`.m8-coletor[data-coletor="${certo}"]`).boundingBox();
      await page.mouse.move(centro.x, centro.y);
      await page.mouse.down();
      await page.mouse.move(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2, { steps: 6 });
      await expect(page.locator(`.m8-coletor[data-coletor="${certo}"]`)).toHaveClass(/m8-coletor--sobre/);
      await page.mouse.up();
      await expect(pontos(page)).toHaveText('50');
      await expect(item1).toHaveAttribute('data-estado', 'saindo');
    });

    test('a pausa congela turistas, tempo e saúde, e a retomada continua de onde parou', async ({ page }) => {
      test.setTimeout(120_000);
      await abrirPartida(page, { dev: true });
      await esperarResiduos(page, 1);
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const foto = () => page.evaluate(() => ({
        turistas: [...document.querySelectorAll('.m8-turista')].map((el) => `${el.style.left} ${el.style.top}`),
        saude: document.querySelector('.m8-jogo').dataset.saude,
        tempo: document.querySelector('.m8-jogo').dataset.tempo,
        residuos: document.querySelectorAll('.m8-residuo').length
      }));
      const parada = await foto();
      expect(parada.turistas.length).toBeGreaterThan(0);

      await page.clock.runFor(20_000);
      expect(await foto()).toEqual(parada);
      // Na pausa os coletores e as teclas não fazem nada.
      await page.keyboard.press('1');
      expect(await foto()).toEqual(parada);

      await clicar(page, '#mg-continuar');
      await expect(page.locator('#mg-cena')).toBeHidden();
      await page.clock.runFor(2500);
      const depois = await foto();
      expect(Number(depois.tempo)).toBeLessThan(Number(parada.tempo));
      expect(Number(depois.tempo)).toBeGreaterThanOrEqual(Number(parada.tempo) - 3);
      expect(Number(depois.saude)).toBeLessThan(Number(parada.saude));
    });

    test('aba escondida pausa: o tempo não corre e não dá vitória', async ({ page }) => {
      test.setTimeout(120_000);
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(1200);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const relogio = await tempo(page).textContent();
      await page.clock.runFor(70_000);
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      await expect(tempo(page)).toHaveText(relogio);
      await expect(cenaDoResultado(page)).toHaveCount(0);
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, sem nada da partida anterior', async ({ page }) => {
      test.setTimeout(180_000);
      await abrirPartida(page, { dev: true });
      await jogarAndes(page, 'errar');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveCount(1);
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(page.locator('.m8-residuo')).toHaveCount(0);
      expect(await page.locator('.m8-turista').count()).toBeLessThanOrEqual(1);
      await expect(pontos(page)).toHaveText('0');
      await expect(montanha(page)).toHaveText('100%');
      await expect(tempo(page)).toHaveText('60 s');
      await expect(page.locator('.mg-hud [role="progressbar"]')).toHaveAttribute('aria-valuenow', '100');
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

    async function abrirComToque(browser, viewport) {
      const contexto = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      return { contexto, page };
    }

    const sobrepoe = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e coletores e resíduos têm tamanho de dedo`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize(tela.viewport);
        await page.clock.install();
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 8);
        await iniciarMissao(page);
        await congelarRelogio(page);
        const { width: vw, height: vh } = tela.viewport;

        const cena = await page.locator('.m8-cena').boundingBox();
        expect(cena.x).toBeGreaterThanOrEqual(0);
        expect(cena.y).toBeGreaterThanOrEqual(0);
        expect(cena.x + cena.width).toBeLessThanOrEqual(vw + 0.5);
        expect(cena.height).toBeGreaterThan(vh * 0.3);

        const coletores = await page.locator('.m8-coletor').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        expect(coletores).toHaveLength(3);
        for (const c of coletores) {
          expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(44);
          expect(c.left).toBeGreaterThanOrEqual(0);
          expect(c.top).toBeGreaterThanOrEqual(cena.y + cena.height - 0.5);
          expect(c.bottom).toBeLessThanOrEqual(vh + 0.5);
          expect(c.right).toBeLessThanOrEqual(vw + 0.5);
        }
        for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) expect(sobrepoe(coletores[a], coletores[b]), `coletores ${a} e ${b}`).toBe(false);
        for (const nome of ['Coletor de plástico, vermelho', 'Coletor de metal, amarelo', 'Coletor de orgânico, marrom']) {
          await expect(page.getByRole('button', { name: nome })).toHaveAttribute('type', 'button');
        }
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);

        // Com vários resíduos no chão, cada um cabe na cena e não encosta no outro.
        await esperarResiduos(page, 4);
        await page.waitForTimeout(500);
        const residuos = await noChao(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        for (const r of residuos) {
          expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
          expect(r.left).toBeGreaterThanOrEqual(cena.x - 0.5);
          expect(r.right).toBeLessThanOrEqual(cena.x + cena.width + 0.5);
          expect(r.top).toBeGreaterThanOrEqual(cena.y - 0.5);
          expect(r.bottom).toBeLessThanOrEqual(cena.y + cena.height + 0.5);
        }
        for (let a = 0; a < residuos.length; a++) {
          for (let b = a + 1; b < residuos.length; b++) expect(sobrepoe(residuos[a], residuos[b]), `resíduos ${a} e ${b}`).toBe(false);
        }
      });
    }

    test('um toque simples no resíduo escolhe, e um toque no coletor separa', async ({ browser }) => {
      test.setTimeout(180_000);
      const { contexto, page } = await abrirComToque(browser, { width: 667, height: 375 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 8);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await congelarRelogio(page);
      await esperarResiduos(page, 1);
      await page.waitForTimeout(500);

      const item = noChao(page).first();
      const id = await item.getAttribute('data-id');
      const certo = COLETOR_NOS_ANDES[await item.getAttribute('data-residuo')];
      await item.tap();
      await expect(raiz(page)).toHaveAttribute('data-escolhido', id);
      await expect(item).toHaveAttribute('aria-pressed', 'true');
      await page.locator(`.m8-coletor[data-coletor="${certo}"]`).tap();
      await expect(pontos(page)).toHaveText('50');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Certo:');
      await contexto.close();
    });

    test('arrasto com o dedo cancelado pelo sistema devolve o resíduo, sem contar acerto nem erro', async ({ browser }) => {
      test.setTimeout(180_000);
      const { contexto, page } = await abrirComToque(browser, { width: 667, height: 375 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 8);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await congelarRelogio(page);
      await esperarResiduos(page, 1);
      await page.waitForTimeout(500);

      const item = noChao(page).first();
      const id = await item.getAttribute('data-id');
      const certo = COLETOR_NOS_ANDES[await item.getAttribute('data-residuo')];
      const caixa = await item.boundingBox();
      const alvo = await page.locator(`.m8-coletor[data-coletor="${certo}"]`).boundingBox();
      const de = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
      const para = { x: alvo.x + alvo.width / 2, y: alvo.y + alvo.height / 2 };
      const saudeAntes = await saude(page);

      const cdp = await contexto.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de.x, y: de.y, id: 1 }] });
      for (let i = 1; i <= 5; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de.x + (para.x - de.x) * i / 5, y: de.y + (para.y - de.y) * i / 5, id: 1 }] });
      }
      await expect(page.locator(`.m8-residuo[data-id="${id}"]`)).toHaveAttribute('data-estado', 'arrastando');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });

      const depois = page.locator(`.m8-residuo[data-id="${id}"]`);
      await expect(depois).toHaveAttribute('data-estado', 'chao');
      await expect(pontos(page)).toHaveText('0');
      expect(await saude(page)).toBeGreaterThan(saudeAntes - 10);
      const volta = await depois.boundingBox();
      expect(Math.abs(volta.x - caixa.x)).toBeLessThan(1);

      // E um arrasto com o dedo até o coletor, até o fim, separa.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de.x, y: de.y, id: 2 }] });
      for (let i = 1; i <= 5; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de.x + (para.x - de.x) * i / 5, y: de.y + (para.y - de.y) * i / 5, id: 2 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(pontos(page)).toHaveText('50');
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ browser }) => {
      test.setTimeout(180_000);
      const { contexto, page } = await abrirComToque(browser, { width: 393, height: 852 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 8);
      await page.locator('#btn-start-mission').click();
      await page.locator('#mg-jogar').click();
      await congelarRelogio(page);
      await esperarResiduos(page, 2);
      const residuos = await noChao(page).count();
      const relogio = await tempo(page).textContent();
      const dePe = await page.locator('.m8-cena').boundingBox();

      await page.setViewportSize({ width: 852, height: 393 });
      await expect.poll(async () => (await page.locator('.m8-cena').boundingBox()).width).toBeGreaterThan(800);
      expect((await page.locator('.m8-cena').boundingBox()).height).toBeLessThan(dePe.height);
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      expect(await noChao(page).count()).toBe(residuos);
      await expect(tempo(page)).toHaveText(relogio);
      for (const c of await page.locator('.m8-coletor').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
        expect(c.bottom).toBeLessThanOrEqual(393.5);
        expect(c.height).toBeGreaterThanOrEqual(44);
      }
      const cena = await page.locator('.m8-cena').boundingBox();
      for (const r of await noChao(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
        expect(r.bottom).toBeLessThanOrEqual(cena.y + cena.height + 0.5);
        expect(r.top).toBeGreaterThanOrEqual(cena.y - 0.5);
      }
      await contexto.close();
    });

    test('com movimento reduzido o turista aparece parado onde deixa o resíduo, e o jogo roda igual', async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 8);
      await iniciarMissao(page);
      await congelarRelogio(page);
      await page.clock.runFor(400);
      const turista = page.locator('.m8-turista').first();
      await expect(turista).toHaveCount(1);
      const parado = await turista.evaluate((el) => `${el.style.left} ${el.style.top}`);
      await page.clock.runFor(700);
      expect(await turista.evaluate((el) => `${el.style.left} ${el.style.top}`)).toBe(parado);
      await expect(page.locator('.m8-floco').first()).toBeHidden();

      await esperarResiduos(page, 1);
      const cena = await page.locator('.m8-cena').boundingBox();
      const caixa = await noChao(page).first().boundingBox();
      expect(caixa.x).toBeGreaterThanOrEqual(cena.x - 0.5);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(cena.x + cena.width + 0.5);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(cena.y + cena.height + 0.5);

      const primeiro = await noChao(page).first().getAttribute('data-id');
      const tipo = await raiz(page).getAttribute('data-alvo');
      await page.keyboard.press(String(ORDEM_NOS_ANDES.indexOf(COLETOR_NOS_ANDES[tipo]) + 1));
      await expect(pontos(page)).toHaveText('50');
      // Sem animação, o resíduo sai da trilha na hora.
      await expect(page.locator(`.m8-residuo[data-id="${primeiro}"]`)).toHaveCount(0);
    });
  });
});
