import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarPantanal, chegarAPassagem } from './apoio/partida-6.js';

const raiz = (page) => page.locator('.m6-jogo');
const vidas = (page) => page.locator('.mg-hud__vidas');
const pontos = (page) => page.locator('.mg-hud__item[data-hud="pontos"] dd');
const tempo = (page) => page.locator('.mg-hud__item[data-hud="tempo"] dd');
const objetivo = (page) => page.locator('.mg-hud__objetivo-texto');

// Quem já fez as missões 1 a 5 e tem as 4 de energia que a missão 6 custa.
const SAVE_ATE_A_5 = { energy: 5, coins: 50, completed: [1, 2, 3, 4, 5], achievements: ['first_mission'] };

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev } : { save: SAVE_ATE_A_5 });
  await abrirCardDaMissao(page, 6);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

async function posicao(page) {
  const [x, y, , chao] = (await raiz(page).getAttribute('data-jogador')).split(' ').map(Number);
  return { x, y, chao: chao === 1 };
}

test.describe('missão 6, Pantanal', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    test.beforeEach(async ({ page }) => {
      // Uma partida inteira passa de um minuto de jogo no relógio simulado,
      // e o globo atrás continua desenhando a cada quadro.
      test.setTimeout(420_000);
      await page.clock.install();
    });

    test('limpar os cinco trechos sem encostar no fogo vence, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await expect(objetivo(page)).toHaveText('Trecho 1 de 5: faltam 3 resíduos');
      const mapas = await jogarPantanal(page);

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Pantanal mais limpo!');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Resíduos' }).locator('dd')).toHaveText('26 de 26');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Trecho' }).locator('dd')).toHaveText('5 de 5');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'agrotóxico' }).locator('dd')).toHaveText('9 de 9');
      await expect(cena.locator('.mg-resultado__numero dd').first()).toHaveText('1800');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('logística reversa');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('sem encostar no fogo');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 15 · Vida Terrestre', 'ODS 12 · Consumo Responsável']);

      // Nenhum resíduo fica colado num foco: na mesma superfície, sempre 22 de folga.
      expect(Object.keys(mapas)).toEqual(['1', '2', '3', '4', '5']);
      for (const { mapa, fogos } of Object.values(mapas)) {
        for (const [rx, rsup] of mapa.residuos) {
          for (const [fx, fsup] of fogos) {
            if (rsup === fsup) expect(Math.abs(rx - fx)).toBeGreaterThanOrEqual(22);
          }
        }
      }

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3, 4, 5, 6]);
      expect(save.perfectMinigames).toBe(1);
      expect(Number(await page.evaluate(() => localStorage.getItem('m6v2_best')))).toBe(1800);
      expect(await page.evaluate(() => localStorage.getItem('m6v2_completed'))).toBe('true');
    });

    test('pelo teclado, com as setas, o Espaço e o Enter nas passagens, também vence', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarPantanal(page, { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('as teclas de verdade movem e fazem pular: setas, A e D, Espaço, W e seta para cima', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const inicio = await posicao(page);
      await page.keyboard.down('ArrowRight');
      await page.clock.runFor(500);
      await page.keyboard.up('ArrowRight');
      const direita = await posicao(page);
      expect(direita.x).toBeGreaterThan(inicio.x + 10);

      await page.keyboard.down('a');
      await page.clock.runFor(300);
      await page.keyboard.up('a');
      expect((await posicao(page)).x).toBeLessThan(direita.x);
      await page.keyboard.down('d');
      await page.clock.runFor(300);
      await page.keyboard.up('d');

      for (const tecla of ['Space', 'w', 'ArrowUp']) {
        await page.clock.runFor(1500);
        const antes = await posicao(page);
        expect(antes.chao).toBe(true);
        await page.keyboard.press(tecla);
        await page.clock.runFor(250);
        expect((await posicao(page)).y, `pulo com ${tecla}`).toBeLessThan(antes.y - 8);
      }
    });

    test('pulo apertado um instante antes de pousar ainda vale', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.keyboard.press('Space');
      // O pulo leva uns 45 quadros; a 100 ms do pouso, o comando fica guardado.
      await page.clock.runFor(650);
      expect((await posicao(page)).chao).toBe(false);
      await page.keyboard.press('Space');
      await page.clock.runFor(300);
      expect((await posicao(page)).chao).toBe(false);
      expect((await posicao(page)).y).toBeLessThan(70);
    });

    test('encostar no fogo custa vida, e sem vidas a derrota devolve a energia', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarPantanal(page, { estrategia: 'fogo' });

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('As vidas acabaram.');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Trecho' }).locator('dd')).toHaveText('2 de 5');
      await expect(cena.locator('.mg-resultado__numero', { hasText: 'Resíduos' }).locator('dd')).toHaveText('3 de 26');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('3 vidas no fogo');
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('5');
      expect((await lerSave(page)).completed).toEqual([1, 2, 3, 4, 5]);
    });

    test('o tempo acabar custa uma vida e recomeça o trecho, sem encerrar a partida', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await expect(tempo(page)).toHaveText('45 s');
      await page.clock.runFor(46_000);
      await expect(raiz(page)).toHaveAttribute('data-estado', 'recomeco');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 2 de 3');
      await expect(page.locator('.m6-painel')).toContainText('recomeça do início');
      await expect(page.locator('.m6-continuar')).toBeFocused();
      await expect(cenaDoResultado(page)).toHaveCount(0);

      await page.keyboard.press('Enter');
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(raiz(page)).toHaveAttribute('data-trecho', '1');
      await expect(tempo(page)).toHaveText('45 s');
      await expect(objetivo(page)).toHaveText('Trecho 1 de 5: faltam 3 resíduos');

      // Mais duas vezes, e aí sim as vidas acabam.
      await page.clock.runFor(46_000);
      await page.keyboard.press('Enter');
      await page.clock.runFor(46_000);
      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('3 vidas no tempo');
    });

    test('trecho limpo fica concluído: a passagem é pausa de verdade e o "Continuar" segue para o trecho 2', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await chegarAPassagem(page);
      const painel = page.locator('.m6-painel');
      await expect(painel).toBeVisible();
      await expect(painel).toContainText('Trecho 1 limpo!');
      await expect(painel).toContainText('trecho 2 de 5, Primeiro Foco');
      await expect(page.locator('.m6-continuar')).toBeFocused();
      const placar = await pontos(page).textContent();
      expect(placar).toBe('250');

      // Parada na passagem, a partida não perde nada, nem com o tempo correndo.
      await page.clock.runFor(6000);
      await expect(raiz(page)).toHaveAttribute('data-estado', 'passagem');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
      await expect(pontos(page)).toHaveText(placar);

      await clicar(page, '.m6-continuar');
      await expect(painel).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-trecho', '2');
      await expect(objetivo(page)).toHaveText('Trecho 2 de 5: faltam 4 resíduos');
      await expect(tempo(page)).toHaveText('45 s');
    });

    test('sem o "Continuar", a passagem segue sozinha em alguns segundos', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await chegarAPassagem(page);
      await page.clock.runFor(8500);
      await expect(raiz(page)).toHaveAttribute('data-trecho', '2');
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
    });

    test('a pausa do jogo congela a lontra e o tempo, e a retomada continua de onde parou', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.keyboard.down('ArrowRight');
      await page.clock.runFor(300);
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');
      const parada = await posicao(page);
      const relogio = await tempo(page).textContent();

      await page.clock.runFor(20_000);
      expect(await posicao(page)).toEqual(parada);
      await expect(tempo(page)).toHaveText(relogio);
      await page.keyboard.up('ArrowRight');

      await clicar(page, '#mg-continuar');
      await expect(page.locator('#mg-cena')).toBeHidden();
      // Na pausa nada ficou apertado: a lontra não sai andando sozinha.
      await page.clock.runFor(1000);
      expect(Math.abs((await posicao(page)).x - parada.x)).toBeLessThan(4);
      await page.clock.runFor(2000);
      expect(Number(await raiz(page).getAttribute('data-tempo'))).toBeLessThan(Number.parseInt(relogio, 10) - 2);
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarPantanal(page, { estrategia: 'fogo' });
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(raiz(page)).toHaveAttribute('data-trecho', '1');
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
      await expect(pontos(page)).toHaveText('0');
      await expect(objetivo(page)).toHaveText('Trecho 1 de 5: faltam 3 resíduos');
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });

    test('o progresso acompanha os resíduos recolhidos', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const barra = page.locator('.mg-hud [role="progressbar"]');
      await expect(barra).toHaveAttribute('aria-valuenow', '0');
      await chegarAPassagem(page);
      // 3 de 26
      await expect(barra).toHaveAttribute('aria-valuenow', '12');
      await expect(page.locator('.mg-hud__aviso')).toContainText('Trecho 1 limpo!');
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

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e os botões de toque têm tamanho de dedo fora do trecho`, async ({ browser }) => {
        test.setTimeout(180_000);
        const { contexto, page } = await abrirComToque(browser, tela.viewport);
        await page.clock.install();
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 6);
        await page.locator('#btn-start-mission').click();
        await page.locator('#mg-jogar').click();
        await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
        await congelarRelogio(page);

        const { width: vw, height: vh } = tela.viewport;
        const canvas = await page.locator('.m6-canvas').boundingBox();
        expect(canvas.x).toBeGreaterThanOrEqual(0);
        expect(canvas.y).toBeGreaterThanOrEqual(0);
        expect(canvas.x + canvas.width).toBeLessThanOrEqual(vw + 0.5);
        expect(canvas.y + canvas.height).toBeLessThanOrEqual(vh + 0.5);

        // O trecho, em px da tela
        const [mx, my, mw, mh] = (await raiz(page).getAttribute('data-mundo')).split(' ').map(Number);
        const mundo = { left: canvas.x + mx, top: canvas.y + my, right: canvas.x + mx + mw, bottom: canvas.y + my + mh };
        expect(mundo.left).toBeGreaterThanOrEqual(-0.5);
        expect(mundo.right).toBeLessThanOrEqual(vw + 0.5);
        expect(mundo.bottom).toBeLessThanOrEqual(vh + 0.5);
        expect(mw).toBeGreaterThanOrEqual(Math.min(vw, 1000) * 0.6);

        const botoes = page.locator('.m6-botao');
        await expect(botoes).toHaveCount(3);
        const caixas = await botoes.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        for (const caixa of caixas) {
          expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(44);
          expect(caixa.left).toBeGreaterThanOrEqual(0);
          expect(caixa.top).toBeGreaterThanOrEqual(0);
          expect(caixa.bottom).toBeLessThanOrEqual(vh + 0.5);
          expect(caixa.right).toBeLessThanOrEqual(vw + 0.5);
          const cobre = caixa.left < mundo.right - 1 && mundo.left < caixa.right - 1
            && caixa.top < mundo.bottom - 1 && mundo.top < caixa.bottom - 1;
          expect(cobre, 'botão por cima do trecho').toBe(false);
        }
        for (let a = 0; a < caixas.length; a++) {
          for (let b = a + 1; b < caixas.length; b++) {
            const sobrepoe = caixas[a].left < caixas[b].right - 1 && caixas[b].left < caixas[a].right - 1
              && caixas[a].top < caixas[b].bottom - 1 && caixas[b].top < caixas[a].bottom - 1;
            expect(sobrepoe, `botões ${a} e ${b}`).toBe(false);
          }
        }
        for (const nome of ['Andar para a esquerda', 'Andar para a direita', 'Pular']) {
          await expect(page.getByRole('button', { name: nome })).toHaveAttribute('type', 'button');
        }
        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);

        // A passagem entre trechos também cabe, com o "Continuar" inteiro na tela.
        await chegarAPassagem(page);
        const continuar = await page.locator('.m6-continuar').boundingBox();
        expect(continuar.height).toBeGreaterThanOrEqual(44);
        expect(continuar.y + continuar.height).toBeLessThanOrEqual(vh + 0.5);
        expect(continuar.x + continuar.width).toBeLessThanOrEqual(vw + 0.5);
        expect(await page.locator('.m6-painel__cartao').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
        await contexto.close();
      });
    }

    test('no computador sem toque os botões ficam escondidos e o trecho usa a área toda', async ({ page }) => {
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 6);
      await iniciarMissao(page);
      await expect(page.locator('.m6-controles')).toBeHidden();
      await expect(raiz(page)).toHaveAttribute('data-controles', 'nenhum');
    });

    test('um toque simples no "Pular" faz pular, e andar e pular juntos funciona com dois dedos', async ({ browser }) => {
      test.setTimeout(180_000);
      const { contexto, page } = await abrirComToque(browser, { width: 667, height: 375 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 6);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await expect(raiz(page)).toHaveAttribute('data-estado', 'jogando');
      await congelarRelogio(page);
      await expect(raiz(page)).toHaveAttribute('data-controles', 'lados');

      const antes = await posicao(page);
      await page.getByRole('button', { name: 'Pular' }).tap();
      await page.clock.runFor(300);
      expect((await posicao(page)).y).toBeLessThan(antes.y - 8);
      await page.clock.runFor(1500);

      const centro = async (nome) => {
        const caixa = await page.getByRole('button', { name: nome }).boundingBox();
        return { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
      };
      const dir = await centro('Andar para a direita');
      const pulo = await centro('Pular');
      const cdp = await contexto.newCDPSession(page);
      const chao = await posicao(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: dir.x, y: dir.y, id: 1 }] });
      await page.clock.runFor(200);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: dir.x, y: dir.y, id: 1 }, { x: pulo.x, y: pulo.y, id: 2 }] });
      await page.clock.runFor(250);
      const noAr = await posicao(page);
      expect(noAr.x).toBeGreaterThan(chao.x + 4);
      expect(noAr.y).toBeLessThan(chao.y - 8);
      // Os dois dedos saem: a lontra para.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.clock.runFor(1500);
      const solta = await posicao(page);
      await page.clock.runFor(600);
      expect(Math.abs((await posicao(page)).x - solta.x)).toBeLessThan(0.5);

      // Toque cancelado pelo sistema também solta o botão.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: dir.x, y: dir.y, id: 3 }] });
      await page.clock.runFor(300);
      expect((await posicao(page)).x).toBeGreaterThan(solta.x + 4);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await page.clock.runFor(600);
      const parada = await posicao(page);
      await page.clock.runFor(600);
      expect(Math.abs((await posicao(page)).x - parada.x)).toBeLessThan(0.5);
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e reorganiza a tela', async ({ browser }) => {
      const { contexto, page } = await abrirComToque(browser, { width: 393, height: 852 });
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 6);
      await page.locator('#btn-start-mission').click();
      await page.locator('#mg-jogar').click();
      await expect(raiz(page)).toHaveAttribute('data-controles', 'baixo');
      const mundoDePe = await raiz(page).getAttribute('data-mundo');
      const trecho = await raiz(page).getAttribute('data-trecho');

      await page.setViewportSize({ width: 852, height: 393 });
      await expect(raiz(page)).toHaveAttribute('data-controles', 'lados');
      expect(await raiz(page).getAttribute('data-mundo')).not.toBe(mundoDePe);
      expect(await raiz(page).getAttribute('data-trecho')).toBe(trecho);
      await expect(vidas(page)).toHaveAttribute('aria-label', 'Vidas: 3 de 3');
      const canvas = await page.locator('.m6-canvas').boundingBox();
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(393.5);
      const pulo = await page.getByRole('button', { name: 'Pular' }).boundingBox();
      expect(pulo.y + pulo.height).toBeLessThanOrEqual(393.5);
      expect(pulo.x + pulo.width).toBeLessThanOrEqual(852.5);
      await contexto.close();
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 6);
      await iniciarMissao(page);
      await congelarRelogio(page);
      await chegarAPassagem(page);
      await expect(pontos(page)).toHaveText('250');
    });
  });
});

