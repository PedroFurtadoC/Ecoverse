// Missão 7: Microplástico na Grande Barreira de Coral.
// Contrato e exemplos: src/js/modules/minigames/README.md

import { criarRelogio } from '../shell/relogio.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-thiago-7.css';

export const MANIFESTO = {
  essenciais: imagens(['waste-plastic-pet', 'waste-microplastic']),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

export class Modulo7 {
  constructor(container, onGameEnd) {
    this.container = container;
    this.onGameEnd = onGameEnd;
    this.score = 0;
    this.health = 100;
    this.combo = 0;
    this.multiplier = 1;
    this.gameActive = false;
    this.items = [];
    this.spawnTimer = 0;
    this.lastTime = 0;
    this.startTime = 0;
    this.plasticFactor = 0;
    this.boundLoop = this.gameLoop.bind(this);
    // Tempo da partida: para na pausa, e os timers do jogo contam por ele.
    this.relogio = criarRelogio();
    this.pausado = false;
    this.quadro = null;
  }

  // Monta o recife e o placar, sem começar a contar. O shell chama antes de
  // liberar o botão "Jogar"; o "Tentar Novamente" chama para recomeçar.
  montar() {
    // Timers da partida anterior não podem alcançar a nova.
    this.relogio.limpar();
    this.gameActive = false;
    this.score = 0; this.health = 100; this.combo = 0; this.multiplier = 1;
    this.items = []; this.plasticFactor = 0;

    this.container.innerHTML = `
      <div class="thiago-7-container">
        <div class="thiago-7-god-rays"></div>
        <div class="thiago-7-banner"></div>
        <div id="t7-marine-snow-container" style="position: absolute; inset: 0; pointer-events: none; z-index: 2;"></div>
        <div id="t7-bubbles-container" style="position: absolute; inset: 0; pointer-events: none; z-index: 100;"></div>
        <div id="t7-damage-flash" class="thiago-7-damage-flash"></div>

        <div class="thiago-7-hud">
          <div class="thiago-7-stat">PONTOS: <span id="t7-score">0</span><div id="t7-combo" class="thiago-7-combo" style="display: none;">x1 Combo</div></div>
          <div class="thiago-7-stat">SAÚDE DO CORAL<div id="t7-health-bar" class="thiago-7-health-bar"><div id="t7-health" class="thiago-7-health-fill" style="width: 100%"></div></div></div>
        </div>

        <div id="t7-game-area" style="position: absolute; inset: 0; overflow: hidden; z-index: 50;">
          <div class="thiago-7-corals-zone">
            <div class="thiago-7-coral-art c1"></div>
            <div class="thiago-7-coral-art c2"></div>
            <div class="thiago-7-coral-art c3"></div>
            <div class="thiago-7-coral-art c4"></div>
            <div class="thiago-7-coral-art c5"></div>
          </div>
        </div>
        <div id="t7-overlay" class="thiago-7-overlay" style="display: none;"></div>
      </div>
    `;

    this.gameArea = this.container.querySelector('#t7-game-area');
    // Isola o layout da área de jogo pra os items (peixes/plásticos) não
    // dispararem reflow no shell inteiro a cada frame.
    this.gameArea.style.contain = 'strict';

    this.scoreEl = this.container.querySelector('#t7-score');
    this.comboEl = this.container.querySelector('#t7-combo');
    this.healthEl = this.container.querySelector('#t7-health');
    this.healthBarEl = this.container.querySelector('#t7-health-bar');
    this.overlayEl = this.container.querySelector('#t7-overlay');
    this.bubblesContainer = this.container.querySelector('#t7-bubbles-container');
    this.marineSnowContainer = this.container.querySelector('#t7-marine-snow-container');
    this.damageFlashEl = this.container.querySelector('#t7-damage-flash');

    for (let i = 0; i < 15; i++) this.createMarineSnow();
    // O tempo só começa a correr no start().
    this.relogio.pausar();
    this._montado = true;
  }

  start() {
    if (!this._montado) this.montar();
    this._montado = false;
    this.relogio.retomar();
    this.gameActive = true;
    this.startTime = this.lastTime = this.relogio.agora();
    this.bubbleTimer = 0; this.spawnTimer = 0;
    this.quadro = requestAnimationFrame(this.boundLoop);
  }

  createBubble() {
    if (!this.bubblesContainer) return;
    const bubble = document.createElement('div');
    bubble.className = 'thiago-7-bubble';
    const size = 8 + Math.random() * 20; const xPos = Math.random() * 100;
    const drift = (Math.random() - 0.5) * 100; const duration = 4 + Math.random() * 6;
    bubble.style.width = size + 'px'; bubble.style.height = size + 'px';
    bubble.style.left = xPos + '%'; bubble.style.setProperty('--x', drift + 'px'); bubble.style.setProperty('--d', duration + 's');
    this.bubblesContainer.appendChild(bubble);
    this.relogio.depois(() => { if(bubble.parentNode) bubble.remove(); }, duration * 1000);
  }

  createMarineSnow() {
    if (!this.marineSnowContainer) return;
    const snow = document.createElement('div');
    snow.className = 'thiago-7-marine-snow';
    const duration = 10 + Math.random() * 20;
    snow.style.left = Math.random() * 100 + '%'; snow.style.top = -Math.random() * 20 + '%';
    snow.style.setProperty('--tx', (Math.random() - 0.5) * 200 + 'px'); snow.style.setProperty('--d', duration + 's');
    this.marineSnowContainer.appendChild(snow);
    this.relogio.depois(() => { if(snow.parentNode) snow.remove(); }, duration * 1000);
  }

  gameLoop() {
    if (!this.gameActive || this.pausado) return;
    const now = this.relogio.agora();
    const dt = Math.min(now - this.lastTime, 100); this.lastTime = now;
    // Os peixes perdem a cor conforme o recife adoece, ou seja, conforme o
    // plástico escapa. Antes eles acinzentavam só com o passar do tempo.
    this.plasticFactor = 1 - this.health / 100;

    this.bubbleTimer += dt;
    if (this.bubbleTimer > 800) { this.createBubble(); if (Math.random() > 0.4) this.createMarineSnow(); this.bubbleTimer = 0; }

    this.spawnTimer += dt;
    if (this.spawnTimer > Math.max(450, 1200 - (this.score * 1.5))) { this.spawnItem(); this.spawnTimer = 0; }

    this.updateItems(dt, now);
    if (this.gameActive) this.quadro = requestAnimationFrame(this.boundLoop);
  }

  spawnItem() {
    if (!this.gameArea) return;
    const rand = Math.random();
    let type, asset;
    if (rand < 0.25) type = 'fish';
    else if (rand < 0.45) { type = 'pet'; asset = 'waste-plastic-pet'; }
    else if (rand < 0.65) { type = 'microplastic'; asset = 'waste-microplastic'; }
    else if (rand < 0.8) type = 'bag';
    else if (rand < 0.9) type = 'jug';
    else type = 'straw';

    const el = document.createElement('div');
    el.className = `thiago-7-item thiago-7-${type}`;
    if (asset) el.style.backgroundImage = `url('${sprite(asset)}')`;
    if (type === 'fish') el.classList.add('is-plastic');

    const areaH = this.gameArea.clientHeight || 500;
    el.style.top = (Math.random() * (areaH - 180) + 120) + 'px';

    // Posiciona fora da tela e promove pra GPU antes do primeiro frame
    // pra evitar flicker quando o item entra.
    el.style.position = 'absolute';
    el.style.willChange = 'transform';
    el.style.transform = 'translateX(-100px)';

    el.onpointerdown = (e) => { e.preventDefault(); this.collect(el, type, e.clientX, e.clientY); };
    this.gameArea.appendChild(el);
    this.items.push({
      el, type, x: -100, rotation: Math.random() * 360, rotSpeed: (Math.random() - 0.5) * 2,
      speed: 2.5 + Math.random() * 3 + (this.score / 1000),
      collected: false
    });
  }

  updateItems(dt, now) {
    const areaW = this.gameArea?.clientWidth || 900;

    // A contaminação é a mesma para todos os peixes, então vai uma vez só na
    // área de jogo e os peixes herdam a variável, em vez de uma escrita de
    // estilo por peixe a cada frame.
    this.gameArea?.style.setProperty('--plastic-mix', this.plasticFactor);

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.collected) continue;

      item.x += item.speed * (dt / 16.67);

      if (item.type === 'fish') {
        item.el.style.transform = `translate3d(${item.x}px, 0px, 0px)`;
      } else {
        item.rotation += item.rotSpeed * (dt / 16.67);
        item.el.style.transform = `translate3d(${item.x}px, 0px, 0px) rotate(${item.rotation}deg)`;
      }

      // Item saiu da tela: peixe perdido (vida) ou plástico que escapou.
      if (item.x > areaW - 110) {
        if (item.type !== 'fish') { this.takeDamage(12); this.resetCombo(); }

        // Esse dano pode ter zerado a vida, e aí o endGame() já esvaziou a
        // lista de itens. Seguir daqui faria o laço ler um item que não existe
        // mais, então sai agora e deixa o endGame terminar o serviço.
        if (!this.gameActive) return;

        // Esconde já e remove no próximo tick pra não recalcular layout dentro do loop.
        const elToRemove = item.el;
        elToRemove.style.display = 'none';
        this.relogio.depois(() => {
          if (elToRemove.parentNode) elToRemove.remove();
        }, 0);

        this.items.splice(i, 1);
      }
    }
  }

  collect(el, type, clickX, clickY) {
    const idx = this.items.findIndex(it => it.el === el);
    if (idx === -1) return;

    const item = this.items[idx];
    if (item.collected) return;

    item.collected = true;
    el.style.pointerEvents = 'none';

    if (type === 'fish') {
      this.takeDamage(20); this.resetCombo(); this.score = Math.max(0, this.score - 15);
      this.showScorePop('-15', clickX, clickY, false); el.style.filter = 'brightness(3) saturate(0)';
    } else {
      this.combo++; this.multiplier = 1 + Math.floor(this.combo / 5) * 0.5;
      const pts = Math.round(20 * this.multiplier); this.score += pts;
      this.updateComboUI(); this.showScorePop(`+${pts}`, clickX, clickY, true);
      el.style.transform = `translate(${item.x}px, 0px) scale(1.5) rotate(15deg)`;
      el.style.opacity = '0';
    }

    if (this.scoreEl) this.scoreEl.textContent = this.score;

    this.relogio.depois(() => {
      const currentIdx = this.items.indexOf(item);
      if (currentIdx !== -1) {
        this.items.splice(currentIdx, 1);
      }
      if (el.parentNode) {
        el.style.display = 'none'; // Prevenção extra
        el.remove();
      }
    }, 200);
  }

  showScorePop(text, x, y, isPos) {
    const pop = document.createElement('div'); pop.className = `thiago-7-score-pop ${isPos ? 'pop-plus' : 'pop-minus'}`;
    pop.textContent = text; const rect = this.container.getBoundingClientRect();
    pop.style.left = (x - rect.left) + 'px'; pop.style.top = (y - rect.top) + 'px';
    this.container.appendChild(pop); this.relogio.depois(() => pop.remove(), 800);
  }

  updateComboUI() {
    if (!this.comboEl) return;
    if (this.combo >= 3) {
      this.comboEl.style.display = 'block';
      this.comboEl.textContent = `${this.combo} Combo (x${this.multiplier.toFixed(1)})`;
      this.comboEl.classList.remove('bump');
      requestAnimationFrame(() => {
        if (this.comboEl) this.comboEl.classList.add('bump');
      });
    } else {
      this.comboEl.style.display = 'none';
    }
  }

  resetCombo() { this.combo = 0; this.multiplier = 1; this.updateComboUI(); }

  takeDamage(amt) {
    this.health = Math.max(0, this.health - amt);
    if (this.healthEl) this.healthEl.style.width = this.health + '%';
    if (this.health < 30 && this.healthBarEl) this.healthBarEl.classList.add('thiago-7-health-low');
    if (this.damageFlashEl) { this.damageFlashEl.classList.add('active'); this.relogio.depois(() => this.damageFlashEl.classList.remove('active'), 100); }
    if (this.health <= 0) this.endGame();
  }

  endGame() {
    this.gameActive = false; this.items.forEach(it => it.el.remove()); this.items = [];
    if (this.overlayEl) {
      this.overlayEl.innerHTML = `<h2>${this.score >= 50 ? 'Missão Cumprida!' : 'Os corais sofreram!'}</h2><p>Pontos: <strong>${this.score}</strong></p><div class="thiago-7-actions"><button class="thiago-7-btn" id="t7-retry">Tentar Novamente</button><button class="thiago-7-btn thiago-7-btn--secondary" id="t7-finish">Finalizar</button></div>`;
      this.overlayEl.style.display = 'flex';
      this.overlayEl.querySelector('#t7-retry').onclick = () => { this.montar(); this.start(); };
      this.overlayEl.querySelector('#t7-finish').onclick = () => this.onGameEnd({ success: this.score >= 50, finalScore: this.score });
    }
  }

  // Pausa: o relógio da partida para, e com ele tudo o que estava agendado.
  pause() {
    if (this.pausado) return;
    this.pausado = true;
    this.relogio.pausar();
    cancelAnimationFrame(this.quadro);
  }

  resume() {
    if (!this.pausado) return;
    this.pausado = false;
    this.relogio.retomar();
    this.lastTime = this.relogio.agora();
    if (this.gameActive) this.quadro = requestAnimationFrame(this.boundLoop);
  }

  // Chamado pelo shell quando o jogador sai no meio da partida.
  destroy() {
    this.gameActive = false;
    cancelAnimationFrame(this.quadro);
    this.relogio.limpar();
  }
}
