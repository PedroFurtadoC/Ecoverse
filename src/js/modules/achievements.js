import { ACHIEVEMENTS } from '../config/data.js';

let unlocked = [];

export function init(unlockedIds) {
  unlocked = unlockedIds || [];
}

export function check(gameState) {
  const newUnlocks = [];
  ACHIEVEMENTS.forEach((a) => {
    if (unlocked.includes(a.id)) return;
    try {
      if (a.condition(gameState)) {
        unlocked.push(a.id);
        newUnlocks.push(a);
      }
    } catch (erro) {
      // Uma condição quebrada não pode travar as outras conquistas, mas
      // também não pode passar em branco: o erro vai para o console.
      console.error(`[conquistas] a condição de "${a.id}" falhou:`, erro);
    }
  });
  return newUnlocks;
}

export function getUnlocked() { return [...unlocked]; }

function elemento(tag, classe, texto) {
  const no = document.createElement(tag);
  no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

export function renderGallery() {
  const container = document.getElementById('achievements-list');
  if (!container) return;

  const cards = ACHIEVEMENTS.map((a) => {
    const isUnlocked = unlocked.includes(a.id);
    const isSecret = a.secret === true && !isUnlocked;
    const card = elemento('div', `achievement-card ${isUnlocked ? 'unlocked' : 'locked'}${isSecret ? ' secret' : ''}`);

    const icon = isUnlocked ? a.icon : (isSecret ? '👀' : '🔒');
    const title = isUnlocked ? a.title : (isSecret ? 'Algo escondido…' : '???');
    const desc = isUnlocked
      ? a.desc
      : (isSecret ? (a.hint || 'Há um detalhe esperando ser descoberto por aqui.') : 'Continue jogando para descobrir!');

    const info = elemento('div', 'ach-info');
    info.append(elemento('span', 'ach-title', title), elemento('span', 'ach-desc', desc));
    card.append(elemento('span', 'ach-icon', icon), info);
    return card;
  });
  container.replaceChildren(...cards);

  const counter = document.getElementById('achievements-counter');
  if (counter) {
    counter.textContent = `${unlocked.length}/${ACHIEVEMENTS.length}`;
  }
}

// Duas conquistas no mesmo instante (a primeira missão vencida sem errar,
// por exemplo) apareciam uma em cima da outra. Agora entram em fila.
const fila = [];
let avisoNaTela = false;

export function showUnlockNotification(achievement) {
  fila.push(achievement);
  if (!avisoNaTela) mostrarProximoAviso();
}

function mostrarProximoAviso() {
  const achievement = fila.shift();
  if (!achievement) { avisoNaTela = false; return; }
  avisoNaTela = true;
  const notif = elemento('div', 'achievement-notification');
  const texto = elemento('div', 'ach-notif-text');
  texto.append(
    elemento('span', 'ach-notif-label', 'Conquista Desbloqueada!'),
    elemento('span', 'ach-notif-title', achievement.title)
  );
  notif.append(elemento('div', 'ach-notif-icon', achievement.icon), texto);
  notif.setAttribute('role', 'status');
  document.body.appendChild(notif);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => notif.classList.add('show'));
  });

  let saindo = false;
  const sair = () => {
    if (saindo) return;
    saindo = true;
    notif.classList.remove('show');
    setTimeout(() => { notif.remove(); mostrarProximoAviso(); }, 600);
  };
  notif.addEventListener('click', sair);
  // Com outra na fila, cada aviso fica um pouco menos.
  setTimeout(sair, fila.length > 0 ? 2800 : 4000);
}

export const AchievementSystem = { init, check, getUnlocked, renderGallery, showUnlockNotification };
