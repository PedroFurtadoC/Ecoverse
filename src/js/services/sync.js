import { getSupabase } from './supabase.js';
import { getUser } from './auth.js';
import { toCloudSnapshot } from '../store/state.js';

const DEBOUNCE_MS = 2000;
let pendingTimer = null;

// Conta cuja linha na nuvem já foi lida nesta sessão. A gravação substitui a
// linha inteira, então gravar sem ter lido antes (leitura falhou por rede
// ruim, por exemplo) apagaria progresso que só existe na nuvem. Até a leitura
// dar certo, o progresso fica guardado no navegador e sobe no próximo merge.
let pulledUserId = null;

// =============================================================
// Status pra UI (idle | syncing | online | offline | error).
// =============================================================
// Pequena máquina de eventos pra o menu/HUD mostrarem "Sincronizado",
// "Sincronizando…" ou "Offline" sem precisar saber dos internos do sync.
// listeners recebem (status, syncedAt) e o estado atual é replayed na
// inscrição pra evitar UI vazia no primeiro frame.

const statusListeners = new Set();
let currentStatus = 'idle';
let lastSyncedAt = null;

function setStatus(next) {
  if (next === currentStatus) return;
  currentStatus = next;
  if (next === 'online') lastSyncedAt = new Date();
  for (const fn of statusListeners) {
    try { fn(currentStatus, lastSyncedAt); } catch (e) { /* ignore */ }
  }
}

export function onStatusChange(fn) {
  statusListeners.add(fn);
  try { fn(currentStatus, lastSyncedAt); } catch (e) { /* ignore */ }
  return () => statusListeners.delete(fn);
}

// userId é a conta que estava logada quando a gravação foi pedida. Se outra
// conta entrou antes do debounce terminar, o snapshot ainda é da anterior e
// não pode ir para a linha da nova. Devolve true quando a gravação deu certo.
async function flush(userId) {
  pendingTimer = null;
  const user = getUser();
  if (!user || user.id !== userId) { setStatus('idle'); return false; }
  if (pulledUserId !== user.id) return false;

  setStatus('syncing');
  const supa = await getSupabase();
  if (!supa) { setStatus('offline'); return false; }

  try {
    const payload = { user_id: user.id, ...toCloudSnapshot() };
    const { error } = await supa.from('progress').upsert(payload, { onConflict: 'user_id' });
    if (error) {
      setStatus('error');
      console.warn('[sync] upsert falhou:', error.message);
      return false;
    }
    setStatus('online');
    return true;
  } catch (err) {
    setStatus('error');
    console.warn('[sync] upsert exceção:', err?.message ?? err);
    return false;
  }
}

// Agendamento normal: agrupa mutações próximas em uma única gravação.
export function scheduleSync() {
  if (pendingTimer) clearTimeout(pendingTimer);
  const userId = getUser()?.id;
  pendingTimer = setTimeout(() => flush(userId), DEBOUNCE_MS);
}

// Versão imediata: dispara o flush agora, sem esperar o debounce.
// Usado pelo botão "Sincronizar agora" no menu, e em pontos críticos
// onde queremos garantia de durabilidade antes de continuar (ex.: o
// usuário gravar progresso significativo e fechar a aba).
export async function pushNow() {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  return flush(getUser()?.id);
}

// Usado ao sair da conta: grava o que ainda esperava o debounce e diz se a
// nuvem ficou com tudo. Sem nada pendente, vale a última conversa com o
// servidor, que precisa ter dado certo.
export async function flushPending() {
  if (pendingTimer) return pushNow();
  return currentStatus === 'online';
}

// =============================================================
// Leitura
// =============================================================
export async function pullState() {
  const user = getUser();
  if (!user) return null;
  const supa = await getSupabase();
  if (!supa) { setStatus('offline'); return null; }

  const { data, error } = await supa
    .from('progress')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.warn('[sync] leitura falhou:', error.message);
    setStatus('error');
    return null;
  }
  // Sucesso de leitura conta como "online" pra UI: confirma que o cliente
  // conseguiu falar com o backend, mesmo que ainda não tenha gravado nada.
  pulledUserId = user.id;
  setStatus('online');
  return data;
}

export async function pullPomodoroHistory() {
  const user = getUser();
  if (!user) return [];
  const supa = await getSupabase();
  if (!supa) return [];

  const { data, error } = await supa
    .from('pomodoro_sessions')
    .select('started_at, duration_seconds, task_name, was_break')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false });

  if (error) {
    console.warn('[sync] histórico de pomodoros falhou:', error.message);
    return [];
  }
  return data ?? [];
}

export async function recordPomodoro({ durationSeconds, taskName, wasBreak = false }) {
  const user = getUser();
  if (!user) return;
  const supa = await getSupabase();
  if (!supa) return;
  await supa.from('pomodoro_sessions').insert({
    user_id: user.id,
    duration_seconds: durationSeconds,
    task_name: taskName ?? null,
    was_break: wasBreak
  });
}

// =============================================================
// Realtime: recebe push quando outro device atualizar nosso progress.
// =============================================================
// Mantém um único canal aberto por sessão. Resubscribe automático em
// caso de troca de usuário (sign-in/out). O onUpdate recebe a linha
// nova da tabela progress (mesmo formato do pullState).

let realtimeChannel = null;
let realtimeUserId = null;

export async function subscribeProgress(onUpdate) {
  const user = getUser();
  if (!user) return;
  // Se já está inscrito no mesmo user, ignora; se mudou, refaz.
  if (realtimeChannel && realtimeUserId === user.id) return;
  await unsubscribeProgress();

  const supa = await getSupabase();
  if (!supa) return;

  realtimeUserId = user.id;
  realtimeChannel = supa
    .channel(`progress:${user.id}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'progress',
        filter: `user_id=eq.${user.id}`
      },
      (payload) => {
        const row = payload.new ?? payload.record;
        if (row) {
          try { onUpdate(row); } catch (e) { console.warn('[sync] realtime handler:', e); }
        }
      }
    )
    .subscribe((status) => {
      // Eventos: SUBSCRIBED | CHANNEL_ERROR | CLOSED | TIMED_OUT.
      // Não derruba currentStatus do sync push: Realtime é canal paralelo.
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('[sync] realtime channel:', status);
      }
    });
}

export async function unsubscribeProgress() {
  if (!realtimeChannel) return;
  try {
    const supa = await getSupabase();
    if (supa) await supa.removeChannel(realtimeChannel);
  } catch (e) { /* ignore */ }
  realtimeChannel = null;
  realtimeUserId = null;
}

// =============================================================
// Ranking geral via get_leaderboard(period, max_rows). No banco, a função
// devolve só apelido e números, e só de quem pediu para aparecer.
// period: 'total' (todos os tempos) ou 'month' (ativos no mês corrente).
// =============================================================

// O ranking por adesão depende da migração 04. Antes dela, get_leaderboard
// devolve todas as contas: por isso o site pergunta primeiro, e sem a
// resposta certa não mostra lista nenhuma. A resposta vale pela visita.
let porAdesao = null;
export async function rankingPorAdesao() {
  if (porAdesao === true) return true;
  const supa = await getSupabase();
  if (!supa) return false;
  const { data, error } = await supa.rpc('ranking_por_adesao');
  porAdesao = !error && data === true;
  return porAdesao;
}

export async function estouNoRanking() {
  const supa = await getSupabase();
  if (!supa) return false;
  const { data, error } = await supa.rpc('estou_no_ranking');
  if (error) throw error;
  return data === true;
}

// As duas confirmações (18 anos ou mais, apelido inventado) vão no pedido:
// o banco recusa a adesão sem elas.
export async function entrarNoRanking({ maiorDeIdade, apelidoInventado }) {
  const supa = await getSupabase();
  if (!supa) throw new Error('sem conexão com a nuvem');
  const { error } = await supa.rpc('entrar_no_ranking', {
    maior_de_idade: maiorDeIdade === true,
    apelido_inventado: apelidoInventado === true
  });
  if (error) throw error;
}

export async function sairDoRanking() {
  const supa = await getSupabase();
  if (!supa) throw new Error('sem conexão com a nuvem');
  const { error } = await supa.rpc('sair_do_ranking');
  if (error) throw error;
}

export async function getLeaderboard({ period = 'total', limit = 50 } = {}) {
  const supa = await getSupabase();
  if (!supa) return [];

  const { data, error } = await supa.rpc('get_leaderboard', {
    period,
    max_rows: limit
  });

  if (error) {
    console.warn('[sync] leaderboard falhou:', error.message);
    return [];
  }
  return data ?? [];
}
