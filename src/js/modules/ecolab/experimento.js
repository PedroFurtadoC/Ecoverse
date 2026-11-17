// EcoLab: um experimento. A mesma classe serve às três mecânicas do
// catálogo (classificar, ordenar e decidir); quem diz qual é o experimento
// é opcoes.experimento.
//
// Não há relógio: o laboratório é para pensar, e nada acontece sem uma
// escolha do jogador. Pausar só bloqueia as escolhas.
//
// Contrato de ciclo de vida: src/js/modules/minigames/README.md

import { EXPERIMENTOS, experimentoPorId, tamanhoDoExperimento } from './catalogo.js';
import { estrelasPorErros, estrelasPorRastro, MAX_ESTRELAS } from './progresso.js';
import { criarHud } from '../minigames/shell/hud.js';
import { sprite, imagens } from '../minigames/shell/sprites.js';
import { icone } from './icones.js';
import '../../../css/components/ecolab.css';

const spritesDoCatalogo = EXPERIMENTOS.flatMap((e) => [...(e.alvos ?? []), ...(e.itens ?? [])])
  .map((x) => x.sprite)
  .filter(Boolean);

export const MANIFESTO = {
  essenciais: imagens(spritesDoCatalogo),
  opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }]
};

export const desenhoDeEstrelas = (n) => '★'.repeat(n) + '☆'.repeat(MAX_ESTRELAS - n);

function criar(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function botao(classe, aoClicar) {
  const b = criar('button', classe);
  b.type = 'button';
  b.addEventListener('click', aoClicar);
  return b;
}

// Embaralha até a ordem sair diferente da certa: um experimento de ordenar
// que já começa resolvido não ensina nada.
export function embaralharSemAcertar(lista, sortear = Math.random) {
  if (lista.length < 2) return [...lista];
  let copia;
  do {
    copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(sortear() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
  } while (copia.every((x, i) => x === lista[i]));
  return copia;
}

function listaEmTexto(partes, limite = 3) {
  const mostradas = partes.slice(0, limite);
  const resto = partes.length - mostradas.length;
  if (resto > 0) mostradas.push(`mais ${resto}`);
  if (mostradas.length === 1) return mostradas[0];
  return `${mostradas.slice(0, -1).join('; ')} e ${mostradas.at(-1)}`;
}

const minuscula = (texto) => texto.charAt(0).toLowerCase() + texto.slice(1);

const ROTULO_DA_VEZ = { classificar: 'Item', ordenar: 'Passo', decidir: 'Situação' };
// No celular e no tablet as dicas não falam de teclado.
const NO_TOQUE = () => window.matchMedia('(pointer: coarse)').matches;

export class Experimento {
  constructor(area, aoFim, opcoes = {}) {
    this.area = area;
    this.aoFim = aoFim;
    this.experimento = experimentoPorId(opcoes.experimento);
    if (!this.experimento) throw new Error(`EcoLab: experimento desconhecido (${opcoes.experimento})`);
    this.mecanica = this.experimento.mecanica;
    this.total = tamanhoDoExperimento(this.experimento);
    this.vez = 0;
    this.erros = 0;
    this.rastro = 0;
    this.acertosDePrimeira = 0;
    this.errosDoItem = 0;
    this.itensComErro = [];
    this.cedoDemais = [];
    this.escolhas = [];
    this.jogando = false;
    this.pausado = false;
    this.encerrado = false;
    this.movimentoReduzido = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.aoTeclar = (e) => this._tecla(e);
  }

  montar() {
    if (this.raiz) return;
    const raiz = criar('div', `mg-jogo eco-jogo eco-jogo--${this.mecanica}`);
    raiz.dataset.mecanica = this.mecanica;
    raiz.dataset.experimento = this.experimento.id;
    raiz.dataset.total = String(this.total);
    if (this.movimentoReduzido) raiz.dataset.movimento = 'reduzido';
    this.raiz = raiz;

    this.hud = criarHud(raiz, {
      objetivo: this.experimento.objetivo,
      itens: [
        { id: 'vez', rotulo: ROTULO_DA_VEZ[this.mecanica], valor: `1 de ${this.total}` },
        ...(this.mecanica === 'decidir' ? [] : [{ id: 'erros', rotulo: 'Erros', valor: '0' }])
      ]
    });
    // A área é o contêiner das consultas de tamanho; a mesa, dentro dela, é
    // quem muda de arranjo (um contêiner não pode estilizar a si mesmo).
    const area = criar('div', 'mg-jogo__area eco-area');
    this.palco = criar('div', 'eco-mesa');
    area.append(this.palco);
    raiz.append(area);
    this.area.replaceChildren(raiz);

    if (this.mecanica === 'classificar') this._montarClassificar();
    else if (this.mecanica === 'ordenar') this._montarOrdenar();
    else this._montarDecidir();

    this._estado('pronto');
    document.addEventListener('keydown', this.aoTeclar);
  }

  start() {
    if (!this.raiz) this.montar();
    this.jogando = true;
    this._estado('escolhendo');
    this.hud.anunciar(this._anuncioDaVez());
  }

  pause() { this.pausado = true; }

  resume() { this.pausado = false; }

  destroy() {
    this.encerrado = true;
    this.jogando = false;
    document.removeEventListener('keydown', this.aoTeclar);
  }

  _estado(nome) {
    this.raiz.dataset.estado = nome;
  }

  _podeEscolher() {
    return this.jogando && !this.pausado && !this.encerrado && this.raiz.dataset.estado === 'escolhendo';
  }

  _tecla(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || !/^[1-9]$/.test(e.key)) return;
    if (!this._podeEscolher()) return;
    const i = Number(e.key) - 1;
    if (this.mecanica === 'classificar' && this.experimento.alvos[i]) {
      e.preventDefault();
      this._escolherAlvo(this.experimento.alvos[i].id);
    } else if (this.mecanica === 'decidir' && this._situacao().opcoes[i]) {
      e.preventDefault();
      this._escolherOpcao(i);
    }
  }

  // A caixa de retorno fica sempre na tela, com uma dica enquanto ninguém
  // escolheu: assim a tela não pula quando a explicação aparece.
  _criarRetorno() {
    const caixa = criar('div', 'eco-retorno');
    this.retornoIcone = criar('span', 'eco-retorno__icone');
    this.retornoIcone.setAttribute('aria-hidden', 'true');
    const corpo = criar('div', 'eco-retorno__corpo');
    this.retornoTitulo = criar('p', 'eco-retorno__titulo');
    this.retornoTexto = criar('p', 'eco-retorno__texto');
    corpo.append(this.retornoTitulo, this.retornoTexto);
    this.botaoSeguir = botao('eco-retorno__seguir', () => this._seguir());
    this.botaoSeguir.hidden = true;
    caixa.append(this.retornoIcone, corpo, this.botaoSeguir);
    this.retorno = caixa;
    return caixa;
  }

  _retorno(tipo, titulo, texto, { seguir = null } = {}) {
    const ICONES = { dica: '?', certo: '✓', errado: '✕', rastro: '+' };
    this.retorno.dataset.tipo = tipo;
    this.retornoIcone.textContent = ICONES[tipo];
    this.retornoTitulo.textContent = titulo;
    this.retornoTexto.textContent = texto;
    this.retornoTexto.scrollTop = 0;
    this.botaoSeguir.hidden = !seguir;
    if (seguir) this.botaoSeguir.textContent = seguir;
    if (tipo !== 'dica' && !this.movimentoReduzido) {
      this.retorno.classList.remove('eco-retorno--entra');
      void this.retorno.offsetWidth;
      this.retorno.classList.add('eco-retorno--entra');
    }
  }

  _pedirParaSeguir() {
    this._estado('explicando');
    this.botaoSeguir.focus({ preventScroll: true });
  }

  _rotuloDoSeguir() {
    return this.vez >= this.total - 1 ? 'Ver resultado' : 'Próximo';
  }

  _seguir() {
    if (this.encerrado || this.pausado || this.raiz.dataset.estado !== 'explicando') return;
    if (this.mecanica === 'ordenar' || this.vez >= this.total - 1) {
      this._terminar();
      return;
    }
    this.vez++;
    if (this.mecanica === 'classificar') this._mostrarItem();
    else this._mostrarSituacao();
    this._estado('escolhendo');
    this.hud.anunciar(this._anuncioDaVez());
    this.palco.querySelector('.eco-alvo:not([aria-disabled="true"]), .eco-opcao')?.focus({ preventScroll: true });
  }

  _marcarVez() {
    this.raiz.dataset.vez = String(this.vez + 1);
    this.hud.definir('vez', `${Math.min(this.vez + 1, this.total)} de ${this.total}`);
  }

  _anuncioDaVez() {
    if (this.mecanica === 'classificar') return `${this._item().nome}. Para onde vai?`;
    if (this.mecanica === 'decidir') return `${this._situacao().texto} O que você faz?`;
    return `Passo ${this.vez + 1} de ${this.total}. Qual vem agora?`;
  }

  /* Classificar: um item por vez, e o jogador escolhe o destino. */

  _item() {
    return this.experimento.itens[this.vez];
  }

  _alvo(id) {
    return this.experimento.alvos.find((a) => a.id === id);
  }

  _montarClassificar() {
    const { alvos, umPorAlvo } = this.experimento;

    const bancada = criar('div', 'eco-bancada');
    this.cartaoItem = criar('figure', 'eco-item');
    this.figuraItem = criar('div', 'eco-item__figura');
    this.nomeItem = criar('figcaption', 'eco-item__nome');
    this.cartaoItem.append(this.figuraItem, this.nomeItem);
    bancada.append(this.cartaoItem);

    const grupo = criar('div', 'eco-alvos');
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', umPorAlvo ? 'Novos usos' : 'Destinos');
    grupo.dataset.quantos = String(alvos.length);
    this.botoesAlvo = new Map();
    alvos.forEach((alvo, i) => {
      const b = botao('eco-alvo', () => this._escolherAlvo(alvo.id));
      b.dataset.alvo = alvo.id;
      b.dataset.cor = alvo.cor ?? (alvo.sprite === 'bin-ewaste' ? 'petroleo' : 'neutro');
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      const tecla = criar('span', 'eco-alvo__tecla', String(i + 1));
      tecla.setAttribute('aria-hidden', 'true');
      let figura;
      if (alvo.sprite) {
        figura = criar('img', 'eco-alvo__figura');
        figura.src = sprite(alvo.sprite);
        figura.alt = '';
        figura.decoding = 'async';
      } else {
        figura = icone(alvo.id);
        figura.classList.add('eco-alvo__figura');
      }
      const textos = criar('span', 'eco-alvo__textos');
      textos.append(criar('span', 'eco-alvo__nome', alvo.nome));
      const detalhe = alvo.cor ? `Coletor ${alvo.cor}` : alvo.detalhe;
      if (detalhe) textos.append(criar('span', 'eco-alvo__detalhe', detalhe));
      textos.append(criar('span', 'eco-alvo__marca'));
      b.append(tecla, figura, textos);
      grupo.append(b);
      this.botoesAlvo.set(alvo.id, b);
    });

    this.palco.append(bancada, this._criarRetorno(), grupo);
    this._mostrarItem();
  }

  _mostrarItem() {
    const item = this._item();
    this.raiz.dataset.item = item.id;
    this._marcarVez();
    this.errosDoItem = 0;

    if (item.sprite) {
      const img = criar('img', 'eco-item__imagem');
      img.src = sprite(item.sprite);
      img.alt = '';
      img.decoding = 'async';
      this.figuraItem.replaceChildren(img);
    } else {
      this.figuraItem.replaceChildren(icone('item'));
    }
    this.nomeItem.textContent = item.nome;
    if (!this.movimentoReduzido) {
      this.cartaoItem.classList.remove('eco-item--entra');
      void this.cartaoItem.offsetWidth;
      this.cartaoItem.classList.add('eco-item--entra');
    }

    for (const b of this.botoesAlvo.values()) delete b.dataset.errou;
    const dica = this.experimento.umPorAlvo
      ? 'Escolha um novo uso. Cada uso serve para um objeto só.'
      : NO_TOQUE()
        ? 'Toque no destino certo.'
        : `Escolha o destino. No teclado, as teclas de 1 a ${this.experimento.alvos.length} também escolhem.`;
    this._retorno('dica', 'Para onde vai?', dica);
  }

  _escolherAlvo(id) {
    if (!this._podeEscolher()) return;
    const item = this._item();
    const escolhido = this._alvo(id);
    const b = this.botoesAlvo.get(id);

    if (b.dataset.usado === 'true') {
      const texto = `${escolhido.nome} já ficou com outro objeto. Escolha outro uso.`;
      this._retorno('dica', 'Esse já foi usado.', texto);
      this.hud.anunciar(texto);
      return;
    }

    if (id === item.alvo) {
      if (this.errosDoItem === 0) this.acertosDePrimeira++;
      if (this.experimento.umPorAlvo) {
        b.dataset.usado = 'true';
        b.setAttribute('aria-disabled', 'true');
        b.querySelector('.eco-alvo__marca').textContent = `✓ ${item.nome}`;
      }
      const explicacao = item.explicacao ?? `${item.nome}: ${escolhido.nome}.`;
      this.hud.progresso((this.vez + 1) / this.total);
      this._retorno('certo', 'Certo!', explicacao, { seguir: this._rotuloDoSeguir() });
      this.hud.anunciar(`Certo! ${explicacao}`);
      this._pedirParaSeguir();
      return;
    }

    this.erros++;
    if (this.errosDoItem === 0) this.itensComErro.push(item);
    this.errosDoItem++;
    this.hud.definir('erros', this.erros);
    b.dataset.errou = 'true';
    const certo = this._alvo(item.alvo);
    const porque = item.explicacao ?? `${item.nome} vai em ${certo.nome}.`;
    this._retorno('errado', `Ainda não: não é ${escolhido.nome}.`, `${porque} Tente de novo.`);
    this.hud.anunciar(`Ainda não. ${porque} Tente de novo.`);
  }

  _consequenciaClassificar() {
    const { umPorAlvo } = this.experimento;
    if (!this.itensComErro.length) {
      return umPorAlvo
        ? `Os ${this.total} objetos ganharam um novo uso logo na primeira tentativa, e nenhum virou resíduo antes da hora.`
        : `Os ${this.total} resíduos foram para o destino certo logo na primeira tentativa.`;
    }
    const lembretes = this.itensComErro.map((item) => {
      const alvo = this._alvo(item.alvo);
      const nome = minuscula(item.nome);
      if (alvo.cor) return `${nome} vai no coletor ${alvo.cor} (${alvo.nome})`;
      if (umPorAlvo) return `${nome} serve para ${minuscula(alvo.nome)}`;
      return `${nome} vai para ${minuscula(alvo.nome)}`;
    });
    return `${this.acertosDePrimeira} de ${this.total} acertos de primeira. Para lembrar: ${listaEmTexto(lembretes)}.`;
  }

  /* Ordenar: os passos chegam embaralhados, e o jogador monta a trilha. */

  _montarOrdenar() {
    const { passos } = this.experimento;

    const bloco = criar('section', 'eco-trilha-bloco');
    bloco.setAttribute('aria-labelledby', 'eco-trilha-rotulo');
    const rotulo = criar('p', 'eco-rotulo', 'Sua sequência');
    rotulo.id = 'eco-trilha-rotulo';
    this.trilha = criar('ol', 'eco-trilha');
    this.vago = criar('li', 'eco-degrau eco-degrau--vago');
    this.vagoNumero = criar('span', 'eco-degrau__numero', '1');
    this.vagoNumero.setAttribute('aria-hidden', 'true');
    this.vago.append(this.vagoNumero, criar('span', 'eco-degrau__texto', 'Qual vem agora?'));
    this.trilha.append(this.vago);
    bloco.append(rotulo, this.trilha);

    const grupo = criar('div', 'eco-cartoes');
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Passos fora de ordem. Escolha o próximo.');
    for (const passo of embaralharSemAcertar(passos)) {
      const b = botao('eco-cartao', () => this._escolherPasso(passo.id, b));
      b.dataset.passo = passo.id;
      b.textContent = passo.texto;
      grupo.append(b);
    }
    grupo.addEventListener('keydown', (e) => this._andarPelosCartoes(e));
    this.grupoCartoes = grupo;

    this.palco.append(bloco, this._criarRetorno(), grupo);
    this._marcarVez();
    this._retorno('dica', 'Qual vem primeiro?', NO_TOQUE()
      ? 'Toque no cartão que vem agora.'
      : 'Clique no cartão que vem agora. No teclado, Tab ou as setas andam pelos cartões, e Enter escolhe.');
  }

  _andarPelosCartoes(e) {
    const passos = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const cartoes = [...this.grupoCartoes.querySelectorAll('.eco-cartao')];
    const atual = cartoes.indexOf(document.activeElement);
    if (atual < 0 || !cartoes.length) return;
    let destino = null;
    if (e.key in passos) destino = (atual + passos[e.key] + cartoes.length) % cartoes.length;
    else if (e.key === 'Home') destino = 0;
    else if (e.key === 'End') destino = cartoes.length - 1;
    if (destino === null) return;
    e.preventDefault();
    cartoes[destino].focus();
  }

  _escolherPasso(id, b) {
    if (!this._podeEscolher()) return;
    const { passos } = this.experimento;
    const esperado = passos[this.vez];

    if (id !== esperado.id) {
      this.erros++;
      this.hud.definir('erros', this.erros);
      const passo = passos.find((p) => p.id === id);
      if (!this.cedoDemais.includes(passo)) this.cedoDemais.push(passo);
      b.dataset.errou = 'true';
      if (!this.movimentoReduzido) {
        b.classList.remove('eco-cartao--balanca');
        void b.offsetWidth;
        b.classList.add('eco-cartao--balanca');
      }
      this.errosDoItem++;
      const texto = 'Esse passo vem depois. Antes dele acontece outra coisa: procure o que vem agora.';
      this._retorno('errado', 'Ainda não.', texto);
      this.hud.anunciar(`Ainda não. ${texto}`);
      return;
    }

    if (this.errosDoItem === 0) this.acertosDePrimeira++;
    this.errosDoItem = 0;
    const cartoes = [...this.grupoCartoes.querySelectorAll('.eco-cartao')];
    const posicao = cartoes.indexOf(b);
    b.remove();
    for (const c of this.grupoCartoes.querySelectorAll('[data-errou]')) delete c.dataset.errou;

    const degrau = criar('li', 'eco-degrau');
    degrau.dataset.passo = id;
    const numero = criar('span', 'eco-degrau__numero', String(this.vez + 1));
    numero.setAttribute('aria-hidden', 'true');
    degrau.append(numero, criar('span', 'eco-degrau__texto', esperado.texto));
    if (!this.movimentoReduzido) degrau.classList.add('eco-degrau--entra');
    this.trilha.insertBefore(degrau, this.vago);
    this.hud.progresso((this.vez + 1) / this.total);

    if (this.vez === this.total - 1) {
      this.vago.remove();
      this._retorno('certo', 'Sequência completa!', esperado.explicacao, { seguir: 'Ver resultado' });
      this.hud.anunciar(`Certo! Sequência completa. ${esperado.explicacao}`);
      this._pedirParaSeguir();
      return;
    }

    this.vez++;
    this._marcarVez();
    this.vagoNumero.textContent = String(this.vez + 1);
    this.vago.scrollIntoView?.({ block: 'nearest' });
    this._retorno('certo', `Certo! Esse é o passo ${this.vez}.`, esperado.explicacao);
    this.hud.anunciar(`Certo! ${esperado.explicacao} Agora o passo ${this.vez + 1}.`);
    const restantes = [...this.grupoCartoes.querySelectorAll('.eco-cartao')];
    restantes[Math.min(posicao, restantes.length - 1)]?.focus({ preventScroll: true });
  }

  _consequenciaOrdenar() {
    if (!this.cedoDemais.length) {
      return `Os ${this.total} passos foram para o lugar certo sem nenhuma tentativa fora de hora.`;
    }
    const citados = this.cedoDemais.map((p) => `“${p.texto}”`);
    const plural = this.cedoDemais.length > 1;
    return `${plural ? 'Estes passos foram escolhidos' : 'Este passo foi escolhido'} antes da hora: ${listaEmTexto(citados)}. Na trilha completa dá para ver o que vem antes de cada um.`;
  }

  /* Decidir: uma situação por vez, e cada escolha soma o rastro dela. */

  _situacao() {
    return this.experimento.situacoes[this.vez];
  }

  _montarDecidir() {
    const { situacoes, medidor } = this.experimento;
    this.rastroMaximo = situacoes.reduce((soma, s) => soma + Math.max(...s.opcoes.map((o) => o.rastro)), 0);

    const caixa = criar('div', 'eco-medidor');
    caixa.setAttribute('role', 'meter');
    caixa.setAttribute('aria-label', medidor);
    caixa.setAttribute('aria-valuemin', '0');
    caixa.setAttribute('aria-valuemax', String(this.rastroMaximo));
    caixa.setAttribute('aria-valuenow', '0');
    const nome = criar('span', 'eco-medidor__nome', medidor);
    const trilho = criar('span', 'eco-medidor__trilho');
    trilho.setAttribute('aria-hidden', 'true');
    this.gomos = Array.from({ length: this.rastroMaximo }, () => criar('span', 'eco-medidor__gomo'));
    trilho.append(...this.gomos);
    this.valorMedidor = criar('strong', 'eco-medidor__valor', '0');
    caixa.append(nome, trilho, this.valorMedidor);
    this.medidor = caixa;

    const cena = criar('div', 'eco-situacao');
    this.textoSituacao = criar('p', 'eco-situacao__texto');
    this.grupoOpcoes = criar('div', 'eco-opcoes');
    this.grupoOpcoes.setAttribute('role', 'group');
    this.grupoOpcoes.setAttribute('aria-label', 'O que você faz?');
    cena.append(this.textoSituacao, this.grupoOpcoes);

    this.palco.append(caixa, cena, this._criarRetorno());
    this._mostrarSituacao();
  }

  _mostrarSituacao() {
    const situacao = this._situacao();
    this.raiz.dataset.situacao = situacao.id;
    this._marcarVez();
    this.textoSituacao.textContent = situacao.texto;
    this.grupoOpcoes.replaceChildren(...situacao.opcoes.map((opcao, i) => {
      const b = botao('eco-opcao', () => this._escolherOpcao(i));
      b.dataset.opcao = String(i);
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      const tecla = criar('span', 'eco-opcao__tecla', String(i + 1));
      tecla.setAttribute('aria-hidden', 'true');
      b.append(tecla, criar('span', 'eco-opcao__texto', opcao.texto));
      return b;
    }));
    if (!this.movimentoReduzido) {
      this.textoSituacao.classList.remove('eco-situacao__texto--entra');
      void this.textoSituacao.offsetWidth;
      this.textoSituacao.classList.add('eco-situacao__texto--entra');
    }
    this._retorno('dica', 'O que você faz?', 'Não tem resposta proibida. Cada escolha mostra o que deixa para trás.');
  }

  _escolherOpcao(i) {
    if (!this._podeEscolher()) return;
    const situacao = this._situacao();
    const opcao = situacao.opcoes[i];
    this.rastro += opcao.rastro;
    this.escolhas.push({ situacao, opcao });

    for (const b of this.grupoOpcoes.querySelectorAll('.eco-opcao')) {
      b.disabled = true;
      if (b.dataset.opcao === String(i)) b.dataset.escolhida = 'true';
    }
    this.gomos.forEach((gomo, n) => { gomo.dataset.cheio = String(n < this.rastro); });
    this.valorMedidor.textContent = String(this.rastro);
    this.medidor.setAttribute('aria-valuenow', String(this.rastro));
    this.medidor.dataset.subiu = String(opcao.rastro > 0);
    this.hud.progresso((this.vez + 1) / this.total);

    const titulo = opcao.rastro > 0
      ? `+${opcao.rastro} em ${minuscula(this.experimento.medidor)}`
      : 'Nenhum rastro';
    this._retorno(opcao.rastro > 0 ? 'rastro' : 'certo', titulo, opcao.explicacao, { seguir: this._rotuloDoSeguir() });
    this.hud.anunciar(`${titulo}. ${opcao.explicacao}`);
    this._pedirParaSeguir();
  }

  _consequenciaDecidir() {
    const medidor = minuscula(this.experimento.medidor);
    const comRastro = this.escolhas.filter((e) => e.opcao.rastro > 0);
    if (!comRastro.length) {
      return `Nenhuma das ${this.total} escolhas deixou rastro: o medidor de ${medidor} ficou no zero.`;
    }
    const citadas = comRastro.map((e) => minuscula(e.opcao.texto));
    return `O medidor de ${medidor} chegou a ${this.rastro}. Deixaram rastro: ${listaEmTexto(citadas)}.`;
  }

  _terminar() {
    if (this.encerrado) return;
    this.encerrado = true;
    this.jogando = false;
    document.removeEventListener('keydown', this.aoTeclar);
    this._estado('fim');
    const estrelas = this.mecanica === 'decidir'
      ? estrelasPorRastro(this.rastro, this.experimento)
      : estrelasPorErros(this.erros);
    this.raiz.dataset.estrelas = String(estrelas);
    this.aoFim({
      success: true,
      finalScore: estrelas,
      perfect: estrelas === MAX_ESTRELAS,
      resumo: this._resumo(estrelas)
    });
  }

  _resumo(estrelas) {
    const titulo = estrelas === MAX_ESTRELAS ? 'Experimento perfeito!' : estrelas === 2 ? 'Muito bem!' : 'Experimento concluído!';
    const desenho = desenhoDeEstrelas(estrelas);
    if (this.mecanica === 'decidir') {
      const semRastro = this.escolhas.filter((e) => e.opcao.rastro === 0).length;
      return {
        titulo,
        numeros: [
          ['Escolhas sem rastro', `${semRastro} de ${this.total}`],
          [this.experimento.medidor, this.rastro],
          ['Estrelas', desenho]
        ],
        consequencia: this._consequenciaDecidir()
      };
    }
    return {
      titulo,
      numeros: [
        ['Acertos de primeira', `${this.acertosDePrimeira} de ${this.total}`],
        ['Erros', this.erros],
        ['Estrelas', desenho]
      ],
      consequencia: this.mecanica === 'classificar' ? this._consequenciaClassificar() : this._consequenciaOrdenar()
    };
  }
}
