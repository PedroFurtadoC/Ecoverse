import { test as base, expect } from '@playwright/test';

export const SUPABASE_FALSO = 'https://e2e.supabase.invalid';
export const CHAVE_DO_SAVE = 'ecoverse_save_v6';

const FONTES_DO_GOOGLE = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

// Todo teste roda com a rede cercada: só passa o próprio site. O Supabase é
// falso e responde 503 até o teste registrar um mock; qualquer outro endereço
// é barrado e faz o teste falhar. Assim nenhum teste encosta em serviço real.
export const test = base.extend({
  rede: [async ({ context }, use) => {
    const barrados = [];
    await context.route('**/*', (rota) => {
      const url = rota.request().url();
      if (url.startsWith('http://localhost:') || url.startsWith('data:') || url.startsWith('blob:')) return rota.continue();
      if (FONTES_DO_GOOGLE.test(url)) return rota.fulfill({ status: 200, contentType: 'text/css', body: '' });
      // Pela origem, e não pelo começo do texto: assim um endereço que só
      // comece igual não passa por Supabase de teste.
      if (new URL(url).origin === SUPABASE_FALSO) {
        return rota.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"sem mock"}' });
      }
      barrados.push(url);
      return rota.abort();
    });
    await use({ barrados });
    expect(barrados, 'pedidos a endereços de fora').toEqual([]);
  }, { auto: true }],

  // Erros de JavaScript e de console derrubam o teste. Quem espera um erro
  // (rede fora do ar, por exemplo) declara o padrão em tolerar.
  erros: [async ({ page }, use) => {
    const vistos = [];
    const tolerados = [/e2e\.supabase\.invalid/, /status of 503/];
    page.on('pageerror', (erro) => vistos.push(`pageerror: ${erro.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') vistos.push(`console: ${msg.text()} (${msg.location().url})`);
    });
    await use({ vistos, tolerar: (padrao) => tolerados.push(padrao) });
    const graves = vistos.filter((texto) => !tolerados.some((padrao) => padrao.test(texto)));
    expect(graves, 'erros no navegador').toEqual([]);
  }, { auto: true }]
});

export { expect };

// Abre o site e espera o globo montar. `save` entra no navegador antes de a
// página carregar, como se o jogador já tivesse aquele progresso.
export async function abrirSite(page, { dev = false, save = null, extras = {} } = {}) {
  await page.addInitScript(({ chave, save, extras }) => {
    if (window.__saveInjetado) return;
    window.__saveInjetado = true;
    if (save && !localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify(save));
    for (const [k, v] of Object.entries(extras)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
  }, { chave: CHAVE_DO_SAVE, save, extras });
  await page.goto(dev ? '/?dev=free' : '/');
  await esperarAbertura(page);
}

// A abertura termina com o globo montado e a tela de carregamento fora. O
// globo monta atrás dela, então marcador na página ainda não é jogo aberto.
export async function esperarAbertura(page) {
  await expect(page.locator('#game-container')).toHaveClass(/visible/, { timeout: 30_000 });
  await expect(page.locator('.globe-marker').first()).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 30_000 });
}

// A janela entra crescendo, em 0,4 s. Numa máquina lenta a animação demora a
// começar, e quem mede botão antes do fim pega a janela ainda encolhida.
export async function janelaAssentada(page) {
  await expect.poll(() => page.evaluate(() =>
    [...document.querySelectorAll('.modal-overlay.active')]
      .flatMap((janela) => janela.getAnimations({ subtree: true }))
      .filter((a) => a.playState !== 'finished' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
      .length
  ), { timeout: 15_000 }).toBe(0);
}

export async function recarregar(page) {
  await page.reload();
  await esperarAbertura(page);
}

export function marcador(page, missao) {
  return page.locator(`.globe-marker[aria-label^="Missão ${missao},"]`);
}

// O globo só mantém na página os marcadores da face visível. Quando a missão
// está do outro lado, o teste gira o globo arrastando, como um jogador faria.
export async function trazerMarcador(page, missao) {
  const alvo = marcador(page, missao);
  const { width } = page.viewportSize();
  for (let volta = 0; volta < 16 && (await alvo.count()) === 0; volta++) {
    // Procura uma faixa onde só exista o canvas do globo: no celular o HUD
    // ocupa o rodapé, e arrastar em cima de um botão não gira nada.
    const y = await page.evaluate((largura) => {
      const livre = (x, y) => document.elementFromPoint(x, y)?.tagName === 'CANVAS';
      for (let y = window.innerHeight - 20; y > 60; y -= 20) {
        if (livre(largura / 2 + 50, y) && livre(largura / 2, y) && livre(largura / 2 - 50, y)) return y;
      }
      return null;
    }, width);
    expect(y, 'faixa livre do globo para arrastar').not.toBeNull();
    await page.mouse.move(width / 2 + 50, y);
    await page.mouse.down();
    await page.mouse.move(width / 2 - 50, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  }
  await expect(alvo).toBeAttached();
  return alvo;
}

// Abre o card de uma missão pela lista de missões do menu, que alcança as
// oito sem depender de para onde o globo está virado. Com peloGlobo, usa o
// marcador no globo, girando até ele aparecer.
export async function abrirCardDaMissao(page, missao, { peloGlobo = false } = {}) {
  if (peloGlobo) {
    await (await trazerMarcador(page, missao)).dispatchEvent('click');
  } else {
    await page.locator('#btn-menu').click();
    await page.locator('[data-menu-action="missions"]').click();
    await page.locator(`.missions-list__item[data-mission="${missao}"]`).click();
  }
  await expect(page.locator('#modal-mission')).toHaveClass(/active/);
  await expect(page.locator('#mission-title')).not.toHaveText('Missão');
}

// Aperta "Iniciar Missão", espera o jogo carregar e aperta "Jogar". Com
// jogar: false, para na tela de pronto, antes de a partida começar.
export async function iniciarMissao(page, { jogar = true } = {}) {
  await page.locator('#btn-start-mission').click();
  await expect(page.locator('#minigame-container')).toHaveClass(/active/);
  await expect(page.locator('#mg-jogar')).toBeVisible({ timeout: 30_000 });
  if (!jogar) return;
  await page.locator('#mg-jogar').click();
  // A abertura some. Num jogo muito curto, a cena seguinte já pode ser o resultado.
  await expect(page.locator('#mg-cena[data-cena="pronto"]')).toHaveCount(0);
}

// Sai de uma partida em andamento: o Voltar pausa, e a saída fica na pausa.
export async function sairDoJogo(page) {
  await page.locator('#mg-exit-btn').click();
  await page.locator('#mg-sair-da-partida').click();
  await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
}

// Espera a partida acabar e, se o jogo mostrar a tela de resultado do shell,
// segue em frente por ela ("Continuar" na vitória, "Voltar ao globo" na derrota).
// Missão concluída pela primeira vez abre o cartão de recompensa: ele é
// fechado aqui, a não ser que o teste peça para deixá-lo na tela.
export async function concluirPartida(page, { recompensa = 'fechar' } = {}) {
  const container = page.locator('#minigame-container');
  const continuar = page.locator('#mg-resultado-continuar');
  await expect.poll(async () => (await continuar.count()) > 0
    || !(await container.evaluate((el) => el.classList.contains('active'))), { timeout: 15_000 }).toBe(true);
  if (await continuar.count()) await continuar.click({ force: true });
  await expect(container).not.toHaveClass(/active/);
  if (recompensa === 'fechar') await fecharRecompensa(page);
}

// Fecha o cartão de missão concluída, se ele estiver na tela ou a caminho.
export async function fecharRecompensa(page) {
  const aberta = () => page.evaluate(() => document.documentElement.dataset.recompensa === 'aberta');
  if (!(await aberta())) return;
  const cartao = page.locator('.imp-recompensa');
  await expect(cartao).toHaveCount(1, { timeout: 30_000 });
  await cartao.locator('.imp-recompensa__continuar').click({ force: true });
  await expect.poll(aberta).toBe(false);
}

export function estadoDoJogo(page) {
  return page.evaluate(() => document.getElementById('mg-cena').dataset.cena ?? 'jogando');
}

export async function lerSave(page) {
  return page.evaluate((chave) => JSON.parse(localStorage.getItem(chave) || 'null'), CHAVE_DO_SAVE);
}

export async function lerHud(page) {
  // Os números do HUD sobem contando. Espera a contagem chegar ao valor
  // gravado antes de ler, para não pegar um número do meio do caminho.
  await expect.poll(async () => {
    const save = await lerSave(page);
    if (!save) return true;
    return Number(await page.locator('#hud-coins').textContent()) === save.coins
      && Number(await page.locator('#hud-energy').textContent()) === save.energy;
  }, { timeout: 10_000 }).toBe(true);
  return {
    energia: Number(await page.locator('#hud-energy').textContent()),
    moedas: Number(await page.locator('#hud-coins').textContent()),
    missoes: await page.locator('#hud-progress-text').textContent()
  };
}
