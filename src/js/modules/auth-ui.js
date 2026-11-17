// Orquestra a UI de autenticação:
// - menu hambúrguer reage ao estado de login
// - modal de magic link (entrar) + tela de "link enviado"
// - leaderboard com filtros mensal/total
// - exportação dos dados do usuário em JSON
// - exclusão da conta (função delete_own_account + cascade do schema)
//
// As dependências vêm do main.js via init() pra evitar dependência circular
// com showToast / openModal / closeModal e a serialização do save local.

import * as Auth from '../services/auth.js';
import * as Sync from '../services/sync.js';
import { isConfigured } from '../services/supabase.js';
import { clearLocalOwner } from '../store/state.js';
import { escapeHtml } from '../utils/html.js';

let deps = {
  showToast: () => {},
  openModal: () => {},
  closeModal: () => {},
  buildExportPayload: () => ({}),
  resetLocalGame: () => {}
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

export function init(injected) {
  deps = { ...deps, ...injected };

  if (!isConfigured()) {
    // Sem Supabase configurado o jogo segue em modo anônimo. Esconde os
    // itens de login pra não confundir quem está rodando em dev sem .env.
    document.body.classList.add('auth-disabled');
    return;
  }

  syncMenuByAuth(Auth.getUser());
  Auth.onAuthChange(syncMenuByAuth);

  bindAuthForm();
  bindLeaderboardTabs();
  bindSyncStatus();
}

// =============================================================
// Indicador de status do sync no menu.
// Subscribe na máquina de eventos do sync.js e reflete na bolinha
// + label visíveis no card do usuário logado.
// =============================================================
const SYNC_LABELS = {
  idle:     'Aguardando…',
  syncing:  'Sincronizando…',
  online:   'Sincronizado',
  offline:  'Offline · só local',
  error:    'Falha: tente sincronizar de novo'
};

function bindSyncStatus() {
  const el = $('#sync-status');
  if (!el) return;
  const labelEl = el.querySelector('.sync-status__label');
  Sync.onStatusChange((status, syncedAt) => {
    el.dataset.status = status;
    let label = SYNC_LABELS[status] ?? '';
    if (status === 'online' && syncedAt) {
      label = `${SYNC_LABELS.online} · ${formatRelativeTime(syncedAt)}`;
    }
    if (labelEl) labelEl.textContent = label;
  });
}

function formatRelativeTime(date) {
  const diff = Math.max(0, Date.now() - date.getTime());
  const sec = Math.floor(diff / 1000);
  if (sec < 5)   return 'agora';
  if (sec < 60)  return `há ${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60)  return `há ${min}min`;
  const hr = Math.floor(min / 60);
  if (hr < 24)   return `há ${hr}h`;
  return date.toLocaleDateString('pt-BR');
}


function syncMenuByAuth(user) {
  const isIn = !!user;
  document.body.classList.toggle('is-signed-in', isIn);
  document.body.classList.toggle('is-signed-out', !isIn);

  $$('[data-auth-state]').forEach((el) => {
    const wantState = el.dataset.authState;
    let visible = true;
    if (wantState === 'signed-in') visible = isIn;
    else if (wantState === 'signed-out') visible = !isIn;
    el.hidden = !visible;
  });

  const nameEl = $('#menu-user-name');
  const emailEl = $('#menu-user-email');
  const profile = Auth.getProfile();
  if (nameEl) nameEl.textContent = profile?.display_name || user?.email?.split('@')[0] || '';
  if (emailEl) emailEl.textContent = user?.email || '';
}

function bindAuthForm() {
  const form = $('#auth-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.elements.email.value.trim();
    const displayName = form.elements.displayName?.value?.trim() ?? '';
    const consent = form.elements.consent.checked;
    if (!consent) {
      deps.showToast('Aceite os termos pra continuar.', 'info');
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Enviando…';

    try {
      await Auth.signInWithMagicLink(email, displayName);
      $('#auth-form-wrap').hidden = true;
      $('#auth-sent').hidden = false;
      $('#auth-sent-email').textContent = email;
    } catch (err) {
      // O Supabase retorna 429 com error_code: over_email_send_rate_limit
      // quando o próprio Auth barra o excesso de pedidos. Esse limite é dele,
      // não do provedor de email: continua existindo mesmo com SMTP próprio
      // configurado, só que numa folga bem maior.
      // O message não contém "rate": precisa olhar o code/status também.
      const isRateLimit = err?.status === 429
        || err?.code === 'over_email_send_rate_limit'
        || /rate.?limit|over_email/i.test(err?.message ?? '');
      const isInvalidEmail = /invalid.*email|email.*invalid/i.test(err?.message ?? '');

      let msg;
      if (isRateLimit) {
        msg = 'Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo.';
      } else if (isInvalidEmail) {
        msg = 'Esse email não parece válido. Confere e tenta de novo.';
      } else {
        msg = 'Não foi possível enviar agora. Tente novamente em alguns segundos.';
      }
      deps.showToast(msg, 'info');
      button.disabled = false;
      button.textContent = original;
      console.warn('[auth] envio do magic link falhou:', err);
    }
  });

  // Botão "Pedir outro link" volta pra etapa do email.
  $('#auth-sent-back')?.addEventListener('click', () => {
    $('#auth-sent').hidden = true;
    $('#auth-form-wrap').hidden = false;
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = false;
    btn.textContent = 'Receber link no email';
  });
}

// Ao sair, o navegador volta a ser de ninguém: a próxima pessoa que usar o
// aparelho começa do zero. Isso só acontece quando a nuvem já tem tudo; se a
// última gravação não chegou, o progresso fica aqui até a conta voltar.
export async function signOut() {
  const saved = await Sync.flushPending();
  await Auth.signOut();
  if (Auth.getUser()) {
    deps.showToast('Não consegui sair agora. Confira a internet e tente de novo.', 'info');
    return;
  }
  if (saved) {
    deps.resetLocalGame();
    deps.showToast('Você saiu. Seu progresso está salvo na sua conta.', 'info');
  } else {
    deps.showToast('Você saiu. A última parte do progresso não chegou à nuvem e ficou neste navegador; ela sobe quando você entrar de novo.', 'info');
  }
}

export async function editNickname() {
  const user = Auth.getUser();
  if (!user) return;
  const current = Auth.getProfile()?.display_name ?? '';
  const next = window.prompt(
    'Escolha um apelido inventado. Não use seu nome de verdade nem dado pessoal.\n\nMáximo 60 caracteres. Em branco, mantém o atual.',
    current
  );
  if (next === null) return; // cancelou
  const cleaned = next.trim().slice(0, 60);
  if (!cleaned || cleaned === current) return;

  try {
    await Auth.updateDisplayName(cleaned);
    deps.showToast('Apelido atualizado!', 'reward');
    // Atualiza o nome no card do menu sem esperar o próximo render.
    const nameEl = document.getElementById('menu-user-name');
    if (nameEl) nameEl.textContent = cleaned;
    if ($('#modal-leaderboard.active')) renderLeaderboard();
  } catch (err) {
    deps.showToast('Não consegui salvar agora. Tente daqui a pouco.', 'info');
    console.warn('[auth-ui] update display name falhou:', err);
  }
}

export async function exportData() {
  const user = Auth.getUser();
  if (!user) return;
  deps.showToast('Preparando seu pacote de dados…', 'info');

  const [cloudState, pomodoros] = await Promise.all([
    Sync.pullState(),
    Sync.pullPomodoroHistory()
  ]);

  const payload = {
    generated_at: new Date().toISOString(),
    note: 'Pacote de dados pessoais conforme Art. 18 da LGPD. Contém perfil, progresso e histórico de sessões.',
    account: {
      id: user.id,
      email: user.email,
      created_at: user.created_at
    },
    profile: Auth.getProfile(),
    progress_cloud: cloudState,
    progress_local: deps.buildExportPayload(),
    pomodoro_sessions: pomodoros
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ecoverse-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function deleteAccount() {
  const confirm1 = window.confirm(
    'Tem certeza? Vamos apagar sua conta, com perfil, progresso e histórico de Pomodoros.\n\nO save local deste navegador continua intacto, você pode continuar jogando anônimo.'
  );
  if (!confirm1) return;

  const confirm2 = window.prompt('Pra confirmar, digite EXCLUIR:');
  if (confirm2 !== 'EXCLUIR') {
    deps.showToast('Exclusão cancelada.', 'info');
    return;
  }

  try {
    await Auth.deleteOwnData();
    // O save local fica para quem quiser seguir jogando sem conta, mas sem
    // dono: se uma conta entrar depois, ela pergunta antes de juntar.
    clearLocalOwner();
    deps.showToast('Seus dados foram apagados. Boas memórias!', 'info');
  } catch (err) {
    deps.showToast('Algo falhou na exclusão. Fale com a equipe.', 'info');
    console.warn('[auth-ui] delete falhou:', err);
  }
}

// =============================================================
// Leaderboard
// =============================================================
let currentLbPeriod = 'total';

function bindLeaderboardTabs() {
  $$('#modal-leaderboard .lb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const period = btn.dataset.lbTab;
      if (period === currentLbPeriod) return;
      currentLbPeriod = period;
      $$('#modal-leaderboard .lb-tab').forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      renderLeaderboard();
    });
  });
}

export async function openLeaderboard() {
  deps.openModal('modal-leaderboard');
  renderLeaderboard();
}

function no(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function caixaDeConfirmacao(id, texto) {
  const linha = no('div', 'auth-check');
  const caixa = no('input');
  caixa.type = 'checkbox';
  caixa.id = id;
  caixa.required = true;
  const rotulo = no('label', '', texto);
  rotulo.htmlFor = id;
  linha.append(caixa, rotulo);
  return { linha, caixa };
}

// A parte de baixo do ranking: quem pode aparecer e como entra ou sai.
// O ranking geral é só de quem declara ter 18 anos ou mais e pede para
// aparecer, com um apelido que não identifica a pessoa.
async function renderAdesao() {
  const area = $('#lb-adesao');
  if (!area) return;
  const user = Auth.getUser();
  if (!user) {
    area.replaceChildren(no('p', 'lb-adesao__texto',
      'O ranking geral é para quem tem 18 anos ou mais, tem conta e pede para aparecer. Dá para jogar tudo sem ele.'));
    return;
  }

  let dentro;
  try {
    dentro = await Sync.estouNoRanking();
  } catch (err) {
    area.replaceChildren(no('p', 'lb-adesao__texto', 'Não consegui ver se você está no ranking. Tente daqui a pouco.'));
    console.warn('[auth-ui] situação no ranking falhou:', err);
    return;
  }
  const apelido = Auth.getProfile()?.display_name || 'Sem nome';

  if (dentro) {
    const texto = no('p', 'lb-adesao__texto');
    texto.append('Você aparece no ranking como ', no('strong', '', apelido), '.');
    const sair = no('button', 'lb-adesao__sair', 'Sair do ranking');
    sair.type = 'button';
    sair.id = 'lb-sair';
    sair.addEventListener('click', async () => {
      sair.disabled = true;
      try {
        await Sync.sairDoRanking();
        deps.showToast('Você saiu do ranking. Seu progresso continua igual.', 'info');
      } catch (err) {
        deps.showToast('Não consegui tirar você do ranking agora. Tente daqui a pouco.', 'info');
        console.warn('[auth-ui] sair do ranking falhou:', err);
      }
      renderLeaderboard();
    });
    area.replaceChildren(texto, sair);
    return;
  }

  const titulo = no('p', 'lb-adesao__titulo', 'Você não aparece no ranking.');
  const aviso = no('p', 'lb-adesao__texto');
  const trocar = no('button', 'auth-link', 'Trocar apelido');
  trocar.type = 'button';
  trocar.addEventListener('click', () => editNickname());
  aviso.append('Só entra quem tem 18 anos ou mais e pede. Você apareceria como ', no('strong', '', apelido), '. ', trocar);

  const form = no('form', 'lb-adesao__form');
  form.id = 'lb-form';
  const idade = caixaDeConfirmacao('lb-maior-de-idade', 'Tenho 18 anos ou mais.');
  const nome = caixaDeConfirmacao('lb-apelido-inventado', 'Meu apelido é inventado: não é meu nome nem traz dado pessoal.');
  const entrar = no('button', 'auth-submit', 'Aparecer no ranking');
  entrar.type = 'submit';
  entrar.id = 'lb-entrar';
  form.append(idade.linha, nome.linha, entrar);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!idade.caixa.checked || !nome.caixa.checked) return;
    entrar.disabled = true;
    try {
      await Sync.entrarNoRanking({ maiorDeIdade: true, apelidoInventado: true });
      deps.showToast('Pronto: você está no ranking geral.', 'reward');
    } catch (err) {
      deps.showToast('Não consegui pôr você no ranking agora. Tente daqui a pouco.', 'info');
      console.warn('[auth-ui] entrar no ranking falhou:', err);
    }
    renderLeaderboard();
  });
  area.replaceChildren(titulo, aviso, form);
}

async function renderLeaderboard() {
  const body = $('#lb-body');
  if (!body) return;
  body.innerHTML = '<p class="lb-msg">Carregando ranking…</p>';
  $('#lb-adesao')?.replaceChildren();

  try {
    // Banco ainda no formato antigo, em que toda conta aparecia: não mostra.
    if (!(await Sync.rankingPorAdesao())) {
      body.innerHTML = '<p class="lb-msg">O ranking geral está sendo atualizado e volta em breve.</p>';
      return;
    }
    renderAdesao();
    const rows = await Sync.getLeaderboard({ period: currentLbPeriod, limit: 50 });

    if (!rows.length) {
      body.innerHTML = currentLbPeriod === 'month'
        ? '<p class="lb-msg">Ninguém do ranking jogou este mês ainda.</p>'
        : '<p class="lb-msg">Ninguém pediu para aparecer no ranking ainda.</p>';
      return;
    }

    const me = Auth.getUser()?.id;
    // O banco marca a linha de quem está logado (campo eu). A função antiga
    // do ranking mandava o id de cada conta, e os dois formatos são aceitos.
    const souEu = (r) => r.eu === true || (me !== undefined && r.user_id === me);
    const numero = (valor) => Number(valor) || 0;
    body.innerHTML = `
      <ol class="lb-list">
        ${rows.map((r, i) => `
          <li class="lb-row${souEu(r) ? ' lb-row--me' : ''}">
            <span class="lb-rank">${i + 1}</span>
            <span class="lb-name">${escapeHtml(r.display_name || 'Sem nome')}</span>
            <span class="lb-stat" title="Moedas"><span aria-hidden="true">🪙</span> ${numero(r.coins)}<span class="sr-only"> moedas</span></span>
            <span class="lb-stat" title="Missões"><span aria-hidden="true">🌍</span> ${numero(r.missions_count)}<span class="sr-only"> missões</span></span>
            <span class="lb-stat" title="Pomodoros"><span aria-hidden="true">🍅</span> ${numero(r.pomodoros_completed)}<span class="sr-only"> sessões de foco</span></span>
          </li>
        `).join('')}
      </ol>
    `;
  } catch (err) {
    body.innerHTML = '<p class="lb-msg">Não consegui carregar o ranking. Tente daqui a pouco.</p>';
    console.warn('[auth-ui] leaderboard falhou:', err);
  }
}
