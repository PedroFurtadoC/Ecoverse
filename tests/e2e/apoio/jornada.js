import { expect, abrirCardDaMissao, iniciarMissao } from './base.js';

const CLASSE = {
  1: 'Modulo1', 2: 'Modulo2', 3: 'Modulo3', 4: 'Modulo4',
  5: 'Modulo5', 6: 'Modulo6', 7: 'Modulo7', 8: 'Modulo8'
};

// Troca o código de um minigame por um jogo de mentira que termina sozinho
// com o resultado pedido. Serve para testar o que vem em volta da partida
// (energia, recompensa, conquistas, save) sem depender de jogar de verdade.
// A vitória de verdade em cada jogo tem teste próprio.
//
// `resultados` diz o desfecho de cada missão: 'perfeito', 'vitoria' ou
// 'derrota'. Missão fora da lista vence sem ser perfeita.
export async function jogosDeMentira(page, resultados = {}) {
  for (const [missao, classe] of Object.entries(CLASSE)) {
    const desfecho = resultados[missao] ?? 'vitoria';
    const corpo = `
      export const MANIFESTO = {};
      export class ${classe} {
        constructor(area, aoFim) { this.area = area; this.aoFim = aoFim; this.vivo = true; }
        montar() { this.area.innerHTML = '<p data-jogo-de-mentira="${missao}">Jogo de mentira ${missao}</p>'; }
        start() {
          setTimeout(() => {
            if (this.vivo) this.aoFim({ success: ${desfecho !== 'derrota'}, finalScore: 100, perfect: ${desfecho === 'perfeito'} });
          }, 50);
        }
        pause() {}
        resume() {}
        destroy() { this.vivo = false; }
      }`;
    // No build o arquivo se chama modulo1-<hash>.js; no servidor de
    // desenvolvimento, .../modulo1.js.
    await page.route(new RegExp(`/modulo${missao}(-[\\w-]+)?\\.js(\\?.*)?$`), (rota) => rota.fulfill({
      status: 200, contentType: 'text/javascript', body: corpo
    }));
  }
}

// Joga uma missão do card até o resultado. Com os jogos de mentira, a partida
// termina sozinha logo depois do "Jogar".
export async function jogarMissao(page, missao) {
  await abrirCardDaMissao(page, missao);
  await iniciarMissao(page);
  await expect(page.locator('#minigame-container')).not.toHaveClass(/active/);
  // A foto de missão concluída cobre a tela por alguns segundos; um toque a fecha.
  const foto = page.locator('.completion-overlay');
  if (await foto.count()) await foto.first().click({ force: true }).catch(() => {});
  await expect(foto).toHaveCount(0, { timeout: 6000 });
}

// Uma sessão inteira de foco com o relógio simulado. Precisa de
// page.clock.install() antes de abrir o site.
export async function fazerPomodoro(page) {
  const janela = page.locator('#modal-pomodoro');
  if (!(await janela.evaluate((el) => el.classList.contains('active')))) {
    // O botão do Pomodoro pulsa sem parar, e o Playwright nunca o considera parado.
    await page.locator('#btn-pomodoro').click({ force: true });
    await expect(janela).toHaveClass(/active/);
  }
  // Depois de um foco vem a pausa, que começa sozinha: pula e volta ao foco.
  if ((await page.locator('#pomo-phase').textContent()).includes('Pausa')) {
    await page.locator('#pomo-btn-skip').click({ force: true });
  }
  await expect(page.locator('#pomo-phase')).toContainText('Foco');
  await page.locator('#pomo-btn-start').click({ force: true });
  await page.clock.fastForward('25:00');
  await expect(page.locator('#pomo-phase')).toContainText('Pausa');
}

export async function fecharPomodoro(page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-pomodoro')).not.toHaveClass(/active/);
}

const COLETOR_DA_TRIAGEM = {
  Jornal: 'paper', Papelão: 'paper', 'Garrafa PET': 'plastic', 'Sacola plástica': 'plastic',
  Lata: 'metal', Prego: 'metal', 'Pote de vidro': 'glass', 'Casca de banana': 'organic',
  'Caroço de maçã': 'organic', 'Borra de café': 'organic', 'Casca de ovo': 'organic',
  Blíster: 'trash', Esponja: 'trash'
};

// Joga a triagem escondida de verdade, acertando os oito resíduos.
export async function jogarTriagemPerfeita(page) {
  await page.keyboard.type('eco');
  await page.locator('#mg-jogar').click();
  for (let rodada = 1; rodada <= 8; rodada++) {
    const nome = (await page.locator('#demo-item-name').textContent()).trim();
    expect(COLETOR_DA_TRIAGEM[nome], `resíduo sem coletor no teste: ${nome}`).toBeTruthy();
    await page.locator(`.demo-tri__bin[data-categoria="${COLETOR_DA_TRIAGEM[nome]}"]`).click();
    await expect(page.locator('#demo-score')).toHaveText(`${rodada}/8`);
    if (rodada < 8) await expect(page.locator('#demo-item-name')).not.toHaveText(nome);
  }
  await expect(page.locator('.demo-tri__result')).toContainText('Triagem perfeita!');
}
