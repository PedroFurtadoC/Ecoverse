// Missão 2: Resíduos eletrônicos na Bacia do Congo.
//
// Um resíduo cai do alto e o jogador escolhe, antes de ele tocar o solo, um
// dos três coletores do rodapé. São cinco ondas, cada uma mais rápida, com uma
// pausa entre elas para um fato sobre resíduo eletrônico. Acerto vale pontos
// (mais com combo); erro e resíduo que toca o solo custam uma vida. Vence quem
// chega ao fim da onda 5 com pelo menos uma vida.
//
// Contrato e exemplos: src/js/modules/minigames/README.md

import {
  CanvasMinigame,
  PersistenceStore,
  ScoreSystem,
  ComboSystem,
  LivesSystem,
  ParticleSystem,
} from '../gamekit.js';
import { criarHud } from '../shell/hud.js';
import { sprite, imagens } from '../shell/sprites.js';
import '../../../../css/components/minigame-andre-2.css';

/* ═══════════════════════════════════════════════════════════════════════
   Regras da partida
   ═══════════════════════════════════════════════════════════════════════ */
const VIDAS           = 5;
const PONTOS_ACERTO   = 10;
const ITENS_POR_ONDA  = 4;
const VOO_QUADROS     = 40;   // voo até o coletor (~0,67 s)
const PAUSA_ACERTO    = 45;
const PAUSA_ERRO      = 80;   // no erro a dica fica mais tempo na tela
const INTERVALO_QUADROS = 540; // pausa entre ondas: 9 s, ou até o "Continuar"

// Quadros (1/60 s) que o resíduo leva do alto até o solo, em cada onda. A
// distância é a da tela, então a pressa é a mesma em qualquer aparelho.
const ONDAS = [
  { queda: 400, nome: 'Devagar' },
  { queda: 320, nome: 'Moderado' },
  { queda: 255, nome: 'Rápido' },
  { queda: 195, nome: 'Urgente' },
  { queda: 150, nome: 'Crítico' },
];
const TOTAL = ONDAS.length * ITENS_POR_ONDA;

/* ── Resíduos ───────────────────────────────────────────────────────────
   coletor aponta para um id de COLETORES. O aviso aparece depois do acerto.
   ─────────────────────────────────────────────────────────────────────── */
const RESIDUOS = [
  { id: 'smartphone', src: 'waste-smartphone',       label: 'Smartphone',      coletor: 'eletronico',
    aviso: 'Contém ouro, cobre e cobalto, muito valiosos para reciclar!' },
  { id: 'monitor',    src: 'waste-tv',               label: 'Monitor',         coletor: 'eletronico',
    aviso: 'Telas antigas contêm chumbo: jamais quebre ou incinere!' },
  { id: 'headphones', src: 'waste-headphones',       label: 'Fone de Ouvido',  coletor: 'eletronico',
    aviso: 'Metais raros nos ímãs: a reciclagem recupera neodímio.' },
  { id: 'charger',    src: 'waste-charger',          label: 'Carregador/Cabo', coletor: 'eletronico',
    aviso: 'A carcaça de plástico é separada do fio de metal antes da reciclagem.' },
  { id: 'keyboard',   src: 'waste-keyboard',         label: 'Teclado',         coletor: 'eletronico',
    aviso: 'O plástico ABS do teclado é reciclável: não vai no coletor comum!' },
  { id: 'battery',    src: 'waste-battery',          label: 'Bateria',         coletor: 'perigoso',
    aviso: 'Pilhas e baterias têm metais que contaminam o solo e a água: descarte especial!' },
  { id: 'pesticide',  src: 'waste-pesticide-bottle', label: 'Pesticida',       coletor: 'perigoso',
    aviso: 'Pesticidas contaminam o solo e a água: descarte especial!' },
  { id: 'can',        src: 'waste-metal-can',        label: 'Lata de Metal',   coletor: 'metal',
    aviso: 'Latas de metal são altamente recicláveis: descarte no coletor certo!' },
  { id: 'nail',       src: 'waste-nail',             label: 'Prego',           coletor: 'metal',
    aviso: 'Pregos são feitos de aço, que é altamente reciclável!' },
];

/* ── Coletores ──────────────────────────────────────────────────────────
   Metal amarelo e perigoso laranja, pela CONAMA 275/2001. O de eletrônicos
   é o azul-petróleo do projeto. `cor` é o nome da cor, para quem não vê a
   tela; `brilho` é o realce de quando o coletor está em foco.
   ─────────────────────────────────────────────────────────────────────── */
const COLETORES = [
  { id: 'metal',      src: 'bin-metal',  label: 'Metal',      nome: 'metal',              cor: 'amarelo',       brilho: '#fff176' },
  { id: 'eletronico', src: 'bin-ewaste', label: 'Eletrônico', nome: 'resíduo eletrônico', cor: 'azul-petróleo', brilho: '#80cbc4' },
  { id: 'perigoso',   src: 'bin-hazard', label: 'Perigoso',   nome: 'resíduo perigoso',   cor: 'laranja',       brilho: '#ffcc80' },
];

/* ── Fatos das pausas entre ondas, um por pausa ─────────────────────────
   GEM 2024 é o Global E-waste Monitor 2024, da UNITAR e da ITU.
   ─────────────────────────────────────────────────────────────────────── */
const FATOS = [
  'Em 2022, o mundo gerou 62 milhões de toneladas de resíduos eletrônicos, um recorde (GEM 2024).',
  'Apenas 22% dos resíduos eletrônicos do mundo são reciclados formalmente (GEM 2024).',
  'Na África, menos de 1% dos resíduos eletrônicos gerados em 2022 foi reciclado formalmente (GEM 2024).',
  'Em 2022, 3,3 milhões de toneladas de resíduos eletrônicos saíram de países ricos para países de renda média e baixa sem controle (GEM 2024).',
];

/* O jogo só começa com todos os sprites já decodificados. */
export const MANIFESTO = {
  essenciais: imagens([...RESIDUOS, ...COLETORES].map((d) => d.src)),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }],
};

const FONTE = '"Outfit", system-ui, sans-serif';

function bezier2(t, p0, p1, p2) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

// Quebra um texto em linhas que cabem na largura, com a fonte já no contexto.
function quebrarLinhas(ctx, texto, largura) {
  const linhas = [];
  let linha = '';
  for (const palavra of texto.split(' ')) {
    const teste = linha ? `${linha} ${palavra}` : palavra;
    if (linha && ctx.measureText(teste).width > largura) {
      linhas.push(linha);
      linha = palavra;
    } else {
      linha = teste;
    }
  }
  if (linha) linhas.push(linha);
  return linhas;
}

export class Modulo2 extends CanvasMinigame {
  constructor(containerElement, onGameEnd, options = {}) {
    super(containerElement, onGameEnd, options);

    /** 'caindo': resíduo no ar, à espera da escolha. 'voando': a caminho do
     *  coletor. 'resultado': pausa curta com o acerto ou a dica.
     *  'intervalo': pausa entre ondas, com o fato. */
    this.estado    = 'caindo';
    /** @type {{ def: Object, queda: number, x: number, y: number }|null} */
    this.residuo   = null;
    this.onda      = 1;
    this.naOnda    = 0;
    this.vez       = 0;
    this.voo       = null;
    this.progressoVoo = 0;
    this.pausa     = 0;
    this.intervalo = 0;
    this.acertou   = false;
    /** Coletor certo do último erro ou do último resíduo que caiu. */
    this.dica      = null;
    /** Faixa de texto do alto: { texto, tipo: 'acerto'|'erro'|'info' }. */
    this.faixa     = { texto: 'Escolha o coletor antes que o resíduo toque o solo.', tipo: 'info' };
    this.emFoco    = -1;
    this.fumaca    = [];
    /** Textos que sobem e somem: pontos do acerto, "Tocou o solo!". */
    this.flutuantes = [];

    this.acertos   = 0;
    /** Erros da partida, para o resumo: resíduo, coletor certo e se caiu. */
    this.erros     = [];

    this.geo       = null;
    this.fundo     = null;
    this._store    = new PersistenceStore('m2');
  }

  _imagem(src) {
    return this.recursos?.imagem(sprite(src)) ?? null;
  }

  /* ── Encaixe na tela ────────────────────────────────────────────── */

  // Três coletores numa fileira no rodapé, onde o polegar alcança. Em cima,
  // uma faixa para o aviso do último resíduo; no meio, o céu por onde ele cai.
  _calcularGeometria() {
    const { W, H } = this;
    const deitado = W >= H * 1.1;
    const margem  = Math.max(8, W * 0.02);
    const passo   = Math.min((W - margem * 2) / COLETORES.length, 280);
    const inicio  = (W - passo * COLETORES.length) / 2;
    const rotulo  = Math.round(Math.max(12, Math.min(18, passo * 0.12)));
    const lado    = Math.max(40, Math.min(passo * 0.62, H * (deitado ? 0.22 : 0.15), 150));
    const altura  = lado + rotulo + 14;
    const base    = H - Math.max(4, H * 0.015);
    const topoColetores = base - altura;

    const textoFaixa = Math.round(Math.max(12, Math.min(17, W * 0.032, H * 0.04)));
    const faixa      = Math.round(textoFaixa * 1.3 * 2 + 12);
    const solo       = topoColetores - 4;
    const zona       = solo - faixa;
    const texto      = Math.round(Math.max(13, Math.min(20, W * 0.03, zona * 0.09)));
    const tamanho    = Math.max(40, Math.min(W * 0.18, zona * 0.3, 120));

    const coletores = COLETORES.map((def, i) => ({
      def,
      x: inicio + passo * (i + 0.5),
      y: topoColetores + 4 + lado / 2,
      lado,
      // Área de toque: a célula inteira, sem sobreposição com as vizinhas.
      celula: { x: inicio + passo * i, y: topoColetores, w: passo, h: altura },
    }));

    this.geo = {
      coletores,
      rotulo,
      textoFaixa,
      faixa,
      solo,
      texto,
      tamanho,
      // O nome vai acima do resíduo, então ele nasce abaixo da faixa e do nome.
      inicioY: faixa + texto + 8 + tamanho / 2,
      fimY: solo - tamanho / 2,
      horizonte: faixa + zona * 0.42,
    };
  }

  aoRedimensionar() {
    this._calcularGeometria();
    this.fundo = null;
    this._posicionarBotoes();
    if (this.residuo && this.estado === 'caindo') this._posicionarResiduo();
  }

  /* ── Montagem ───────────────────────────────────────────────────── */
  // Deixa a tela, os controles e o primeiro resíduo prontos, sem contar tempo.
  montar() {
    this.container.innerHTML = `
      <div class="mg-jogo m2-jogo">
        <div class="mg-jogo__area m2-area">
          <canvas class="m2-canvas" aria-hidden="true"></canvas>
          <div class="m2-coletores" role="group" aria-label="Coletores"></div>
          <div class="m2-intervalo" hidden>
            <div class="m2-intervalo__cartao" role="group" aria-labelledby="m2-intervalo-titulo">
              <p class="m2-intervalo__titulo" id="m2-intervalo-titulo"></p>
              <p class="m2-intervalo__fato"></p>
              <div class="m2-intervalo__trilho" aria-hidden="true"><div class="m2-intervalo__barra"></div></div>
              <button type="button" class="mg-botao mg-botao--principal m2-continuar">Continuar</button>
            </div>
          </div>
        </div>
      </div>`;
    this.raiz = this.container.querySelector('.m2-jogo');

    const area = this.container.querySelector('.m2-area');
    this.hud = criarHud(this.raiz, {
      objetivo: `Separe os ${TOTAL} resíduos sem perder as ${VIDAS} vidas`,
      itens: [
        { id: 'onda', rotulo: 'Onda', valor: `1 de ${ONDAS.length}` },
        { id: 'pontos', rotulo: 'Pontos', valor: '0' },
        { id: 'combo', rotulo: 'Combo', valor: '×1' },
      ],
      vidas: VIDAS,
    });
    this.raiz.insertBefore(this.hud.el, area);

    // Cada coletor é um botão de verdade por cima do desenho: recebe toque,
    // clique, Tab e leitor de tela sem depender de acertar um ponto do canvas.
    this.botoes = COLETORES.map((def, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'm2-coletor';
      botao.dataset.coletor = def.id;
      botao.setAttribute('aria-label', `Coletor de ${def.nome}, ${def.cor}. Tecla ${i + 1}`);
      botao.addEventListener('click', () => this._arremessar(i));
      botao.addEventListener('pointerenter', () => { this.emFoco = i; });
      botao.addEventListener('pointerleave', () => { if (this.emFoco === i) this.emFoco = -1; });
      botao.addEventListener('focus', () => { this.emFoco = i; });
      botao.addEventListener('blur', () => { if (this.emFoco === i) this.emFoco = -1; });
      return botao;
    });
    this.container.querySelector('.m2-coletores').append(...this.botoes);

    this.painel = {
      caixa: this.container.querySelector('.m2-intervalo'),
      titulo: this.container.querySelector('.m2-intervalo__titulo'),
      fato: this.container.querySelector('.m2-intervalo__fato'),
      barra: this.container.querySelector('.m2-intervalo__barra'),
      continuar: this.container.querySelector('.m2-continuar'),
    };
    this.painel.continuar.addEventListener('click', () => this._fecharIntervalo());

    this.lives = new LivesSystem(VIDAS);
    // Sem queda por demora (0): quem pressiona é o resíduo caindo.
    this.combo = new ComboSystem(
      [{ min: 6, multiplier: 3 }, { min: 3, multiplier: 2 }, { min: 0, multiplier: 1 }],
      0,
    );
    this.score = new ScoreSystem(this._store, 'best_score', this.combo);
    this.parts = new ParticleSystem();
    this.score.on('changed', (pontos) => this.hud.definir('pontos', pontos));
    this.lives.on('changed', (vidas) => this.hud.vidas(vidas));

    this._encaixarCanvas(this.container.querySelector('.m2-canvas'));

    // Teclas 1 a 3 escolhem o coletor de qualquer lugar da tela; Enter
    // encerra a pausa entre ondas.
    this._listen(window, 'keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.key === 'Enter' && this.estado === 'intervalo') {
        e.preventDefault();
        this._fecharIntervalo();
        return;
      }
      const indice = Number(e.key) - 1;
      if (!Number.isInteger(indice) || indice < 0 || indice >= COLETORES.length) return;
      e.preventDefault();
      this._arremessar(indice);
    });

    this.raiz.dataset.onda = '1';
    this._proximoResiduo();
    this._montado = true;
    this.draw();
  }

  /* ── Start ──────────────────────────────────────────────────────── */
  start() {
    if (!this._montado) this.montar();
    this.gameActive = true;
    this.hud.anunciar(`Onda 1 de ${ONDAS.length}. Resíduo: ${this.residuo.def.label}`);
    this.gameLoop();
  }

  _posicionarBotoes() {
    if (!this.botoes || !this.geo) return;
    this.geo.coletores.forEach(({ celula }, i) => {
      const estilo = this.botoes[i].style;
      estilo.left   = `${(celula.x / this.W) * 100}%`;
      estilo.top    = `${(celula.y / this.H) * 100}%`;
      estilo.width  = `${(celula.w / this.W) * 100}%`;
      estilo.height = `${(celula.h / this.H) * 100}%`;
    });
    // O grupo de botões acompanha o canvas, que pode não ocupar a área toda.
    const grupo = this.botoes[0].parentElement;
    grupo.style.width = `${this.W}px`;
    grupo.style.height = `${this.H}px`;
  }

  _mudarEstado(estado) {
    this.estado = estado;
    this.raiz.dataset.estado = estado;
  }

  /* ── Resíduo da vez ─────────────────────────────────────────────── */
  _proximoResiduo() {
    const def = RESIDUOS[Math.floor(Math.random() * RESIDUOS.length)];
    this.residuo = { def, queda: 0, x: 0, y: 0 };
    this._posicionarResiduo();
    this.voo  = null;
    this.dica = null;
    this.vez++;
    this.naOnda++;
    this._mudarEstado('caindo');

    // Estado legível de fora do canvas: leitor de tela e testes sabem qual é
    // o resíduo da vez sem enxergar o desenho.
    this.raiz.dataset.vez  = String(this.vez);
    this.raiz.dataset.item = def.id;
    if (this.gameActive) this.hud.anunciar(`Resíduo: ${def.label}`);
  }

  _posicionarResiduo() {
    const { inicioY, fimY } = this.geo;
    this.residuo.x = this.W / 2;
    this.residuo.y = inicioY + (fimY - inicioY) * this.residuo.queda;
  }

  _arremessar(indice) {
    if (!this.gameActive || this.pausado || this.estado !== 'caindo') return;
    const alvo = this.geo.coletores[indice];
    const { x, y } = this.residuo;
    this.voo = {
      alvo,
      inicio: { x, y },
      controle: { x: (x + alvo.x) / 2, y: Math.min(y, alvo.y) - this.H * 0.12 },
      fim: { x: alvo.x, y: alvo.y },
    };
    this.progressoVoo = 0;
    this._mudarEstado('voando');
  }

  /* ── Update ─────────────────────────────────────────────────────── */
  update() {
    this.parts.update();
    this._atualizarFumaca();
    for (const f of this.flutuantes) {
      if (!this.movimentoReduzido) f.y -= 0.8;
      f.vida--;
    }
    this.flutuantes = this.flutuantes.filter((f) => f.vida > 0);

    if (this.estado === 'caindo') {
      this.residuo.queda += 1 / ONDAS[this.onda - 1].queda;
      this._posicionarResiduo();
      if (this.residuo.queda >= 1) this._caiuNoSolo();
    } else if (this.estado === 'voando') {
      this.progressoVoo += 1 / VOO_QUADROS;
      if (this.progressoVoo >= 1) {
        this._avaliar();
      } else {
        const ponto = bezier2(this.progressoVoo, this.voo.inicio, this.voo.controle, this.voo.fim);
        this.residuo.x = ponto.x;
        this.residuo.y = ponto.y;
      }
    } else if (this.estado === 'resultado') {
      this.pausa--;
      if (this.pausa <= 0) this._seguir();
    } else if (this.estado === 'intervalo') {
      this.intervalo--;
      this.painel.barra.style.transform = `scaleX(${Math.max(0, this.intervalo / INTERVALO_QUADROS)})`;
      if (this.intervalo <= 0) this._fecharIntervalo();
    }
  }

  // Depois do resultado: próximo resíduo, pausa entre ondas ou fim.
  _seguir() {
    if (this.naOnda < ITENS_POR_ONDA) { this._proximoResiduo(); return; }
    if (this.onda >= ONDAS.length) { this._encerrar(); return; }
    this._abrirIntervalo();
  }

  _avaliar() {
    const { def } = this.residuo;
    const coletor = this.voo.alvo.def;
    const { x, y } = this.voo.fim;

    if (def.coletor === coletor.id) {
      this.combo.increment();
      const pontos = this.score.add(PONTOS_ACERTO, true);
      this.acertos++;
      this.acertou = true;
      if (!this.movimentoReduzido) this.parts.spawnRadial(x, y, '#7df0c8', 10, 2, 5, 3, 7);
      this._flutuar(x, y - this.voo.alvo.lado * 0.6, `+${pontos}`, '#7df0c8');
      this.hud.definir('combo', `×${this.combo.getMultiplier()}`);
      this.faixa = { texto: `${def.label}: ${def.aviso}`, tipo: 'acerto' };
      this.hud.anunciar(`Certo: ${def.label} vai no coletor de ${coletor.nome}. Mais ${pontos} pontos. ${def.aviso}`);
      this._entrarEmResultado(PAUSA_ACERTO);
    } else {
      const certo = COLETORES.find((c) => c.id === def.coletor);
      this.erros.push({ residuo: def.label, coletor: certo.nome, caiu: false });
      this.dica = this.geo.coletores.find((c) => c.def.id === def.coletor);
      if (!this.movimentoReduzido) this.parts.spawnRadial(x, y, '#ff5252', 8, 2, 4, 3, 6);
      this.faixa = { texto: `${def.label} vai no coletor de ${certo.nome}.`, tipo: 'erro' };
      this.hud.anunciar(`Errado. ${def.label} vai no coletor de ${certo.nome}, o ${certo.cor}.`);
      this._perderVida();
    }
  }

  // O resíduo tocou o solo sem ser separado: é um erro como outro qualquer,
  // e a dica é a do resíduo que caiu.
  _caiuNoSolo() {
    const { def } = this.residuo;
    const certo = COLETORES.find((c) => c.id === def.coletor);
    this.erros.push({ residuo: def.label, coletor: certo.nome, caiu: true });
    this.voo  = null;
    this.dica = this.geo.coletores.find((c) => c.def.id === def.coletor);
    this._flutuar(this.W / 2, this.geo.solo - this.geo.tamanho * 0.8, 'Tocou o solo!', '#ffb74d');
    this.faixa = { texto: `${def.label} tocou o solo. Ia no coletor de ${certo.nome}.`, tipo: 'erro' };
    this.hud.anunciar(`${def.label} tocou o solo. Ia no coletor de ${certo.nome}, o ${certo.cor}.`);
    this._perderVida();
  }

  _flutuar(x, y, texto, cor) {
    this.flutuantes.push({ x, y, texto, cor, vida: 60 });
  }

  _perderVida() {
    this.combo.breakCombo();
    this.hud.definir('combo', '×1');
    this.acertou = false;
    this.lives.lose();
    this._entrarEmResultado(PAUSA_ERRO);
    // Sem vidas, a derrota é na hora: nada mais corre depois disso.
    if (this.lives.isDepleted()) {
      this.draw();
      this._encerrar();
    }
  }

  _entrarEmResultado(quadros) {
    this.pausa   = quadros;
    this.residuo = null;
    this.hud.progresso(this.vez / TOTAL);
    this._mudarEstado('resultado');
  }

  /* ── Pausa entre ondas ──────────────────────────────────────────── */
  // Pausa de verdade: nada cai, nada conta e os coletores não respondem.
  _abrirIntervalo() {
    const fato = FATOS[(this.onda - 1) % FATOS.length];
    this.intervalo = INTERVALO_QUADROS;
    this.voo  = null;
    this.dica = null;
    this._mudarEstado('intervalo');
    this.painel.titulo.textContent = `Onda ${this.onda} concluída. A próxima é mais rápida.`;
    this.painel.fato.textContent = fato;
    this.painel.barra.style.transform = 'scaleX(1)';
    this.painel.caixa.hidden = false;
    this.botoes.forEach((b) => b.setAttribute('aria-disabled', 'true'));
    this.painel.continuar.focus({ preventScroll: true });
    this.hud.anunciar(`Onda ${this.onda} concluída. ${fato}`);
  }

  _fecharIntervalo() {
    if (!this.gameActive || this.pausado || this.estado !== 'intervalo') return;
    const tinhaFoco = this.painel.caixa.contains(document.activeElement);
    this.painel.caixa.hidden = true;
    this.botoes.forEach((b) => b.removeAttribute('aria-disabled'));
    if (tinhaFoco) this.container.focus?.({ preventScroll: true });

    this.onda++;
    this.naOnda = 0;
    this.raiz.dataset.onda = String(this.onda);
    this.hud.definir('onda', `${this.onda} de ${ONDAS.length}`);
    this.faixa = { texto: `Onda ${this.onda} de ${ONDAS.length}: ${ONDAS[this.onda - 1].nome}.`, tipo: 'info' };
    this.hud.anunciar(`Onda ${this.onda} de ${ONDAS.length}.`);
    this._proximoResiduo();
  }

  /* ── Fumaça das chaminés (enfeite) ──────────────────────────────── */
  _atualizarFumaca() {
    if (this.movimentoReduzido) { this.fumaca.length = 0; return; }
    const { horizonte } = this.geo;
    if (Math.random() < 0.15) {
      this.fumaca.push({
        x: this.W * (0.2 + Math.random() * 0.6),
        y: horizonte - this.H * 0.06,
        vx: (Math.random() - 0.5) * 0.5,
        vy: -(0.35 + Math.random() * 0.5),
        r: 4 + Math.random() * 6,
        alpha: 0.3 + Math.random() * 0.2,
      });
    }
    for (const p of this.fumaca) {
      p.x += p.vx; p.y += p.vy; p.r += 0.18; p.alpha -= 0.005;
    }
    this.fumaca = this.fumaca.filter((p) => p.alpha > 0 && p.y > 0);
  }

  /* ── Desenho ────────────────────────────────────────────────────── */

  // Céu poluído, chaminés, a mata e o solo não mudam: são desenhados uma vez
  // e guardados.
  _desenharFundo(ctx) {
    const { W, H } = this;
    const { horizonte, solo, faixa } = this.geo;

    if (!this.fundo) {
      const tela = document.createElement('canvas');
      tela.width  = Math.round(W * this._dpr);
      tela.height = Math.round(H * this._dpr);
      const c = tela.getContext('2d');
      c.scale(this._dpr, this._dpr);

      // Fim de tarde com fumaça: o céu esquenta perto do horizonte.
      const ceu = c.createLinearGradient(0, 0, 0, horizonte);
      ceu.addColorStop(0, '#0b2230');
      ceu.addColorStop(0.5, '#1c4a45');
      ceu.addColorStop(0.82, '#7a5a2a');
      ceu.addColorStop(1, '#c9772a');
      c.fillStyle = ceu;
      c.fillRect(0, 0, W, H);

      const alturaCeu = horizonte - faixa;

      // Sol baixo, atrás da fumaça
      const sol = c.createRadialGradient(W * 0.72, horizonte, 0, W * 0.72, horizonte, alturaCeu * 0.9);
      sol.addColorStop(0, 'rgba(255, 196, 110, 0.75)');
      sol.addColorStop(0.35, 'rgba(255, 150, 70, 0.28)');
      sol.addColorStop(1, 'rgba(255, 150, 70, 0)');
      c.fillStyle = sol;
      c.fillRect(0, 0, W, horizonte);

      // Chaminés industriais, com a boca acesa
      for (const [px, pw, ph] of [[0.2, 0.04, 0.5], [0.35, 0.03, 0.4], [0.6, 0.04, 0.45], [0.76, 0.032, 0.56]]) {
        const largura = Math.max(10, W * pw);
        const topo = horizonte - alturaCeu * ph;
        c.fillStyle = '#16211f';
        c.fillRect(W * px - largura / 2, topo, largura, alturaCeu * ph);
        c.fillStyle = '#e0752a';
        c.fillRect(W * px - largura / 2, topo, largura, Math.max(3, alturaCeu * 0.02));
      }

      // Mata da Bacia do Congo em duas camadas. Sequência fixa, para ela não
      // mudar de forma quando a tela muda de tamanho.
      const passo = Math.max(14, W * 0.042);
      for (const [cor, deslocamento, escala] of [['#1d5140', passo / 2, 1.25], ['#0f2f24', 0, 1]]) {
        c.fillStyle = cor;
        for (let i = 0, tx = -deslocamento; tx < W; i++, tx += passo) {
          const th = alturaCeu * escala * (0.16 + ((i * 37) % 10) / 50);
          const tw = passo * (0.9 + ((i * 53) % 10) / 22);
          c.beginPath();
          c.moveTo(tx + tw / 2, horizonte - th);
          c.quadraticCurveTo(tx + tw * 1.02, horizonte - th * 0.35, tx + tw, horizonte);
          c.lineTo(tx, horizonte);
          c.quadraticCurveTo(tx - tw * 0.02, horizonte - th * 0.35, tx + tw / 2, horizonte - th);
          c.closePath();
          c.fill();
        }
      }

      // Solo de terra batida
      const chao = c.createLinearGradient(0, horizonte, 0, H);
      chao.addColorStop(0, '#3a3a22');
      chao.addColorStop(0.5, '#2a2616');
      chao.addColorStop(1, '#16130b');
      c.fillStyle = chao;
      c.fillRect(0, horizonte, W, H - horizonte);

      // Reflexo do fim de tarde no chão
      const reflexo = c.createLinearGradient(0, horizonte, 0, solo);
      reflexo.addColorStop(0, 'rgba(255, 150, 70, 0.22)');
      reflexo.addColorStop(1, 'rgba(255, 150, 70, 0)');
      c.fillStyle = reflexo;
      c.fillRect(0, horizonte, W, solo - horizonte);

      // A linha do solo: onde o resíduo que ninguém separa vai parar.
      c.strokeStyle = 'rgba(255, 183, 77, 0.45)';
      c.lineWidth = 2;
      c.setLineDash([10, 8]);
      c.beginPath();
      c.moveTo(0, solo);
      c.lineTo(W, solo);
      c.stroke();
      c.setLineDash([]);

      // Faixa do aviso, no alto
      c.fillStyle = 'rgba(0, 0, 0, 0.45)';
      c.fillRect(0, 0, W, faixa);

      this.fundo = tela;
    }
    ctx.drawImage(this.fundo, 0, 0, W, H);

    if (this.fumaca.length) {
      ctx.save();
      ctx.fillStyle = '#5f6b63';
      for (const p of this.fumaca) {
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _desenharFaixa(ctx) {
    const { faixa, textoFaixa } = this.geo;
    const { texto, tipo } = this.faixa;
    const marca = tipo === 'acerto' ? '✓ ' : tipo === 'erro' ? '✗ ' : '';
    ctx.save();
    ctx.font = `700 ${textoFaixa}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tipo === 'acerto' ? '#a7f3d0' : tipo === 'erro' ? '#ffcc80' : '#e0f2e9';
    let tamanho = textoFaixa;
    let linhas = quebrarLinhas(ctx, marca + texto, this.W - 24);
    // Texto que não cabe em duas linhas encolhe, até o mínimo de 12 px.
    while (linhas.length > 2 && tamanho > 12) {
      tamanho--;
      ctx.font = `700 ${tamanho}px ${FONTE}`;
      linhas = quebrarLinhas(ctx, marca + texto, this.W - 16);
    }
    const altura = tamanho * 1.2;
    const topo = faixa / 2 - (altura * (linhas.length - 1)) / 2;
    linhas.forEach((linha, i) => ctx.fillText(linha, this.W / 2, topo + altura * i));
    ctx.restore();
  }

  _desenharColetores(ctx) {
    const { coletores, rotulo } = this.geo;
    const ativos = this.estado === 'caindo';
    coletores.forEach((c, i) => {
      const emFoco = this.emFoco === i && ativos;
      const lado = c.lado * (emFoco ? 1.08 : 1);
      ctx.save();
      if (!ativos && this.estado === 'intervalo') ctx.globalAlpha = 0.45;
      if (emFoco) { ctx.shadowColor = c.def.brilho; ctx.shadowBlur = 22; }
      const img = this._imagem(c.def.src);
      if (img) ctx.drawImage(img, c.x - lado / 2, c.y - lado / 2, lado, lado);
      ctx.shadowBlur = 0;

      ctx.fillStyle = emFoco ? '#ffffff' : '#d7f0e0';
      ctx.font = `700 ${rotulo}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.def.label, c.x, c.y + c.lado / 2 + 3);

      // Número da tecla, no canto de cima do coletor
      const r = Math.max(9, rotulo * 0.62);
      const bx = Math.max(c.celula.x + r + 2, c.x - c.lado / 2 - r * 0.4);
      const by = c.y - c.lado / 2 + r;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(12, Math.round(r * 1.2))}px ${FONTE}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), bx, by + 1);
      ctx.restore();
    });
  }

  _desenharResiduo(ctx) {
    if (!this.residuo) return;
    const { tamanho, texto } = this.geo;
    const r = this.residuo;
    const caindo = this.estado === 'caindo';
    const img = this._imagem(r.def.src);
    const reduzido = this.movimentoReduzido;

    ctx.save();
    ctx.translate(r.x, r.y);
    if (caindo && !reduzido) ctx.rotate(Math.sin(r.queda * 18) * 0.1);
    if (this.estado === 'voando') {
      const escala = 1 - this.progressoVoo * 0.45;
      ctx.scale(escala, escala);
      if (!reduzido) ctx.rotate(this.progressoVoo * Math.PI * 2);
    }
    if (img) ctx.drawImage(img, -tamanho / 2, -tamanho / 2, tamanho, tamanho);
    ctx.restore();

    if (!caindo) return;

    // Nome do resíduo, acima dele. Perto do solo o nome fica laranja e ganha
    // uma seta, para o aviso não depender só da cor.
    const perto = r.queda > 0.75;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = perto ? '#ffb74d' : '#ffffff';
    ctx.font = `700 ${texto}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(perto ? `${r.def.label} ↓` : r.def.label, r.x, r.y - tamanho / 2 - 4);
    ctx.restore();
  }

  _desenharResultado(ctx) {
    if (this.estado !== 'resultado') return;
    const alfa = Math.min(1, this.pausa / 20);

    if (this.voo) {
      ctx.save();
      ctx.globalAlpha = alfa;
      ctx.font = `800 ${Math.round(this.voo.alvo.lado * 0.6)}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.acertou ? '#7df0c8' : '#ff5252';
      ctx.fillText(this.acertou ? '✓' : '✗', this.voo.fim.x, this.voo.fim.y);
      ctx.restore();
    }

    // No erro, o coletor certo ganha um contorno; o nome dele está na faixa.
    if (this.dica) {
      const d = this.dica.celula;
      ctx.save();
      ctx.globalAlpha = alfa;
      ctx.strokeStyle = '#7df0c8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(d.x + 3, d.y + 1, d.w - 6, d.h - 3);
      ctx.stroke();
      ctx.restore();
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    this._desenharFundo(ctx);
    this._desenharFaixa(ctx);
    this._desenharColetores(ctx);
    this._desenharResiduo(ctx);
    this._desenharResultado(ctx);
    this.parts.draw(ctx);
    this._desenharFlutuantes(ctx);
  }

  _desenharFlutuantes(ctx) {
    if (!this.flutuantes.length) return;
    ctx.save();
    ctx.font = `800 ${this.geo.texto + 2}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 4;
    for (const f of this.flutuantes) {
      ctx.globalAlpha = Math.min(1, f.vida / 20);
      ctx.fillStyle = f.cor;
      ctx.fillText(f.texto, f.x, f.y);
    }
    ctx.restore();
  }

  /* ── Fim de partida ─────────────────────────────────────────────── */

  // A base pede um endGame(); aqui ele é o mesmo fechamento de sempre.
  endGame() { this._encerrar(); }

  _encerrar() {
    if (!this.gameActive) return;
    this.gameActive = false;
    this.stopLoop();
    this._mudarEstado('fim');
    this.painel.caixa.hidden = true;

    const pontos   = this.score.score;
    const semVidas = this.lives.isDepleted();
    const venceu   = !semVidas;
    const recorde  = this.score.saveRecord() && pontos > 0;
    if (venceu) this._store.setBool('completed', true);

    const separados = this.acertos + this.erros.length;
    const maiorMultiplicador = this.combo.maxCombo >= 6 ? 3 : this.combo.maxCombo >= 3 ? 2 : 1;
    this.finishGame(venceu, pontos, {
      titulo: venceu ? 'Congo mais seguro!' : 'As vidas acabaram.',
      numeros: [
        ['Pontos', pontos],
        ['Acertos', `${this.acertos} de ${separados}`],
        ['Onda', `${this.onda} de ${ONDAS.length}`],
        ['Maior combo', `×${maiorMultiplicador}`],
      ],
      consequencia: this._consequencia(),
      recorde,
    });
  }

  // O que as escolhas desta partida significaram, em uma ou duas frases.
  _consequencia() {
    const frases = [];
    if (this.acertos > 0) {
      frases.push(this.acertos === 1
        ? '1 resíduo foi para o coletor certo e não ficou no solo.'
        : `${this.acertos} resíduos foram para o coletor certo e não ficaram no solo.`);
    }
    const caidos = this.erros.filter((e) => e.caiu).length;
    if (caidos > 0) {
      frases.push(caidos === 1 ? '1 tocou o solo sem ser separado.' : `${caidos} tocaram o solo sem ser separados.`);
    }
    // Até três resíduos diferentes, para lembrar onde cada um vai.
    const lembretes = [...new Map(this.erros.map((e) => [e.residuo, e])).values()].slice(0, 3)
      .map((e) => `${e.residuo.toLowerCase()} vai no coletor de ${e.coletor}`);
    if (lembretes.length) frases.push(`Para lembrar: ${lembretes.join('; ')}.`);
    return frases.join(' ');
  }
}
