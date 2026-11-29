import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, lerSave } from './apoio/base.js';
import { congelarRelogio, cenaDoResultado, clicar } from './apoio/partidas.js';
import { jogarMataAtlantica, lerRio, naPagina, raizDoRio } from './apoio/partida-3.js';

// Para jogar a missão 3 de verdade, as duas primeiras já estão concluídas.
const SAVE = { energy: 3, coins: 25, impact: 1.3, completed: [1, 2], achievements: ['first_mission'] };

const pontosNoHud = (page) => page.locator('.mg-hud__item[data-hud="pontos"] dd');
const tempoNoHud = (page) => page.locator('.mg-hud__item[data-hud="tempo"] dd');
const numeroDoResultado = (page, rotulo) => cenaDoResultado(page)
  .locator('.mg-resultado__numero', { hasText: rotulo }).locator('dd');

async function abrirPartida(page, { dev = false } = {}) {
  await abrirSite(page, dev ? { dev: true } : { save: SAVE });
  await abrirCardDaMissao(page, 3);
  await iniciarMissao(page);
  await congelarRelogio(page);
}

// Espera, com o relógio parado, aparecer um resíduo longe de animais.
async function esperarResiduo(page) {
  // A rede pega o que estiver a até ~1,4 raio do centro; 1,8 dá folga.
  for (let i = 0; i < 150; i++) {
    const rio = await lerRio(page);
    // Longe das bordas: o da beira pode sair do rio antes de o clique chegar.
    const alvo = rio.residuos.find(([x, y]) => x > 15 && x < 85 && y > 15 && y < 85
      && !rio.animais.some((a) => {
        const pa = naPagina(rio, a);
        const pr = naPagina(rio, [x, y]);
        return Math.hypot(pa.x - pr.x, pa.y - pr.y) < rio.raio * 1.8;
      }));
    if (alvo) return { rio, alvo };
    await page.clock.runFor(200);
  }
  throw new Error('nenhum resíduo sozinho apareceu no rio');
}

test.describe('missão 3, Mata Atlântica', () => {
  test.describe('partida inteira, com o relógio simulado', () => {
    // Uma partida inteira são uns 200 passos de jogo; numa máquina ocupada
    // isso passa de um minuto.
    test.describe.configure({ timeout: 180_000 });

    test.beforeEach(async ({ page }) => {
      await page.clock.install();
    });

    test('tirar todos os resíduos vence, é partida perfeita e conclui a missão', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarMataAtlantica(page, 'acertar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
      await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
      await expect(cena.getByRole('status')).toHaveText('Rio limpo!');
      await expect(numeroDoResultado(page, 'Desceram a encosta')).toHaveText('0');
      const aprendizado = cena.locator('.mg-resultado__aprendizado');
      await expect(aprendizado).toContainText('desce com a chuva até a nascente e o rio');
      await expect(aprendizado).toContainText('antes que eles descessem a encosta');
      await expect(cena.locator('.mg-resultado__ods-item')).toHaveText(['ODS 6 · Água Potável e Saneamento', 'ODS 15 · Vida Terrestre']);

      const pontos = Number(await numeroDoResultado(page, 'Pontos').textContent());
      expect(pontos).toBeGreaterThanOrEqual(60);

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-progress-text')).toHaveText('3/8');
      const save = await lerSave(page);
      expect(save.completed).toEqual([1, 2, 3]);
      expect(save.perfectMinigames).toBe(1);
      expect(Number(await page.evaluate(() => localStorage.getItem('m3_best_score')))).toBe(pontos);
      expect(await page.evaluate(() => localStorage.getItem('m3_completed'))).toBe('true');
    });

    test('jogar só pelo teclado, com as setas e o espaço, também vence', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      // A rede está na tela desde o começo, antes de qualquer tecla.
      const inicio = await lerRio(page);
      expect(inicio.rede).toEqual([50, 50]);
      await jogarMataAtlantica(page, 'acertar', { modo: 'teclado' });
      await expect(cenaDoResultado(page)).toHaveAttribute('data-resultado', 'vitoria');
    });

    test('deixar tudo descer acaba com as vidas na hora, uma por resíduo, e devolve a energia', async ({ page }) => {
      await abrirPartida(page);
      await expect(page.locator('#hud-energy')).toHaveText('1');
      await jogarMataAtlantica(page, 'esperar');

      const cena = cenaDoResultado(page);
      await expect(cena).toHaveAttribute('data-resultado', 'derrota');
      await expect(cena.getByRole('status')).toHaveText('As vidas acabaram.');
      // Um resultado só, com cinco escapes, mesmo se dois saem no mesmo quadro.
      await expect(cena).toHaveCount(1);
      await expect(numeroDoResultado(page, 'Desceram a encosta')).toHaveText('5');
      await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('5 escaparam rio abaixo');
      // A derrota veio antes do fim do tempo.
      expect(Number((await tempoNoHud(page).textContent()).replace(/\D/g, ''))).toBeGreaterThan(0);
      await expect(page.locator('#mg-resultado-repetir')).toBeFocused();

      await clicar(page, '#mg-resultado-continuar');
      await page.clock.resume();
      await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      await expect(page.locator('#hud-energy')).toHaveText('3');
      expect((await lerSave(page)).completed).toEqual([1, 2]);
    });

    test('pegar um animal tira pontos e avisa o que era', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      const longe = (rio, a, b, folga) => {
        const pa = naPagina(rio, a);
        const pb = naPagina(rio, b);
        return Math.hypot(pa.x - pb.x, pa.y - pb.y) > rio.raio * folga;
      };

      // Enquanto não aparece um animal sozinho, tira os resíduos do rio: rende
      // os pontos que o animal vai custar e não deixa a partida acabar antes.
      let antes = null;
      for (let i = 0; i < 150 && antes === null; i++) {
        const agora = await lerRio(page);
        const pontos = Number(await pontosNoHud(page).textContent());
        // Sozinho de verdade: longe dos resíduos e dos outros animais, que a rede
        // pega junto e cobra em dobro. E longe das bordas, como o resíduo: o
        // clique na beira cai fora do rio.
        const bicho = agora.animais.find((a, i) => a[0] > 15 && a[0] < 85 && a[1] > 15 && a[1] < 85
          && agora.residuos.every((r) => longe(agora, a, r, 2.2))
          && agora.animais.every((outro, j) => j === i || longe(agora, a, outro, 2.2)));
        if (bicho && pontos >= 5) {
          antes = pontos;
          const p = naPagina(agora, bicho);
          await page.mouse.click(p.x, p.y);
          break;
        }
        const residuo = agora.residuos.find((r) => agora.animais.every((a) => longe(agora, r, a, 2.2)));
        if (residuo) {
          const p = naPagina(agora, residuo);
          await page.mouse.click(p.x, p.y);
          await page.clock.runFor(400);
        } else {
          await page.clock.runFor(200);
        }
      }
      expect(antes, 'um animal sozinho apareceu no rio').not.toBeNull();
      await page.clock.runFor(100);
      await expect(page.locator('.mg-hud__aviso')).toContainText('Era um');
      await expect(pontosNoHud(page)).toHaveText(String(antes - 5));
    });

    test('a pausa congela o rio e o relógio, e a retomada continua', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await page.clock.runFor(3000);
      await clicar(page, '#mg-pause-btn');
      await expect(page.locator('#mg-cena')).toHaveAttribute('data-cena', 'pausa');

      const tempo = await tempoNoHud(page).textContent();
      const rio = await raizDoRio(page).getAttribute('data-residuos');
      const vidas = await page.locator('.mg-hud__vidas').getAttribute('aria-label');
      await page.clock.runFor(20_000);
      await expect(tempoNoHud(page)).toHaveText(tempo);
      expect(await raizDoRio(page).getAttribute('data-residuos')).toBe(rio);
      expect(await page.locator('.mg-hud__vidas').getAttribute('aria-label')).toBe(vidas);

      await clicar(page, '#mg-continuar');
      await page.clock.runFor(2500);
      await expect(tempoNoHud(page)).not.toHaveText(tempo);
      expect(await raizDoRio(page).getAttribute('data-residuos')).not.toBe(rio);
    });

    test('"Tentar de novo" recomeça direto, sem a abertura, com tudo zerado', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await jogarMataAtlantica(page, 'esperar');
      await clicar(page, '#mg-resultado-repetir');
      await page.clock.runFor(600);

      await expect(page.locator('#mg-cena')).toBeHidden();
      await expect(raizDoRio(page)).toHaveAttribute('data-estado', 'jogando');
      await expect(page.locator('.mg-hud__vidas')).toHaveAttribute('aria-label', 'Vidas: 5 de 5');
      await expect(pontosNoHud(page)).toHaveText('0');
      await expect(tempoNoHud(page)).toHaveText('45 s');
      await expect(page.locator('#mg-grid canvas')).toHaveCount(1);
    });

    test('a meta fica na tela e o progresso acompanha o tempo', async ({ page }) => {
      await abrirPartida(page, { dev: true });
      await expect(page.locator('.mg-hud__objetivo-texto')).toHaveText('Segure o rio: só 4 resíduos podem descer');
      const barra = page.locator('.mg-hud [role="progressbar"]');
      await expect(barra).toHaveAttribute('aria-valuenow', '0');

      const { rio, alvo } = await esperarResiduo(page);
      const ponto = naPagina(rio, alvo);
      await page.mouse.click(ponto.x, ponto.y);
      await page.clock.runFor(300);
      await expect(pontosNoHud(page)).toHaveText(/^[1-9][0-9]*$/);
      // O aviso é conferido na hora: mais adiante o da onda seguinte toma o lugar.
      await expect(page.locator('.mg-hud__aviso')).toContainText('Pegou:');
      await page.clock.runFor(9000);
      expect(Number(await barra.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(15);
    });
  });

  test.describe('toque e encaixe na tela', () => {
    const TELAS = [
      { nome: 'celular de pé', viewport: { width: 375, height: 667 } },
      { nome: 'celular deitado', viewport: { width: 667, height: 375 } },
      { nome: 'celular alto', viewport: { width: 393, height: 852 } },
      { nome: 'celular grande', viewport: { width: 412, height: 915 } },
      { nome: 'tablet de pé', viewport: { width: 768, height: 1024 } },
      { nome: 'tablet deitado', viewport: { width: 1024, height: 768 } },
      { nome: 'notebook', viewport: { width: 1366, height: 768 } },
      { nome: 'monitor', viewport: { width: 1920, height: 1080 } }
    ];

    for (const tela of TELAS) {
      test(`${tela.nome} (${tela.viewport.width}×${tela.viewport.height}): tudo cabe, e a rede tem tamanho de dedo`, async ({ page }) => {
        await page.setViewportSize(tela.viewport);
        await abrirSite(page, { dev: true });
        await abrirCardDaMissao(page, 3);
        await iniciarMissao(page);

        const canvas = await page.locator('.m3-canvas').boundingBox();
        expect(canvas.x).toBeGreaterThanOrEqual(0);
        expect(canvas.y).toBeGreaterThanOrEqual(0);
        expect(canvas.x + canvas.width).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        expect(canvas.y + canvas.height).toBeLessThanOrEqual(tela.viewport.height + 0.5);
        expect(canvas.height).toBeGreaterThan(tela.viewport.height * 0.5);

        // O alvo de toque é a rede: um toque pega o que estiver dentro dela.
        const rio = await lerRio(page);
        expect(rio.raio * 2).toBeGreaterThanOrEqual(44);

        const hud = await page.locator('.mg-hud').boundingBox();
        expect(hud.y + hud.height).toBeLessThanOrEqual(canvas.y + 0.5);
        expect(hud.x + hud.width).toBeLessThanOrEqual(tela.viewport.width + 0.5);
        await expect(page.locator('.mg-hud__objetivo-texto')).toBeVisible();

        expect(await page.evaluate(() => document.querySelector('.mg-palco').scrollHeight - document.querySelector('.mg-palco').clientHeight)).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      });
    }

    test('um toque simples, sem arrastar, lança a rede onde o dedo tocou', async ({ browser }) => {
      const contexto = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await contexto.newPage();
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await page.locator('#btn-start-mission').tap();
      await page.locator('#mg-jogar').tap();
      await congelarRelogio(page);
      await expect(raizDoRio(page)).toHaveAttribute('data-estado', 'jogando');

      const { rio, alvo } = await esperarResiduo(page);
      const ponto = naPagina(rio, alvo);
      await page.touchscreen.tap(ponto.x, ponto.y);
      await page.clock.runFor(200);
      await expect(page.locator('.mg-hud__aviso')).toContainText('Pegou:');

      // A rede foi para onde o dedo tocou, não ficou no meio do rio.
      const depois = await lerRio(page);
      const rede = naPagina(depois, depois.rede);
      expect(Math.hypot(rede.x - ponto.x, rede.y - ponto.y)).toBeLessThan(3);
      await contexto.close();
    });

    test('girar o aparelho no meio da partida mantém a partida e deita o rio', async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 852 });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await iniciarMissao(page);
      await congelarRelogio(page);
      await page.clock.runFor(4000);
      const tempo = await tempoNoHud(page).textContent();
      const dePe = await lerRio(page);
      expect(dePe.canvas.h).toBeGreaterThan(dePe.canvas.w);

      await page.setViewportSize({ width: 852, height: 393 });
      await expect.poll(async () => (await page.locator('.m3-canvas').boundingBox()).width).toBeGreaterThan(800);
      await page.clock.runFor(100);
      const deitado = await lerRio(page);
      expect(deitado.estado).toMatch(/jogando|intervalo/);
      expect(deitado.canvas.y + deitado.canvas.h).toBeLessThanOrEqual(393.5);
      await expect(tempoNoHud(page)).toHaveText(tempo);

      // E o toque continua acertando depois de girar.
      const { rio, alvo } = await esperarResiduo(page);
      const ponto = naPagina(rio, alvo);
      await page.mouse.click(ponto.x, ponto.y);
      await page.clock.runFor(200);
      await expect(page.locator('.mg-hud__aviso')).toContainText('Pegou:');
    });

    test('com movimento reduzido o jogo roda igual', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install();
      await abrirSite(page, { dev: true });
      await abrirCardDaMissao(page, 3);
      await iniciarMissao(page);
      await congelarRelogio(page);
      const { rio, alvo } = await esperarResiduo(page);
      const ponto = naPagina(rio, alvo);
      await page.mouse.click(ponto.x, ponto.y);
      await page.clock.runFor(300);
      await expect(pontosNoHud(page)).toHaveText(/^[1-9][0-9]*$/);
    });
  });
});
