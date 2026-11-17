import { test, expect, abrirSite, abrirCardDaMissao, iniciarMissao, sairDoJogo, lerSave } from './apoio/base.js';
import { jogarTriagem } from './apoio/jornada.js';

const SPRITES = '**/assets/sprites/**';
const cena = (page) => page.locator('#mg-cena');
const progresso = (page) => page.locator('#mg-cena [role="progressbar"]');
const numeroDoTimer = async (page) => parseInt(await page.locator('.mg-hud__item[data-hud="tempo"] dd').textContent(), 10);

// Segura os pedidos de sprite até o teste soltar, para olhar o jogo no meio
// do carregamento.
async function segurarSprites(page) {
  const presos = [];
  await page.route(SPRITES, (rota) => { presos.push(rota); });
  return {
    get quantos() { return presos.length; },
    async soltar(n = presos.length) {
      for (const rota of presos.splice(0, n)) await rota.continue();
    }
  };
}

test.describe('carregamento: nenhum jogo começa pela metade', () => {
  test('o botão de jogar só aparece quando todos os recursos chegaram', async ({ page }) => {
    const sprites = await segurarSprites(page);
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').click();

    await expect(cena(page)).toHaveAttribute('data-cena', 'carregando');
    await expect.poll(() => sprites.quantos).toBe(20);
    await expect(page.locator('#mg-jogar')).toHaveCount(0);
    await expect(page.locator('#mg-grid > *')).toHaveCount(0);
    const inicio = Number(await progresso(page).getAttribute('aria-valuenow'));
    expect(inicio).toBeGreaterThan(0);
    expect(inicio).toBeLessThan(20);

    await sprites.soltar(10);
    await expect.poll(async () => Number(await progresso(page).getAttribute('aria-valuenow'))).toBeGreaterThan(45);
    const meio = Number(await progresso(page).getAttribute('aria-valuenow'));
    expect(meio).toBeLessThan(70);
    await expect(page.locator('#mg-jogar')).toHaveCount(0);

    await sprites.soltar(9);
    await expect.poll(async () => Number(await progresso(page).getAttribute('aria-valuenow'))).toBeGreaterThan(90);
    expect(Number(await progresso(page).getAttribute('aria-valuenow'))).toBeLessThan(100);
    await expect(page.locator('#mg-jogar')).toHaveCount(0);

    await sprites.soltar();
    await expect(page.locator('#mg-jogar')).toBeVisible();
    await expect(page.locator('#mg-jogar')).toBeFocused();
  });

  test('pronto para jogar, o jogo está montado e o tempo ainda não corre', async ({ page }) => {
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page, { jogar: false });

    await expect(page.locator('.m1-canvas')).toBeVisible();
    expect(await numeroDoTimer(page)).toBe(45);
    await page.waitForTimeout(2500);
    expect(await numeroDoTimer(page)).toBe(45);

    await page.locator('#mg-jogar').click();
    await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(45);
  });

  test('imagem essencial que falha impede o início e oferece tentar de novo', async ({ page, erros }) => {
    erros.tolerar(/Failed to load resource|ERR_FAILED/);
    let bloqueado = true;
    await page.route('**/assets/sprites/**/bin-paper.webp', (rota) => (bloqueado ? rota.abort() : rota.continue()));
    const avisos = [];
    page.on('console', (msg) => { if (msg.type() === 'warning') avisos.push(msg.text()); });

    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').click();

    await expect(cena(page)).toHaveAttribute('data-cena', 'erro');
    await expect(cena(page).getByRole('alert')).toHaveText('Não deu para carregar o jogo');
    await expect(page.locator('#mg-jogar')).toHaveCount(0);
    await expect(page.locator('#mg-grid > *')).toHaveCount(0);
    await expect(page.locator('#mg-pause-btn')).toBeHidden();
    expect(avisos.some((a) => a.includes('[minigames] falha ao preparar o jogo'))).toBe(true);

    // Ainda fora do ar: tentar de novo volta para o erro, sem travar.
    await page.locator('#mg-tentar-de-novo').click();
    await expect(cena(page)).toHaveAttribute('data-cena', 'erro');

    bloqueado = false;
    await page.locator('#mg-tentar-de-novo').click();
    await expect(page.locator('#mg-jogar')).toBeVisible();
    await page.locator('#mg-jogar').click();
    await expect(cena(page)).toBeHidden();
    await expect(page.locator('.m1-canvas')).toBeVisible();
  });

  test('código do jogo que não chega também cai no erro, e a nova tentativa funciona', async ({ page, erros }) => {
    erros.tolerar(/Failed to load resource|ERR_FAILED|Failed to fetch dynamically imported module/);
    let bloqueado = true;
    await page.route('**/assets/modulo3-*.js', (rota) => (bloqueado ? rota.abort() : rota.continue()));

    await abrirSite(page, { save: { energy: 5, coins: 0, completed: [1, 2] } });
    await abrirCardDaMissao(page, 3);
    await page.locator('#btn-start-mission').click();
    await expect(cena(page)).toHaveAttribute('data-cena', 'erro');

    bloqueado = false;
    await page.locator('#mg-tentar-de-novo').click();
    await expect(page.locator('#mg-jogar')).toBeVisible();
  });

  test('desistir no erro devolve a energia da missão', async ({ page, erros }) => {
    erros.tolerar(/Failed to load resource|ERR_FAILED/);
    await page.route(SPRITES, (rota) => rota.abort());
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').click();
    await expect(cena(page)).toHaveAttribute('data-cena', 'erro');
    await expect(page.locator('#hud-energy')).toHaveText('2');

    await cena(page).getByRole('button', { name: 'Voltar ao globo' }).click();
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#hud-energy')).toHaveText('3');
    expect((await lerSave(page)).energy).toBe(3);
  });

  test('sair durante o carregamento cancela, devolve a energia e não deixa o jogo abrir depois', async ({ page }) => {
    const sprites = await segurarSprites(page);
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').click();
    await expect(cena(page)).toHaveAttribute('data-cena', 'carregando');

    await page.locator('#mg-exit-btn').click();
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#hud-energy')).toHaveText('3');

    // Os arquivos chegam depois que a pessoa já saiu: nada pode reabrir.
    await sprites.soltar();
    await page.waitForTimeout(1000);
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#mg-grid > *')).toHaveCount(0);

    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await expect(page.locator('.m1-canvas')).toBeVisible();
  });
});

test.describe('partida: início, pausa e saída', () => {
  test('clique duplo em "Iniciar Missão" cobra a energia uma vez e abre um jogo só', async ({ page }) => {
    await abrirSite(page);
    await abrirCardDaMissao(page, 1);
    await page.locator('#btn-start-mission').dblclick();
    await expect(page.locator('#mg-jogar')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#hud-energy')).toHaveText('2');
    await expect(page.locator('#mg-grid canvas')).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
    await expect(page.locator('#hud-energy')).toHaveText('3');
  });

  test('clique duplo em "Jogar" não cria duas partidas', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page, { jogar: false });
    await page.locator('#mg-jogar').dblclick();
    await expect(cena(page)).toBeHidden();

    // Duas partidas descontariam o relógio em dobro.
    await page.waitForTimeout(3200);
    const resto = await numeroDoTimer(page);
    expect(resto).toBeGreaterThanOrEqual(41);
    expect(resto).toBeLessThanOrEqual(43);
  });

  test('a pausa segura o relógio do jogo e a retomada continua de onde parou', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page);
    await page.waitForTimeout(1500);

    await page.locator('#mg-pause-btn').click();
    await expect(cena(page)).toHaveAttribute('data-cena', 'pausa');
    const naPausa = await numeroDoTimer(page);
    await page.waitForTimeout(3500);
    expect(await numeroDoTimer(page)).toBe(naPausa);

    await page.locator('#mg-continuar').click();
    await expect(cena(page)).toBeHidden();
    await expect.poll(() => numeroDoTimer(page), { timeout: 5000 }).toBeLessThan(naPausa);
    expect(await numeroDoTimer(page)).toBeGreaterThanOrEqual(naPausa - 2);
  });

  test('aba escondida pausa o jogo sozinha, e ele espera a pessoa voltar', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 8);
    await iniciarMissao(page);
    await page.waitForTimeout(1200);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(cena(page)).toHaveAttribute('data-cena', 'pausa');
    const tempo = await page.locator('.m8-jogo .mg-hud__item[data-hud="tempo"] dd').textContent();

    await page.waitForTimeout(3000);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(cena(page)).toHaveAttribute('data-cena', 'pausa');
    expect(await page.locator('.m8-jogo .mg-hud__item[data-hud="tempo"] dd').textContent()).toBe(tempo);

    await page.locator('#mg-continuar').click();
    await expect(cena(page)).toBeHidden();
  });

  test('com uma cena na frente, o Tab fica nos botões do shell', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 6);
    await iniciarMissao(page);
    await page.locator('#mg-pause-btn').click();
    await expect(page.locator('#mg-continuar')).toBeFocused();

    const vistos = new Set();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      vistos.add(await page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim()));
    }
    expect([...vistos].sort()).toEqual(['mg-continuar', 'mg-exit-btn', 'mg-fullscreen-btn', 'mg-pause-btn', 'mg-sair-da-partida']);
  });

  test('a triagem escondida vai até o fim e entrega a conquista secreta', async ({ page }) => {
    await abrirSite(page);
    await jogarTriagem(page, { acertos: 8 });

    const cena = page.locator('#mg-cena');
    await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
    await expect(cena.locator('.mg-resultado__selo')).toHaveText('Partida perfeita');
    await expect(cena.getByRole('status')).toHaveText('Triagem perfeita!');
    await page.locator('#mg-resultado-continuar').click();
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);

    const save = await lerSave(page);
    expect(save.eggCompleted).toBe(true);
    expect(save.perfectMinigames).toBe(1);
    expect(save.achievements).toEqual(expect.arrayContaining(['egg_triagem', 'minigame_perfect']));
  });

  test('na triagem, cinco acertos vencem sem ser partida perfeita, e quatro não bastam', async ({ page }) => {
    await abrirSite(page);
    await jogarTriagem(page, { acertos: 5, teclado: true });
    const cena = page.locator('#mg-cena');
    await expect(cena).toHaveAttribute('data-resultado', 'vitoria');
    await expect(cena.locator('.mg-resultado__selo')).toHaveText('Missão cumprida');
    await expect(cena.locator('.mg-resultado__aprendizado')).toContainText('Para lembrar:');
    await page.locator('#mg-resultado-continuar').click();
    let save = await lerSave(page);
    expect(save.eggCompleted).toBe(true);
    expect(save.perfectMinigames ?? 0).toBe(0);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
    await jogarTriagem(page, { acertos: 4 });
    await expect(cena).toHaveAttribute('data-resultado', 'derrota');
    await page.locator('#mg-resultado-continuar').click();
    save = await lerSave(page);
    expect(save?.eggCompleted ?? false).toBe(false);
  });
});

test.describe('limpeza: uma partida não deixa restos para a próxima', () => {
  async function medir(page, cdp) {
    const ouvintes = async (expressao) => {
      const { result } = await cdp.send('Runtime.evaluate', { expression: expressao, objectGroup: 'medicao' });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      return listeners.length;
    };
    const resultado = { document: await ouvintes('document'), window: await ouvintes('window') };
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'medicao' });
    await cdp.send('HeapProfiler.collectGarbage');
    resultado.heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    return resultado;
  }

  async function rodada(page, missao) {
    await abrirCardDaMissao(page, missao);
    await iniciarMissao(page);
    await page.waitForTimeout(700);
    await sairDoJogo(page);
  }

  for (const missao of [1, 4, 5, 8]) {
    test(`abrir e sair da missão ${missao} dez vezes não acumula ouvintes nem memória`, async ({ page }) => {
      test.slow();
      await abrirSite(page, { dev: true });
      const cdp = await page.context().newCDPSession(page);

      // As duas primeiras rodadas carregam o jogo e aquecem os caches.
      await rodada(page, missao);
      await rodada(page, missao);
      const antes = await medir(page, cdp);

      for (let i = 0; i < 10; i++) await rodada(page, missao);
      const depois = await medir(page, cdp);

      expect(depois.document, 'ouvintes em document').toBe(antes.document);
      expect(depois.window, 'ouvintes em window').toBe(antes.window);
      const crescimento = (depois.heap - antes.heap) / 1024 / 1024;
      expect(crescimento, `memória cresceu ${crescimento.toFixed(2)} MB em dez partidas`).toBeLessThan(3);
    });
  }

  test('passar por todos os jogos em sequência não deixa erro nem partida presa', async ({ page }) => {
    test.slow();
    await abrirSite(page, { dev: true });
    for (const missao of [1, 2, 3, 4, 5, 6, 7, 8]) {
      await abrirCardDaMissao(page, missao);
      await iniciarMissao(page);
      await page.waitForTimeout(500);
      await sairDoJogo(page);
      await expect(page.locator('#mg-grid > *')).toHaveCount(0);
    }
    // Depois de tudo, o globo voltou a responder e nenhum jogo ficou aberto.
    await abrirCardDaMissao(page, 1);
    await expect(page.locator('#modal-mission')).toHaveClass(/active/);
  });
});

test.describe('abertura: as instruções acompanham o aparelho', () => {
  const mensagem = (page) => page.locator('#mg-cena .mg-cena__mensagem');

  test('no computador fala de clique e de teclado', async ({ page }) => {
    await abrirSite(page, { dev: true });
    await abrirCardDaMissao(page, 1);
    await iniciarMissao(page, { jogar: false });
    await expect(mensagem(page)).toHaveText('Clique no coletor que combina com o resíduo, ou use as teclas de 1 a 6.');
    await page.keyboard.press('Escape');
    await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);

    await abrirCardDaMissao(page, 5);
    await iniciarMissao(page, { jogar: false });
    await expect(mensagem(page)).toContainText('Use as setas');
    await expect(page.locator('#mg-cena .mg-demo__tecla').first()).toHaveText('← →');
  });

  test.describe('no celular', () => {
    test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

    test('fala só de toque, sem mandar a criança procurar tecla', async ({ page }) => {
      await abrirSite(page, { dev: true });
      for (const missao of [1, 2, 3, 4, 5, 6, 7, 8]) {
        await abrirCardDaMissao(page, missao);
        await iniciarMissao(page, { jogar: false });
        const texto = await mensagem(page).textContent();
        expect(texto, `missão ${missao}`).not.toMatch(/tecla|Enter|Espaço|seta|Clique|mouse/i);
        expect(texto, `missão ${missao}`).toMatch(/Toque|botões da tela/);
        if (missao === 5) await expect(page.locator('#mg-cena .mg-demo__tecla').first()).toHaveText('◀ ▶');
        await page.keyboard.press('Escape');
        await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
      }
    });
  });
});
