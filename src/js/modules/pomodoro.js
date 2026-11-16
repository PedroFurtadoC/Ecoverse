import { POMODORO_CONFIG } from '../config/data.js';
import { emit, EVENTS } from '../store/events.js';

// O cronômetro conta pelo relógio do aparelho: guarda a hora em que a fase
// termina e mostra a diferença. Aba escondida, tela apagada ou navegador
// lento não atrasam a contagem, porque nenhum tique precisa acontecer para o
// tempo passar.
//
// A sessão em andamento fica no sessionStorage, que pertence a esta aba.
// Recarregar a página, ou o celular descartar a aba em segundo plano, não
// perde o foco em curso.
const CHAVE_SESSAO = 'ecoverse_pomodoro_sessao';
// Sessões de foco já recompensadas. Fica no localStorage, que as abas
// dividem: uma aba duplicada carrega uma cópia da sessão, mas só a primeira
// a terminar leva a recompensa.
const CHAVE_CREDITADAS = 'ecoverse_pomodoro_creditadas';
const INTERVALO_DE_CONFERENCIA_MS = 250;
const ESPERA_ANTES_DA_PAUSA_MS = 1500;

let conferencia = null;
// Atraso entre o fim do foco e o início automático da pausa. A referência
// fica guardada para cancelar se a pessoa pausar ou reiniciar nesse meio-tempo.
let phaseTransitionTimer = null;

let isBreak = false;
let isRunning = false;
let total = POMODORO_CONFIG.workDuration;
// Com o cronômetro rodando vale terminaEm; parado, vale restanteMs.
let terminaEm = 0;
let restanteMs = POMODORO_CONFIG.workDuration * 1000;
let idDaSessao = novoId();
let sessionCount = 0;
let currentStreak = 0;
let taskName = '';

let ring, timeText, phaseText, sessionText, taskInput;
let btnStart, btnPause, btnReset, btnSkip, streakText;

const CIRCUMFERENCE = 2 * Math.PI * 54;

function novoId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function segundosRestantes() {
  const ms = isRunning ? terminaEm - Date.now() : restanteMs;
  return Math.max(0, Math.ceil(ms / 1000));
}

function guardarSessao() {
  try {
    sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({
      isBreak, isRunning, total, terminaEm, restanteMs, idDaSessao, sessionCount, currentStreak, taskName
    }));
  } catch (e) { /* sem sessionStorage: o cronômetro só não sobrevive a um recarregamento */ }
}

function lerSessao() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || 'null');
    if (!s || typeof s.idDaSessao !== 'string' || !Number.isFinite(s.total)) return null;
    return s;
  } catch (e) {
    return null;
  }
}

// Marca a sessão como recompensada. Devolve false se ela já tinha sido.
function reivindicarRecompensa(id) {
  try {
    const creditadas = JSON.parse(localStorage.getItem(CHAVE_CREDITADAS) || '[]');
    if (creditadas.includes(id)) return false;
    localStorage.setItem(CHAVE_CREDITADAS, JSON.stringify([...creditadas, id].slice(-20)));
  } catch (e) { /* sem localStorage não há outra aba para disputar */ }
  return true;
}

export function init() {
  ring        = document.getElementById('pomo-ring');
  timeText    = document.getElementById('pomo-time');
  phaseText   = document.getElementById('pomo-phase');
  sessionText = document.getElementById('pomo-sessions');
  taskInput   = document.getElementById('pomo-task-input');
  btnStart    = document.getElementById('pomo-btn-start');
  btnPause    = document.getElementById('pomo-btn-pause');
  btnReset    = document.getElementById('pomo-btn-reset');
  btnSkip     = document.getElementById('pomo-btn-skip');
  streakText  = document.getElementById('pomo-streak');

  if (!ring) return;

  ring.style.strokeDasharray = CIRCUMFERENCE;
  ring.style.strokeDashoffset = 0;

  btnStart.addEventListener('click', start);
  btnPause.addEventListener('click', pause);
  btnReset.addEventListener('click', reset);
  btnSkip.addEventListener('click', skip);
  taskInput.addEventListener('input', (e) => { taskName = e.target.value.trim(); guardarSessao(); });

  // Ao voltar para a aba, o mostrador acerta na hora, sem esperar a conferência.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });

  retomarSessaoGuardada();
  updateDisplay();
}

function retomarSessaoGuardada() {
  const s = lerSessao();
  if (!s) return;
  ({ isBreak, total, terminaEm, restanteMs, idDaSessao, sessionCount, currentStreak } = s);
  taskName = s.taskName ?? '';
  if (taskInput) taskInput.value = taskName;
  isRunning = s.isRunning === true;
  // Se a fase terminou com a página fechada, conferir() fecha a conta agora.
  if (isRunning) ligarConferencia();
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function updateDisplay() {
  if (!timeText) return;
  const remaining = segundosRestantes();
  timeText.textContent = formatTime(remaining);
  const progress = 1 - (remaining / total);
  ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  phaseText.textContent = isBreak ? '☕ Pausa' : '🍅 Foco';
  phaseText.className = 'pomo-phase ' + (isBreak ? 'break' : 'work');
  sessionText.textContent = `Sessão ${sessionCount + 1}`;
  streakText.textContent = `🔥 Sequência: ${currentStreak}`;

  ring.style.stroke = isBreak ? '#26C6DA' : '#FF7043';

  btnStart.style.display = isRunning ? 'none' : '';
  btnPause.style.display = isRunning ? '' : 'none';
  btnSkip.style.display  = isBreak ? '' : 'none';
}

function ligarConferencia() {
  desligarConferencia();
  conferencia = setInterval(conferir, INTERVALO_DE_CONFERENCIA_MS);
  conferir();
}

function desligarConferencia() {
  clearInterval(conferencia);
  conferencia = null;
}

function conferir() {
  if (!isRunning) return;
  if (Date.now() >= terminaEm) {
    desligarConferencia();
    isRunning = false;
    restanteMs = 0;
    onPhaseComplete();
  }
  updateDisplay();
}

function cancelarTransicao() {
  if (phaseTransitionTimer) { clearTimeout(phaseTransitionTimer); phaseTransitionTimer = null; }
}

export function start() {
  if (isRunning) return;
  cancelarTransicao();
  isRunning = true;
  terminaEm = Date.now() + restanteMs;
  guardarSessao();
  ligarConferencia();
  updateDisplay();
}

export function pause() {
  cancelarTransicao();
  if (!isRunning) return;
  restanteMs = Math.max(0, terminaEm - Date.now());
  isRunning = false;
  desligarConferencia();
  guardarSessao();
  updateDisplay();
}

export function reset() {
  cancelarTransicao();
  desligarConferencia();
  isRunning = false;
  currentStreak = 0;
  prepararFoco();
}

export function skip() {
  if (!isBreak) return;
  cancelarTransicao();
  desligarConferencia();
  isRunning = false;
  prepararFoco();
}

function prepararFase(pausa, segundos) {
  isBreak = pausa;
  total = segundos;
  restanteMs = segundos * 1000;
  if (!pausa) idDaSessao = novoId();
  guardarSessao();
  updateDisplay();
}

function prepararFoco() {
  prepararFase(false, POMODORO_CONFIG.workDuration);
}

function onPhaseComplete() {
  if (isBreak) {
    prepararFoco();
    emit(EVENTS.TOAST, { message: '☕ Pausa encerrada! Hora de focar.', type: 'info' });
    playBeep();
    return;
  }

  const recompensar = reivindicarRecompensa(idDaSessao);
  if (recompensar) {
    sessionCount++;
    currentStreak++;
  }

  const isLongBreak = sessionCount > 0 && sessionCount % POMODORO_CONFIG.longBreakInterval === 0;
  prepararFase(true, isLongBreak ? POMODORO_CONFIG.longBreakDuration : POMODORO_CONFIG.breakDuration);

  if (recompensar) {
    playBeep();
    emit(EVENTS.REWARD, {
      energy: POMODORO_CONFIG.rewardEnergy,
      coins: POMODORO_CONFIG.rewardCoins
    });
    emit(EVENTS.TOAST, {
      message: `🍅 Pomodoro completo! +${POMODORO_CONFIG.rewardEnergy} energia, +${POMODORO_CONFIG.rewardCoins} moedas`,
      type: 'success'
    });
    emit(EVENTS.POMODORO_COMPLETE, { streak: currentStreak, taskName });
  }

  phaseTransitionTimer = setTimeout(() => {
    phaseTransitionTimer = null;
    start();
  }, ESPERA_ANTES_DA_PAUSA_MS);
}

// Um único AudioContext para a sessão inteira. Criar um por bipe sem fechar
// acumula contextos, e o navegador limita quantos podem existir ao mesmo tempo.
let audioCtx = null;

function playBeep() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const frequencies = [523.25, 659.25, 783.99];
    frequencies.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.15 + 0.4);
      osc.start(audioCtx.currentTime + i * 0.15);
      osc.stop(audioCtx.currentTime + i * 0.15 + 0.4);
    });
  } catch (e) { /* WebAudio indisponível: segue sem som */ }
}

export function getStats() {
  return { sessionCount, currentStreak };
}

export const Pomodoro = { init, start, pause, reset, getStats };
