import '../css/main.css';
import { GAME_CONFIG, MISSIONS, TIPS, ASSET_LIST, GLOBE_TEXTURE, GLOBE_TEXTURE_CREDIT, POMODORO_CONFIG, TEAM } from './config/data.js';
import { state, saveState, loadState, resetState, getLocalOwner, setLocalOwner, clearLocalOwner, applyCloudState, applySaveFromOtherTab, hasMeaningfulProgress, progressScore, toCloudSnapshot } from './store/state.js';
import { on, EVENTS } from './store/events.js';
import { Pomodoro } from './modules/pomodoro.js';
import { MiniGames } from './modules/minigames.js';
import { QuizODS } from './modules/quizzes.js';
import { AchievementSystem } from './modules/achievements.js';
import * as Auth from './services/auth.js';
import * as Sync from './services/sync.js';
import * as AuthUI from './modules/auth-ui.js';
import { escapeHtml } from './utils/html.js';
import { biomasQueAvancaram, retratoDoProgresso, ETAPAS } from './modules/impacto/etapas.js';
import { squadLigado } from './modules/squad/chave.js';
import { ajustarQualidade } from './modules/globo-qualidade.js';

// Modo de teste: `?dev=free` na URL libera as missões pra revisar o jogo:
// todas abertas, sem custo de energia, e nenhuma partida conta como concluída
// nem credita conquistas. Quizzes e Pomodoro continuam salvando normalmente.
// Ex.: http://localhost:3000/?dev=free
const DEV_FREE = new URLSearchParams(location.search).get('dev') === 'free';
if (DEV_FREE) console.info('[ecoverse] modo dev: missões liberadas; as partidas não contam como concluídas');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Refs do DOM
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const loadScreen     = $('#loading-screen');
const progressRing   = $('#progress-ring-fill');
const progressText   = $('#progress-text');
const RING_CIRCUMFERENCE = 326.73; // 2π × r(52)
const setProgress = (pct) => {
  if (progressRing) progressRing.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - pct / 100);
  if (progressText) progressText.textContent = pct + '%';
};
const tipEl          = $('#loading-tip');
const gameContainer  = $('#game-container');
const globeWrapper   = $('#globe-wrapper');
const particleCanvas = $('#particle-canvas');
const ctx            = particleCanvas ? particleCanvas.getContext('2d') : null;
const celebOverlay   = $('#celebration-overlay');

const hudEnergy       = $('#hud-energy');
const hudCoins        = $('#hud-coins');
const hudImpact       = $('#hud-impact');
const hudProgress     = $('#hud-progress-fill');
const hudProgressText = $('#hud-progress-text');

const missionTitle    = $('#mission-title');
const missionDesc     = $('#mission-desc');
const missionLocation = $('#mission-location');
const missionCost     = $('#mission-cost');
const missionReward   = $('#mission-reward');
const missionImpact   = $('#mission-impact');
const missionGame     = $('#mission-game');
const missionFigure   = $('#mission-figure');
const missionPhoto    = $('#mission-photo');
const missionCredit   = $('#mission-photo-credit');
const btnStartMission = $('#btn-start-mission');

const toastContainer = $('#toast-container');

let globe = null; // Globe.GL instance

// HUD animado (energia, moedas, impacto)
let displayEnergy = 0, displayCoins = 0, displayImpact = 0;
let hudAnimFrame = null;

function animateHUD() {
  let done = true;
  if (displayEnergy !== state.energy) { displayEnergy += Math.sign(state.energy - displayEnergy); done = false; }
  hudEnergy.textContent = displayEnergy;
  if (displayCoins !== state.coins) {
    const step = Math.max(1, Math.ceil(Math.abs(state.coins - displayCoins) / 10));
    displayCoins = displayCoins < state.coins ? Math.min(displayCoins + step, state.coins) : Math.max(displayCoins - step, state.coins);
    done = false;
  }
  hudCoins.textContent = displayCoins;
  const diff = state.impact - displayImpact;
  if (Math.abs(diff) > 0.02) { displayImpact += diff * 0.12; done = false; }
  else displayImpact = state.impact;
  hudImpact.textContent = pontosDeImpacto(displayImpact);
  const prog = state.completed.length;
  hudProgress.style.width = ((prog / MISSIONS.length) * 100) + '%';
  hudProgressText.textContent = `${prog}/${MISSIONS.length}`;
  atualizarChamadaDoPomodoro();
  hudAnimFrame = done ? null : requestAnimationFrame(animateHUD);
}

function updateHUD() { if (!hudAnimFrame) hudAnimFrame = requestAnimationFrame(animateHUD); }

// O impacto é um indicador do jogo, proporcional à dificuldade da missão.
// Não é medição de emissões, então não leva unidade.
function pontosDeImpacto(valor) {
  return Number(valor).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

// O botão do Pomodoro só chama atenção quando falta energia para a próxima
// missão. Pulsando o tempo todo, ele vira ruído.
function atualizarChamadaDoPomodoro() {
  const proxima = MISSIONS.find((m) => !state.completed.includes(m.id));
  $('#btn-pomodoro')?.classList.toggle('precisa-de-energia', Boolean(proxima) && state.energy < proxima.costEnergy);
}

function syncHUDImmediate() {
  displayEnergy = state.energy; displayCoins = state.coins; displayImpact = state.impact;
  hudEnergy.textContent = state.energy; hudCoins.textContent = state.coins;
  hudImpact.textContent = pontosDeImpacto(state.impact);
  hudProgress.style.width = ((state.completed.length / MISSIONS.length) * 100) + '%';
  hudProgressText.textContent = `${state.completed.length}/${MISSIONS.length}`;
  atualizarChamadaDoPomodoro();
}

function showToast(msg, type = 'info') {
  if (!toastContainer) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  toastContainer.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 450); }, 3200);
}

// Modais. Ao abrir, o foco entra na janela e o Tab circula só dentro dela;
// ao fechar, volta para o botão que a abriu. Sem isso, quem navega pelo
// teclado continuava atrás da janela.
const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
let focoAntesDoModal = null;

function focaveisDe(modal) {
  return [...modal.querySelectorAll(FOCAVEIS)].filter((el) => el.getClientRects().length > 0);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!document.querySelector('.modal-overlay.active')) focoAntesDoModal = document.activeElement;
  const jaAberta = el.classList.contains('active');
  el.classList.add('active');
  // Em tela baixa a janela rola. Sem voltar ao começo, ela reabria onde a
  // anterior tinha sido deixada, com o título e o botão de fechar fora da vista.
  if (!jaAberta) {
    for (const janela of el.querySelectorAll('.modal')) janela.scrollTop = 0;
  }
  requestAnimationFrame(() => focaveisDe(el)[0]?.focus({ preventScroll: true }));
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('active');
  devolverFoco();
}

// Só devolve quando não sobrou outra janela aberta: o menu fecha e abre a
// próxima em seguida, e o foco tem de ir para ela, não para o HUD.
function devolverFoco() {
  if (document.querySelector('.modal-overlay.active')) return;
  if (focoAntesDoModal?.isConnected) focoAntesDoModal.focus({ preventScroll: true });
  focoAntesDoModal = null;
}

document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('[data-close]');
  if (closeBtn) { closeModal(closeBtn.dataset.close); return; }
  if (e.target.classList.contains('modal-overlay') && e.target.classList.contains('active')) {
    e.target.classList.remove('active');
    devolverFoco();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const abertas = $$('.modal-overlay.active');
    if (!abertas.length) return;
    abertas.forEach((m) => m.classList.remove('active'));
    devolverFoco();
    return;
  }
  if (e.key !== 'Tab') return;
  const aberta = document.querySelector('.modal-overlay.active');
  if (!aberta) return;
  const itens = focaveisDe(aberta);
  if (!itens.length) return;
  const primeiro = itens[0];
  const ultimo = itens[itens.length - 1];
  const dentro = aberta.contains(document.activeElement);
  if (e.shiftKey && (!dentro || document.activeElement === primeiro)) {
    e.preventDefault();
    ultimo.focus();
  } else if (!e.shiftKey && (!dentro || document.activeElement === ultimo)) {
    e.preventDefault();
    primeiro.focus();
  }
});

// Easter egg: digitar "ECO" fora de um input abre um minigame escondido.
// Está disponível desde o primeiro boot: sem pré-requisito. O timer entre
// teclas é generoso pra cobrir digitação tranquila.
let eggSeq = '';
let eggResetTimer = null;
document.addEventListener('keydown', (e) => {
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (document.getElementById('minigame-container')?.classList.contains('active')) return;
  if (!/^[a-z]$/i.test(e.key)) return;

  eggSeq = (eggSeq + e.key.toLowerCase()).slice(-3);
  clearTimeout(eggResetTimer);
  eggResetTimer = setTimeout(() => { eggSeq = ''; }, 2000);

  if (eggSeq === 'eco') {
    eggSeq = '';
    openEasterEgg();
  }
});

// Trigger touch do easter egg: 3 cliques/toques rápidos no contador de missões.
// Cobre celular e tablet onde não há teclado físico.
let eggTapCount = 0;
let eggTapTimer = null;
const hudProgressEl = $('.hud-progress');
if (hudProgressEl) {
  hudProgressEl.style.cursor = 'pointer';
  hudProgressEl.addEventListener('click', () => {
    if (document.getElementById('minigame-container')?.classList.contains('active')) return;
    eggTapCount++;
    clearTimeout(eggTapTimer);
    eggTapTimer = setTimeout(() => { eggTapCount = 0; }, 800);
    if (eggTapCount >= 3) {
      eggTapCount = 0;
      openEasterEgg();
    }
  });
}

function openEasterEgg() {
  if (MiniGames.estaAberto()) return;
  // Fecha qualquer modal aberto pra não ficar empilhado por cima.
  $$('.modal-overlay.active').forEach((m) => m.classList.remove('active'));
  showToast('🥚 Easter egg encontrado! Triagem relâmpago.', 'success');
  MiniGames.open('egg_triagem', (success, perfect) => {
    if (!success) {
      showToast('Quase! Tente "ECO" de novo pra repetir.', 'info');
      return;
    }

    // Em dev mode, o easter egg roda só como teste, não credita conquista.
    if (DEV_FREE) {
      showToast('Easter egg testado em dev. Nada foi salvo.', 'success');
      return;
    }

    const primeiraVez = !state.eggCompleted;
    state.eggCompleted = true;

    // A triagem relâmpago é uma partida de triagem como as das missões, então
    // acertar os oito itens sem errar nenhum conta pras conquistas de
    // triagem. É também o caminho mais curto pra quem ficou perto de fechá-las.
    if (perfect) state.perfectMinigames++;

    persist();
    checkAchievements();

    // Quem desbloqueia a conquista já recebe o aviso pelo checkAchievements.
    // Aqui entra só o retorno das partidas seguintes, pra não avisar duas vezes.
    if (!primeiraVez) {
      showToast(perfect ? 'Triagem impecável de novo!' : 'Boa! Triagem relâmpago concluída.', 'success');
    }
  });
}

if ($('#btn-menu')) $('#btn-menu').addEventListener('click', () => openModal('modal-menu'));
if ($('#btn-donate')) $('#btn-donate').addEventListener('click', () => openModal('modal-donate'));
if ($('#btn-pomodoro')) $('#btn-pomodoro').addEventListener('click', () => openModal('modal-pomodoro'));
if ($('#btn-achievements')) $('#btn-achievements').addEventListener('click', () => {
  AchievementSystem.renderGallery();
  openModal('modal-achievements');
});
$$('.donate-option').forEach((btn) => {
  btn.addEventListener('click', () => {
    showToast('Obrigado pelo gesto! Esta versão é demonstrativa.', 'info');
    closeModal('modal-donate');
  });
});

// Atalho do Menu: itens com data-menu-action abrem outros modais ou
// disparam ações de conta. O timeout de 220ms acompanha a animação
// de fechamento do menu pra não cortar o frame.
$$('[data-menu-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.menuAction;
    // Privacy/terms podem ser abertos de dentro do próprio modal-auth
    // (links na checkbox de consentimento): nesses casos não há menu aberto.
    closeModal('modal-menu');
    const open = (id) => setTimeout(() => openModal(id), 220);
    if (action === 'missions')    setTimeout(() => openMissionsList(), 220);
    if (action === 'journey')     setTimeout(() => openJourney(), 220);
    if (action === 'biomes')      setTimeout(() => openBiomes(), 220);
    if (action === 'ecolab')      setTimeout(() => openEcoLab(), 220);
    if (action === 'squad')       setTimeout(() => openSquad(), 220);
    if (action === 'donate')      open('modal-donate');
    if (action === 'about')       setTimeout(() => { renderTeam(); renderCredits(); openModal('modal-about'); }, 220);
    if (action === 'auth')        open('modal-auth');
    if (action === 'leaderboard') setTimeout(() => AuthUI.openLeaderboard(), 220);
    if (action === 'privacy')     open('modal-privacy');
    if (action === 'terms')       open('modal-terms');
    if (action === 'signout')      AuthUI.signOut();
    if (action === 'export')       AuthUI.exportData();
    if (action === 'delete')       AuthUI.deleteAccount();
    if (action === 'edit-nickname') AuthUI.editNickname();
    if (action === 'sync-now')      syncNow();
  });
});

// Sincronização manual: puxa o que tem na nuvem, faz merge no local
// e empurra o snapshot mergeado de volta. Cobre o cenário de "quero
// ver agora o progresso que fiz em outro PC" sem depender do Realtime
// nem do visibilitychange. O reconcile usa silent: true porque dá
// um toast final unificado aqui no fim, evitando dupla notificação.
async function syncNow() {
  if (!Auth.getUser()) {
    showToast('Entre na sua conta pra sincronizar.', 'info');
    return;
  }
  try {
    await reconcileFromCloud({ silent: true });
    await Sync.pushNow();
    showToast('Sincronizado com a nuvem.', 'reward');
  } catch (err) {
    showToast('Não consegui sincronizar agora. Tente daqui a pouco.', 'info');
    console.warn('[main] sync now falhou:', err);
  }
}

// Inicializa a UI de auth depois que os listeners do menu já estão registrados.
AuthUI.init({
  showToast,
  openModal,
  closeModal,
  buildExportPayload: () => ({
    ...toCloudSnapshot(),
    last_saved_at: state.lastSavedAt ?? null
  }),
  resetLocalGame: () => resetLocalGame()
});

// Preenche o grid de devs do modal "Sobre". A primeira card é destacada
// como lead pra dar protagonismo a quem liderou tecnicamente o projeto.
// Links (github/linkedin/portfolio) só aparecem se preenchidos em data.js.
function renderTeam() {
  const grid = $('#about-team-grid');
  if (!grid) return;
  const safe = escapeHtml;
  const ICON = {
    github: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.05c-3.2.7-3.87-1.37-3.87-1.37-.52-1.34-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.74-1.55-2.56-.29-5.25-1.28-5.25-5.71 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.78 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.44-2.7 5.41-5.27 5.7.41.35.78 1.05.78 2.11v3.13c0 .31.21.67.79.55C20.21 21.38 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .78 0 1.73v20.54C0 23.22.79 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.73V1.73C24 .78 23.2 0 22.22 0z"/></svg>',
    portfolio: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 0a14.5 14.5 0 0 1 0 20m0-20a14.5 14.5 0 0 0 0 20M2 12h20"/></svg>'
  };

  const linkBtn = (kind, url, label) => url
    ? `<a class="team-card__link" href="${safe(url)}" target="_blank" rel="noopener" aria-label="${label}">${ICON[kind]}</a>`
    : '';

  // Sem foto cadastrada, o avatar vira as iniciais (primeiro e último nome).
  const avatar = (m) => {
    if (m.photo) return `<img class="team-card__avatar" src="${safe(m.photo)}" alt="Foto de ${safe(m.name)}" loading="lazy" />`;
    const parts = m.name.trim().split(/\s+/);
    const initials = (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
    return `<span class="team-card__avatar team-card__avatar--initials" aria-hidden="true">${safe(initials)}</span>`;
  };

  grid.innerHTML = TEAM.map((m, i) => `
    <article class="team-card${i === 0 ? ' team-card--lead' : ''}">
      ${avatar(m)}
      <div class="team-card__info">
        <h4 class="team-card__name">${safe(m.name)}</h4>
        <p class="team-card__role">${safe(m.role)}</p>
        <div class="team-card__links">
          ${linkBtn('github', m.github, `GitHub de ${safe(m.name)}`)}
          ${linkBtn('linkedin', m.linkedin, `LinkedIn de ${safe(m.name)}`)}
          ${linkBtn('portfolio', m.portfolio, `Portfólio de ${safe(m.name)}`)}
        </div>
      </div>
    </article>
  `).join('');
}

// Crédito de uma foto: o autor leva à página do arquivo e a licença ao texto
// dela. Domínio público não tem texto de licença, então fica sem o segundo
// link. Sem links, serve para o card de missão completa, que fecha no clique.
function photoCreditHtml(credit, { links = true, kind = 'Foto' } = {}) {
  if (!credit) return '';
  const safe = escapeHtml;
  const link = (url, text) => links && url
    ? `<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(text)}</a>`
    : safe(text);
  return `${kind}: ${link(credit.source, credit.author)} · ${link(credit.licenseUrl, credit.license)}`;
}

// Lista do modal "Sobre" com o crédito de cada foto e o da textura do globo.
// O rótulo é o lugar onde a foto foi feita, que nem sempre é o ponto exato da
// missão no globo.
function renderCredits() {
  const list = $('#about-credits-list');
  if (!list) return;
  const item = (label, html) => `<li><strong>${escapeHtml(label)}</strong> · ${html}</li>`;
  list.innerHTML = MISSIONS
    .filter((m) => m.photoCredit)
    .map((m) => item(m.photoCredit.place || m.location, photoCreditHtml(m.photoCredit)))
    .concat(item('Globo', photoCreditHtml(GLOBE_TEXTURE_CREDIT, { kind: 'Textura' })))
    .join('');
}
const btnQuiz = $('#btn-quiz-ods');
if (btnQuiz) btnQuiz.addEventListener('click', () => {
  QuizODS.open();
});

// Estado de cada nó da trilha (bloqueado, disponível, completo)
function getNodeState(mission) {
  if (state.completed.includes(mission.id)) return 'complete';
  if (DEV_FREE) return 'available';
  if (mission.prereqId === null || state.completed.includes(mission.prereqId)) return 'available';
  return 'locked';
}

// Com um minigame na tela o globo fica escondido atrás dele: parar o desenho
// devolve CPU e placa de vídeo para o jogo.
MiniGames.configurar({
  aoAbrir: () => globe?.pauseAnimation(),
  aoFechar: () => globe?.resumeAnimation()
});

// Setup do globo (Globe.GL + Three.js)
// Pré-carrega o módulo Globe.GL em paralelo com a tela de carregamento.
const globePromise = import('globe.gl');

// comTextura diz se a textura chegou na pré-carga. O three-globe só mostra o
// globo e os marcadores depois que ela carrega; se ela falhou, esperar seria
// deixar a tela vazia para sempre. Nesse caso o globo abre liso, com as
// missões no lugar, e a textura entra se uma nova tentativa der certo.
async function initGlobe({ comTextura = true } = {}) {
  const width = window.innerWidth;
  const height = window.innerHeight;

  const { default: Globe } = await globePromise;

  let avisarPronto;
  const pronto = new Promise((resolve) => { avisarPronto = resolve; });

  // O globo entra crescendo e girando; quem pediu movimento reduzido o
  // recebe já no lugar.
  globe = new Globe(globeWrapper, { waitForGlobeReady: comTextura, animateIn: !prefersReducedMotion.matches })
    .onGlobeReady(avisarPronto)
    .globeImageUrl(GLOBE_TEXTURE)
    .showAtmosphere(true)
    .atmosphereColor('#4dd0e1')
    .atmosphereAltitude(0.18)
    .width(width)
    .height(height)
    // HTML markers for missions
    .htmlElementsData(getMissionMarkers())
    .htmlLat('lat')
    .htmlLng('lng')
    .htmlAltitude(0.025)
    .htmlElement(d => {
      const st = getNodeState(d.mission);
      const el = document.createElement('div');
      el.className = `globe-marker ${st}`;
      el.innerHTML = `
        <div class="gm-pin">
          <div class="gm-icon">${d.mission.id}</div>
        </div>
        <div class="gm-label">${d.mission.title}</div>
        <div class="gm-location">${d.mission.location}</div>
      `;

      if (st === 'available') el.classList.add('gm-pulse');
      el.style.cursor = st === 'locked' ? 'not-allowed' : 'pointer';
      const activate = (e) => {
        e.stopPropagation();
        if (st === 'locked') {
          showToast('Complete a missão anterior para desbloquear!', 'info');
          return;
        }
        flyToMission(d.mission);
        setTimeout(() => openMissionCard(d.mission), 1200);
      };
      el.addEventListener('click', activate);
      // Marcador alcançável pelo Tab enquanto estiver na face visível do globo.
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `Missão ${d.mission.id}, ${d.mission.title}, ${d.mission.location}${st === 'locked' ? ', bloqueada' : ''}`);
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        activate(e);
      });

      return el;
    });

  // O globo balança devagar em torno do lugar para onde o jogo apontou a
  // câmera, em vez de girar sem parar. Girando, o marcador da missão saía da
  // tela em poucos segundos, e no celular o nome dele aparecia cortado na
  // borda. Quem pediu movimento reduzido fica com o globo parado.
  globe.controls().autoRotate = !prefersReducedMotion.matches;
  globe.controls().autoRotateSpeed = VELOCIDADE_DO_BALANCO;
  // Quem arrasta o globo assume o controle: ele fica onde a pessoa deixou.
  globe.controls().addEventListener('start', () => {
    centroDoBalanco = null;
    clearTimeout(resumeRotateTimer);
    globe.controls().autoRotate = false;
  });
  setInterval(balancarGlobo, 300);
  globe.controls().enableDamping = true;
  globe.controls().dampingFactor = 0.1;

  // Offset visual do canvas pra dar respiro ao HUD fixo no topo.
  const renderer = globe.renderer();
  if (renderer && renderer.domElement) {
    renderer.domElement.style.marginTop = 'calc(env(safe-area-inset-top, 0px) + clamp(1rem, 4vh, 2rem))';
  }

  ajustarQualidade(globe, { podeMedir: () => !document.hidden && !MiniGames.estaAberto() });

  mirarNaMissaoDaVez();

  globe
    .arcsData(buildArcData())
    .arcColor('color')
    .arcStroke('stroke')
    .arcDashLength('dashLen')
    .arcDashGap('dashGap')
    .arcDashAnimateTime(prefersReducedMotion.matches ? 0 : 3000);

  // Plota as árvores já plantadas como pontos no globo
  renderPlantedTreesOnGlobe();

  window.addEventListener('resize', () => {
    globe.width(window.innerWidth).height(window.innerHeight);
    if (particleCanvas && ctx) resizeCanvas();
  });

  // Quem chamou só segue com o globo já na tela. O prazo é para a abertura
  // não ficar presa se a textura demorar a ser lida.
  if (comTextura) await Promise.race([pronto, delay(3000)]);
}

function getMissionMarkers() {
  return MISSIONS.map(m => ({
    lat: m.lat,
    lng: m.lng,
    mission: m
  }));
}

// Arcos entre missões consecutivas: dourado quando as duas estão feitas,
// verde para a próxima disponível, apagado para o resto.
function buildArcData() {
  const arcData = [];
  for (let i = 1; i < MISSIONS.length; i++) {
    const from = MISSIONS[i - 1];
    const to = MISSIONS[i];
    const bothDone = state.completed.includes(from.id) && state.completed.includes(to.id);
    const nextAvail = state.completed.includes(from.id) && !state.completed.includes(to.id);
    arcData.push({
      startLat: from.lat, startLng: from.lng,
      endLat: to.lat, endLng: to.lng,
      color: bothDone ? ['#F1C40F', '#2ECC71'] : nextAvail ? ['#2ECC71', '#26C6DA'] : ['rgba(255,255,255,0.15)', 'rgba(255,255,255,0.05)'],
      stroke: bothDone ? 1.2 : nextAvail ? 0.8 : 0.4,
      dashGap: bothDone ? 0 : 2,
      dashLen: bothDone ? 0 : 4
    });
  }
  return arcData;
}

function refreshGlobeMarkers() {
  if (!globe) return;
  globe.htmlElementsData(getMissionMarkers());
  globe.arcsData(buildArcData());
  renderPlantedTreesOnGlobe();
}

// Um único timer de retomada: cliques seguidos em marcadores não empilham
// retomadas, e quem pediu movimento reduzido não tem a rotação religada.
let resumeRotateTimer = null;
function flyToMission(mission) {
  if (!globe) return;
  globe.controls().autoRotate = false;
  globe.pointOfView({ lat: mission.lat, lng: mission.lng, altitude: 1.8 }, 1000);
  clearTimeout(resumeRotateTimer);
  if (prefersReducedMotion.matches) return;
  resumeRotateTimer = setTimeout(() => {
    centroDoBalanco = mission.lng;
    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = VELOCIDADE_DO_BALANCO;
  }, 5000);
}

// A câmera abre virada para a missão que dá para jogar, e o balanço fica
// preso nela.
function mirarNaMissaoDaVez() {
  if (!globe) return;
  const daVez = MISSIONS.find((m) => getNodeState(m) === 'available');
  if (daVez) {
    globe.pointOfView({ lat: daVez.lat, lng: daVez.lng, altitude: 2.2 }, 0);
    centroDoBalanco = daVez.lng;
  } else {
    // Com tudo concluído não há missão para manter à vista: o globo gira livre.
    globe.pointOfView({ lat: -3.4653, lng: -62.2159, altitude: 2.2 }, 0);
    centroDoBalanco = null;
  }
}

// Longitude em torno da qual o globo balança; null deixa girar livre.
let centroDoBalanco = null;
const VELOCIDADE_DO_BALANCO = 0.2;
const ABERTURA_DO_BALANCO = 12;

// Quando a câmera se afasta do centro mais do que a abertura, o giro inverte.
// Velocidade positiva leva a câmera para oeste, então o sinal acompanha o
// lado para onde ela escapou.
function balancarGlobo() {
  if (!globe || centroDoBalanco === null) return;
  const controles = globe.controls();
  if (!controles.autoRotate) return;
  const desvio = ((globe.pointOfView().lng - centroDoBalanco + 540) % 360) - 180;
  if (Math.abs(desvio) > ABERTURA_DO_BALANCO) controles.autoRotateSpeed = Math.sign(desvio) * VELOCIDADE_DO_BALANCO;
}

// Árvores plantadas no globo (pontos verdes acumulados a cada missão)
function renderPlantedTreesOnGlobe() {
  if (!globe) return;
  const treePoints = state.plantedTrees.map(t => ({
    lat: t.lat, lng: t.lng, size: 0.3, color: t.color || '#2ECC71'
  }));
  globe
    .pointsData(treePoints)
    .pointLat('lat')
    .pointLng('lng')
    .pointRadius('size')
    .pointColor('color')
    .pointAltitude(0.01);
}

function plantTree(nearLat, nearLng, count) {
  count = count || 1;
  const colors = ['#2ECC71', '#27AE60', '#1ABC9C', '#16A085', '#4CAF50'];
  for (let i = 0; i < count; i++) {
    const tree = {
      lat: nearLat + (Math.random() - 0.5) * 5,
      lng: nearLng + (Math.random() - 0.5) * 5,
      color: colors[Math.floor(Math.random() * colors.length)]
    };
    state.plantedTrees.push(tree);
  }
  persist();
  renderPlantedTreesOnGlobe();
}

// Lista de missões. O globo só mostra os marcadores da face visível, então
// quem navega pelo teclado ou com leitor de tela não alcançava as missões do
// outro lado. Aqui as oito ficam sempre à mão, cada uma com a sua situação.
const SITUACAO_DA_MISSAO = { complete: 'Concluída', available: 'Disponível', locked: 'Bloqueada' };

function openMissionsList() {
  const lista = $('#missions-list');
  if (!lista) return;
  lista.replaceChildren(...MISSIONS.map((mission) => {
    const situacao = getNodeState(mission);
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = `missions-list__item missions-list__item--${situacao}`;
    botao.dataset.mission = String(mission.id);
    // Bloqueada continua focável, para o leitor de tela dizer por que não abre.
    if (situacao === 'locked') botao.setAttribute('aria-disabled', 'true');

    const numero = document.createElement('span');
    numero.className = 'missions-list__numero';
    numero.textContent = String(mission.id);
    const texto = document.createElement('span');
    texto.className = 'missions-list__texto';
    const titulo = document.createElement('strong');
    titulo.textContent = mission.title;
    const lugar = document.createElement('span');
    lugar.textContent = mission.location;
    texto.append(titulo, lugar);
    const selo = document.createElement('span');
    selo.className = 'missions-list__situacao';
    selo.textContent = SITUACAO_DA_MISSAO[situacao];
    botao.append(numero, texto, selo);

    botao.addEventListener('click', () => {
      if (situacao === 'locked') {
        showToast('Complete a missão anterior para desbloquear!', 'info');
        return;
      }
      closeModal('modal-missions');
      flyToMission(mission);
      setTimeout(() => openMissionCard(mission), 250);
    });
    const li = document.createElement('li');
    li.append(botao);
    return li;
  }));
  openModal('modal-missions');
}

// Ecoverse Impact. O painel e as cenas ficam num pacote à parte, baixado
// só quando alguém abre o painel ou conclui uma missão.
const carregarImpacto = () => import('./modules/impacto/painel.js');

async function openBiomes() {
  const lista = $('#biomes-list');
  if (!lista) return;
  const { preencherPainel } = await carregarImpacto();
  preencherPainel(lista, state, {
    aoIrParaMissao: (mission) => {
      closeModal('modal-biomes');
      flyToMission(mission);
      setTimeout(() => openMissionCard(mission), 250);
    },
    aoAbrirQuizzes: () => {
      closeModal('modal-biomes');
      QuizODS.open();
    }
  });
  openModal('modal-biomes');
}

$('#btn-impact')?.addEventListener('click', () => openBiomes());

// "Minha jornada": lê o progresso que já existe e mostra título, trilhas e
// o que cada missão ensinou. Os botões levam para onde falta fazer algo.
async function openJourney() {
  const corpo = $('#journey-body');
  if (!corpo) return;
  const { preencherJornada } = await import('./modules/jornada/painel.js');
  const destinos = {
    missoes: () => openMissionsList(),
    quizzes: () => QuizODS.open(),
    ecolab: () => openEcoLab(),
    estudar: () => $('#btn-pomodoro')?.click()
  };
  preencherJornada(corpo, state, {
    aoIr: (onde) => {
      closeModal('modal-journey');
      setTimeout(() => destinos[onde]?.(), 220);
    }
  });
  openModal('modal-journey');
}

// EcoSquad: protótipo, desligado por padrão. Sem a chave, o item do menu
// continua escondido e o pacote do protótipo nem é baixado.
if (squadLigado()) $('#menu-squad')?.removeAttribute('hidden');

async function openSquad() {
  const corpo = $('#squad-corpo');
  if (!corpo || !squadLigado()) return;
  const { abrirPainel } = await import('./modules/squad/painel.js');
  abrirPainel(corpo, { estado: state });
  openModal('modal-squad');
}

// EcoLab. O painel, o catálogo e os experimentos ficam em pacotes à parte,
// baixados só quando alguém abre o laboratório.
async function openEcoLab() {
  const lista = $('#ecolab-list');
  if (!lista) return;
  const { preencherPainel } = await import('./modules/ecolab/painel.js');
  preencherPainel(lista, state.ecolab, { aoAbrir: abrirExperimento });
  openModal('modal-ecolab');
}

// O experimento abre pelo mesmo shell dos minigames. Não cobra energia nem
// paga moedas: no fim, só as estrelas são guardadas, e o painel reabre.
function abrirExperimento(experimento) {
  if (MiniGames.estaAberto()) return;
  closeModal('modal-ecolab');
  MiniGames.open(`ecolab_${experimento.id}`, async (success, _perfect, { pontos }) => {
    if (success) {
      const { registrarEstrelas } = await import('./modules/ecolab/progresso.js');
      // Só o save local: a nuvem não guarda o EcoLab.
      if (registrarEstrelas(state.ecolab, experimento.id, pontos)) saveState();
    }
    openEcoLab();
  });
}

// Retrato do progresso na última conferência. Quando um quiz faz um bioma
// mudar de etapa, o jogador fica sabendo na hora.
let retratoDosBiomas = null;

function conferirBiomas({ avisar = true } = {}) {
  const agora = retratoDoProgresso(state);
  if (avisar && retratoDosBiomas) {
    for (const { missao, para } of biomasQueAvancaram(retratoDosBiomas, agora)) {
      showToast(`🌿 ${missao.location}: ${ETAPAS[para].nome.toLowerCase()}. Veja em Biomas.`, 'success');
    }
  }
  retratoDosBiomas = agora;
}

// Card da missão (modal que abre ao clicar num marcador)
function openMissionCard(mission) {
  state.currentMission = mission;
  const isReplay = state.completed.includes(mission.id);
  // Em dev, qualquer jogada é "treino": não cobra energia nem credita progresso.
  const isPractice = isReplay || DEV_FREE;

  missionTitle.textContent = mission.title;
  missionDesc.textContent = mission.desc;
  if (missionLocation) missionLocation.textContent = `📍 ${mission.location}`;

  if (isPractice) {
    missionCost.textContent = DEV_FREE && !isReplay ? 'Grátis (modo dev)' : 'Grátis (já completada)';
    missionReward.textContent = 'Sem nova recompensa';
    missionImpact.textContent = 'Modo treino';
  } else {
    missionCost.textContent = `-${mission.costEnergy} energia`;
    missionReward.textContent = `+${mission.rewardCoins} moedas`;
    missionImpact.textContent = `+${pontosDeImpacto(mission.impactCO2)} de impacto`;
  }

  if (missionPhoto && mission.photo) {
    missionPhoto.src = mission.photo;
    missionPhoto.alt = mission.photoAlt || `Foto de ${mission.location}`;
    missionPhoto.style.objectPosition = mission.photoPosition || '';
    if (missionCredit) missionCredit.innerHTML = photoCreditHtml(mission.photoCredit);
    if (missionFigure) missionFigure.style.display = '';
  }

  if (mission.minigame && missionGame) {
    missionGame.textContent = `🎮 Mini-game disponível`;
    missionGame.style.display = '';
  }

  const podeIniciar = isPractice || state.energy >= mission.costEnergy;
  // Adianta o download do jogo enquanto a pessoa lê o card.
  if (podeIniciar && mission.minigame) MiniGames.precarregar(mission.minigame);
  btnStartMission.disabled = !podeIniciar;
  btnStartMission.textContent = isReplay
    ? 'Jogar novamente'
    : (DEV_FREE ? 'Testar missão' : (podeIniciar ? 'Iniciar Missão' : 'Energia insuficiente'));
  openModal('modal-mission');
}

// Botão "Iniciar missão" / "Jogar novamente"
if (btnStartMission) {
  btnStartMission.addEventListener('click', () => {
    // Clique duplo: a primeira partida já abriu, e a energia não é cobrada de novo.
    if (!state.currentMission || MiniGames.estaAberto()) return;
    const m = state.currentMission;
    const isReplay = state.completed.includes(m.id);
    const isPractice = isReplay || DEV_FREE;
    const willCharge = !isPractice;

    if (willCharge && state.energy < m.costEnergy) {
      showToast('Energia insuficiente! Use o Pomodoro.', 'info');
      return;
    }
    if (willCharge) state.energy -= m.costEnergy;
    updateHUD();
    closeModal('modal-mission');
    // O cartão de recompensa é baixado durante a partida, para aparecer na
    // hora em que a missão for concluída.
    if (!isPractice) carregarImpacto().catch(() => {});

    if (m.minigame) {
      MiniGames.open(m.minigame, (success, perfect) => {
        // A missão pode ter sido concluída enquanto a partida rolava, em outra
        // aba ou em outro aparelho. Aí esta partida vale como revisita e a
        // recompensa não é paga de novo. A energia segue a do save que chegou,
        // sem devolução: devolver aqui deixaria abrir várias abas para ganhar
        // energia.
        const concluidaNoCaminho = willCharge && state.completed.includes(m.id);
        if (isPractice || concluidaNoCaminho) {
          // Treino (replay ou dev mode): nada de moeda, impacto ou missão nova.
          if (success) {
            // Desempenho perfeito é a única coisa que conta na revisita, porque
            // mede habilidade e não rende recompensa: moedas e impacto seguem
            // bloqueados, então repetir a missão mais fácil não vira fonte de
            // moeda. Sem isso, quem zerasse as 8 missões sem nenhuma partida
            // perfeita ficava trancado fora das conquistas de triagem pra
            // sempre, sem caminho de volta.
            if (perfect && !DEV_FREE) creditaPartidaPerfeita();
            const msg = DEV_FREE && !isReplay
              ? 'Teste concluído. Nada foi salvo.'
              : (perfect ? 'Mandou bem! Nenhuma vida perdida.' : 'Missão revisitada. Boa prática!');
            showToast(msg, 'success');
          }
          return;
        }
        if (success) {
          completeMission(m, perfect);
        } else {
          if (willCharge) state.energy += m.costEnergy;
          updateHUD(); persist();
          showToast('Missão falhou. Energia devolvida. Tente novamente!', 'info');
        }
      });
    } else if (!isPractice) {
      completeMission(m, false);
    }
  });
}

// Contador de partidas perfeitas. Vive separado de completeMission porque
// também é alimentado por revisitas, que não creditam mais nada.
function creditaPartidaPerfeita() {
  state.perfectMinigames++;
  persist();
  checkAchievements();
}

function completeMission(mission, perfect) {
  // Uma missão só paga uma vez, não importa por onde a chamada chegue.
  if (state.completed.includes(mission.id)) return;
  const antes = retratoDoProgresso(state);
  state.coins += mission.rewardCoins;
  state.impact += mission.impactCO2;
  state.completed.push(mission.id);
  if (perfect) state.perfectMinigames++;
  const treeCount = perfect ? 3 : 2;
  plantTree(mission.lat, mission.lng, treeCount);
  persist(); updateHUD(); celebrate();

  refreshGlobeMarkers();
  checkAchievements();
  showMissionReward(mission, antes, treeCount);
}

// Cartão de missão concluída: o que foi ganho, o que mudou no bioma e o
// próximo passo. Quando ele fecha, o globo vai até a próxima missão.
async function showMissionReward(mission, antes, treeCount) {
  const depois = retratoDoProgresso(state);
  const avancos = biomasQueAvancaram(antes, depois);
  // O aviso por toast é para o que muda fora deste cartão.
  conferirBiomas({ avisar: false });
  // Marca de que a recompensa está a caminho ou na tela, enquanto o pacote
  // do cartão ainda baixa.
  document.documentElement.dataset.recompensa = 'aberta';
  const seguir = () => {
    delete document.documentElement.dataset.recompensa;
    const next = MISSIONS.find(m => getNodeState(m) === 'available');
    if (next) flyToMission(next);
  };
  try {
    const { mostrarRecompensa } = await carregarImpacto();
    mostrarRecompensa({
      missao: mission,
      estadoAntes: antes,
      estadoDepois: depois,
      ganhos: [
        `+${mission.rewardCoins} moedas`,
        `+${pontosDeImpacto(mission.impactCO2)} de impacto`,
        `+${treeCount} árvores no globo`
      ],
      emEquilibrio: avancos.filter((b) => b.para === 3).length,
      aoFechar: seguir
    });
  } catch (erro) {
    // Sem rede para baixar o cartão, a recompensa já foi creditada: o aviso
    // curto garante que o jogador saiba disso.
    console.error('[impacto] cartão de recompensa não abriu', erro);
    showToast(`Missão "${mission.title}" concluída! +${mission.rewardCoins} moedas`, 'success');
    seguir();
  }
}

function addReward(energy, coins) {
  state.energy += energy;
  state.coins += coins;
  persist(); updateHUD();
  // Moeda de quiz também pode fechar uma conquista.
  checkAchievements();
}

// Centraliza saveState + sync na nuvem. Antes vários caminhos chamavam
// só saveState() e o Supabase ficava sem receber o progresso (missão
// concluída, conquistas, árvores plantadas). Sempre que mutamos state,
// passamos por aqui: debounce de 2s no Sync agrupa as mutações.
function persist() {
  saveState();
  Sync.scheduleSync();
}

function onPomodoroComplete(streak) {
  state.pomodorosCompleted++;
  if (streak > state.bestStreak) state.bestStreak = streak;
  persist(); checkAchievements();
  const biome = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
  plantTree(biome.lat, biome.lng, 1);
  showToast('🌳 Uma nova árvore foi plantada no planeta!', 'success');
}

function checkAchievements() {
  const newUnlocks = AchievementSystem.check(state);
  newUnlocks.forEach((a) => {
    if (!state.achievements.includes(a.id)) state.achievements.push(a.id);
    AchievementSystem.showUnlockNotification(a);
  });
  if (newUnlocks.length > 0) persist();
}

on(EVENTS.REWARD, ({ energy = 0, coins = 0 }) => addReward(energy, coins));
on(EVENTS.TOAST, ({ message, type = 'info' }) => showToast(message, type));
on(EVENTS.POMODORO_COMPLETE, ({ streak, taskName }) => {
  onPomodoroComplete(streak);
  Sync.recordPomodoro({ durationSeconds: POMODORO_CONFIG.workDuration, taskName });
});
on(EVENTS.ACHIEVEMENT_CHECK, () => checkAchievements());

// Animação de confete ao completar missão
const celebParticles = [];
function celebrate() {
  if (!celebOverlay) return;
  celebOverlay.classList.add('active');
  setTimeout(() => celebOverlay.classList.remove('active'), 800);
  if (prefersReducedMotion.matches) return;
  for (let i = 0; i < 24; i++) {
    celebParticles.push({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 250,
      y: window.innerHeight / 2 + (Math.random() - 0.5) * 120,
      vx: (Math.random() - 0.5) * 7, vy: -2.5 - Math.random() * 5,
      size: 3 + Math.random() * 6,
      color: ['#F1C40F','#2ECC71','#FFD700','#26C6DA','#FF9E3D','#E91E63'][Math.floor(Math.random()*6)],
      life: 1.0, decay: 0.01 + Math.random() * 0.008
    });
  }
  startParticleLoop();
}

// Canvas do confete, por cima do globo
function resizeCanvas() {
  if (!particleCanvas || !ctx) return;
  particleCanvas.width = window.innerWidth;
  particleCanvas.height = window.innerHeight;
}

// O laço só existe enquanto há confete na tela. Antes ele rodava a 60 fps
// desde o boot, limpando o canvas em tela cheia a cada frame mesmo vazio.
let particleFrame = null;
function startParticleLoop() {
  if (!ctx || particleFrame !== null) return;
  particleFrame = requestAnimationFrame(particleLoop);
}

function particleLoop() {
  renderParticles();
  particleFrame = celebParticles.length > 0 ? requestAnimationFrame(particleLoop) : null;
}

function renderParticles() {
  if (!ctx) return;
  ctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
  for (let i = celebParticles.length - 1; i >= 0; i--) {
    const p = celebParticles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.08; p.life -= p.decay;
    if (p.life <= 0) { celebParticles.splice(i, 1); continue; }
    ctx.save(); ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
}

// Tela de loading (anel SVG + tip educativa)
let tipInterval = null, tipIndex = 0;
function showTip() {
  if (!tipEl) return;
  tipEl.textContent = TIPS[tipIndex % TIPS.length];
  tipEl.style.animation = 'none'; void tipEl.offsetWidth;
  tipEl.style.animation = 'tipFade 2.5s ease-in-out'; tipIndex++;
}

// Abertura. As imagens, o código do globo e a conferência da conta andam ao
// mesmo tempo, e a tela de carregamento só sai com o globo já desenhado.
// Antes ela saía quando as imagens chegavam, e em rede lenta a pessoa ficava
// alguns segundos olhando o fundo vazio.
async function abrir() {
  showTip(); tipInterval = setInterval(showTip, 2500);

  // O anel conta o que de fato falta: cada imagem, o código do globo, a
  // conta conferida e o globo montado.
  const total = ASSET_LIST.length + 3;
  let feitos = 0;
  let texturaChegou = true;
  const passo = () => { feitos++; setProgress(Math.min(99, Math.round((feitos / total) * 100))); };

  // Pré-carga via Image(): entra no cache HTTP normal e os <img> reusam sem
  // refetch. Entradas que vêm como objeto trazem o modo de CORS junto, para
  // a chave de cache bater com a de quem vai consumir o arquivo depois.
  const imagens = Promise.all(ASSET_LIST.map((item) => new Promise((resolve) => {
    const { url, crossOrigin } = typeof item === 'string' ? { url: item } : item;
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => { passo(); resolve(); };
    img.onerror = () => {
      if (url === GLOBE_TEXTURE) texturaChegou = false;
      passo(); resolve();
    };
    img.src = url;
  })));
  globePromise.then(passo, () => {});

  prepararJogo();
  const conta = conferirConta().then(passo);

  await imagens;
  let globoNoAr = true;
  try {
    await initGlobe({ comTextura: texturaChegou });
  } catch (erro) {
    // Sem WebGL, ou com o código do globo barrado pela rede, o jogo abre
    // assim mesmo: a lista de missões do menu alcança as oito.
    globoNoAr = false;
    console.warn('[main] o globo não abriu:', erro);
  }
  passo();
  await conta;
  // A conta pode ter trazido progresso depois de o globo montar: os
  // marcadores e a câmera acompanham, para abrir na missão certa.
  refreshGlobeMarkers();
  mirarNaMissaoDaVez();
  syncHUDImmediate();

  // Dois quadros garantem o globo desenhado antes de a cortina subir. O
  // prazo cobre a aba em segundo plano, onde os quadros não vêm.
  await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), delay(600)]);

  clearInterval(tipInterval);
  setProgress(100);
  if (tipEl) {
    tipEl.style.animation = 'none'; tipEl.textContent = '';
    const completeEl = document.createElement('span');
    completeEl.className = 'loading-complete-text'; completeEl.textContent = 'Pronto';
    tipEl.parentElement.appendChild(completeEl);
  }
  await delay(350);
  if (loadScreen) loadScreen.classList.add('fade-out');
  if (gameContainer) gameContainer.classList.add('visible');
  await delay(500);
  if (loadScreen) loadScreen.style.display = 'none';
  if (!globoNoAr) showToast('O globo não abriu neste aparelho. As missões estão no menu, em Missões.', 'info');
}

// Roda o merge nuvem ↔ local. Centraliza a lógica usada em três momentos:
// 1) boot (conferirConta, quando o user está logado)
// 2) aba voltando ao foco (visibilitychange)
// 3) push em tempo real do Supabase Realtime
//
// applyCloudState faz o merge inteligente (UNION pra arrays, MAX pra
// contadores, lado-mais-avançado pra energia). Sempre retorna true se
// algum campo mudou: aí atualizamos HUD, globo e damos feedback.
async function reconcileFromCloud({ silent = false } = {}) {
  const user = Auth.getUser();
  if (!user) return;

  // Se o save deste navegador é de outra conta (alguém saiu e outra pessoa
  // entrou), o jogo começa do zero em vez de misturar o progresso das duas.
  const owner = getLocalOwner();
  let startedFresh = Boolean(owner) && owner !== user.id;
  if (startedFresh) resetState();

  const cloudState = await Sync.pullState();

  // Save sem dono é de quem jogou sem entrar numa conta, e pode ser de outra
  // pessoa que usou este navegador. Só entra na conta se quem logou confirmar.
  // Quando a conta já tem tanto quanto ele, não há o que perguntar.
  if (!owner && hasMeaningfulProgress(state) && progressScore(cloudState) < progressScore(state)) {
    const join = window.confirm(
      `Este navegador tem progresso que não está em nenhuma conta: ${state.completed.length} missões e ${state.coins} moedas.\n\n` +
      'Quer juntar esse progresso à sua conta?\n\nOK junta. Cancelar descarta e fica só com o que já é da sua conta.'
    );
    if (!join) {
      resetState();
      startedFresh = true;
    }
  }
  setLocalOwner(user.id);

  if (!cloudState) {
    if (startedFresh) refreshProgressView();
    // Sem linha na nuvem ainda: manda o local pra cima.
    if (hasMeaningfulProgress(state)) Sync.scheduleSync();
    return;
  }

  const changed = applyCloudState(cloudState) || startedFresh;
  if (!changed) {
    // Já estamos em dia. Se o local tem MAIS que a nuvem, sobe (caso
    // típico: usuário jogou anônimo, depois logou, local "vence" e
    // precisa subir o progresso novo).
    if (hasMeaningfulProgress(state)) Sync.scheduleSync();
    return;
  }

  refreshProgressView();
  if (!silent && !startedFresh) {
    showToast('Progresso sincronizado de outro dispositivo', 'reward');
  }
  // Depois de adotar a nuvem, sobe o snapshot mergeado pra alinhar
  // os dois lados (em caso de UNION: o lado que tinha menos agora tem
  // mais: precisa empurrar).
  Sync.scheduleSync();
}

// Redesenha HUD, conquistas e globo depois que o state mudou por fora do
// jogo (nuvem ou troca de conta).
function refreshProgressView() {
  AchievementSystem.init(state.achievements);
  saveState();
  syncHUDImmediate();
  refreshGlobeMarkers();
  // O progresso que chegou de fora pode ter fechado uma conquista.
  checkAchievements();
  // O que veio de outro aparelho não é novidade deste: sem aviso de bioma.
  conferirBiomas({ avisar: false });
}

// Outra aba deste navegador gravou o save: junta em vez de sobrescrever.
window.addEventListener('storage', (e) => {
  if (e.key !== GAME_CONFIG.storageKey || !e.newValue) return;
  if (applySaveFromOtherTab(e.newValue)) refreshProgressView();
});

// Deixa o navegador como numa primeira visita e sem dono, para a próxima
// pessoa que usar o aparelho. Só é chamado depois de sair da conta com o
// progresso já salvo na nuvem.
function resetLocalGame() {
  resetState();
  clearLocalOwner();
  refreshProgressView();
}

// Marca quando o boot terminou a primeira reconciliação. Antes disso,
// o onAuthChange ignora o notify inicial do Auth.init, quem trata é
// o authBoot.then logo abaixo. Sem isso, reconcileFromCloud roda 2x no
// boot (uma via listener, outra via .then): idempotente, mas desperdício.
let bootSyncReady = false;

// O que não depende de rede: o save deste navegador e os sistemas do jogo.
function prepararJogo() {
  loadState();
  AchievementSystem.init(state.achievements);
  QuizODS.init({ onChange: () => { persist(); conferirBiomas(); } });
  conferirBiomas({ avisar: false });
  Pomodoro.init();
  syncHUDImmediate();
  resizeCanvas();
  // Save antigo pode ter progresso que já vale uma conquista ainda não dada.
  checkAchievements();
}

// Confere a conta e junta o progresso da nuvem antes de o jogo aparecer, para
// o globo não abrir com dado antigo. O prazo de 4 s garante que rede ruim
// não segura a abertura: se ele vencer, o jogo sobe com o save local e a
// conferência continua por trás (a volta do foco e o tempo real cobrem depois).
function conferirConta() {
  const authBoot = Auth.init()
    .then(async (user) => {
      if (!user) return;
      await reconcileFromCloud({ silent: true });
      // Inscreve em Realtime pra receber atualizações de outros devices
      // sem precisar de refresh ou foco da aba.
      Sync.subscribeProgress(handleRealtimeProgress);
    })
    .catch((err) => console.warn('[main] boot auth falhou:', err))
    .finally(() => { bootSyncReady = true; });

  return Promise.race([authBoot, delay(4000)]).then(() => {
    // Se o prazo venceu, libera o portão mesmo assim: o listener de conta
    // trata o resultado quando ele chegar.
    bootSyncReady = true;
  });
}

// Handler de push do Realtime. Aplica direto via applyCloudState e
// atualiza UI se mudou. Usa updateHUD pra animar suavemente do valor
// antigo pro novo. Não chama scheduleSync (evita loop upsert ↔ realtime),
// porque o snapshot que veio já é o oficial: qualquer ajuste que
// applyCloudState fez vai ser propagado pelos eventos seguintes.
function handleRealtimeProgress(cloudState) {
  if (!cloudState) return;
  const changed = applyCloudState(cloudState);
  if (!changed) return;
  AchievementSystem.init(state.achievements);
  saveState();
  updateHUD();
  refreshGlobeMarkers();
  checkAchievements();
  showToast('Progresso atualizado em outro dispositivo', 'reward');
}

// Quando a aba volta a ficar visível, conferimos a nuvem. Cobre os
// casos em que Realtime falhou (websocket caiu, browser pausou a aba
// em background, conexão flakey). É barato: um único GET com filtro
// por user_id.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!Auth.getUser()) return;
  reconcileFromCloud({ silent: false }).catch(() => { /* já logado dentro */ });
});

// Quando o user faz signin/signout DEPOIS do boot (sem reload), reagimos:
// signin → reconcilia + inscreve Realtime; signout → unsubscribe.
// O bootSyncReady evita disparar duplicado durante o notify() inicial do
// Auth.init, que o authBoot.then já cobre.
Auth.onAuthChange(async (user) => {
  if (!bootSyncReady) return;
  if (user) {
    await reconcileFromCloud({ silent: true });
    Sync.subscribeProgress(handleRealtimeProgress);
  } else {
    Sync.unsubscribeProgress();
    // A saída pode ter vindo de outra aba, que já limpou o save. Esta aba
    // relê o que ficou no navegador para não seguir mostrando a conta.
    loadState();
    refreshProgressView();
  }
});

function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* ignore */ });
  });
}

const aberto = abrir();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  Promise.all([navigator.serviceWorker.ready, aberto]).then(([registro]) => {
    // Na primeira visita, o que a abertura baixou não passou pelo service
    // worker, que ainda não existia. A lista vai para ele guardar, senão o
    // site abriria sem internet com os ícones quebrados e sem o globo.
    const baixados = performance.getEntriesByType('resource')
      .map((recurso) => new URL(recurso.name))
      .filter((url) => url.origin === location.origin)
      .map((url) => url.pathname);
    registro.active?.postMessage({ tipo: 'guardar', arquivos: [...new Set(baixados)] });
    // Com o globo já na tela, os jogos descem em segundo plano e também
    // ficam guardados.
    setTimeout(() => MiniGames.aquecer(), 8000);
  });
}
