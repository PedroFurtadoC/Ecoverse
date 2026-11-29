// HUD-base dos minigames: o mesmo componente em todos os jogos, para que
// objetivo, tempo, pontos e vidas fiquem sempre no mesmo lugar e com a mesma
// cara. Cada jogo escolhe o que mostra; só entra o que tem função.
//
//   const hud = criarHud(raiz, {
//     objetivo: 'Faça 60 pontos',
//     itens: [{ id: 'tempo', rotulo: 'Tempo', valor: '45 s' }, { id: 'pontos', rotulo: 'Pontos', valor: '0' }],
//     vidas: 5
//   });
//   hud.definir('pontos', 20); hud.progresso(20 / 60); hud.vidas(4);

function criar(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

export function criarHud(raiz, { objetivo = '', itens = [], vidas = null } = {}) {
  const el = criar('div', 'mg-hud');

  const blocoObjetivo = criar('div', 'mg-hud__objetivo');
  const textoObjetivo = criar('p', 'mg-hud__objetivo-texto', objetivo);
  const trilho = criar('div', 'mg-hud__trilho');
  trilho.setAttribute('role', 'progressbar');
  trilho.setAttribute('aria-label', 'Progresso do objetivo');
  trilho.setAttribute('aria-valuemin', '0');
  trilho.setAttribute('aria-valuemax', '100');
  trilho.setAttribute('aria-valuenow', '0');
  const barra = criar('div', 'mg-hud__barra');
  trilho.append(barra);
  blocoObjetivo.append(textoObjetivo, trilho);

  const lista = criar('dl', 'mg-hud__itens');
  const valores = new Map();
  for (const item of itens) {
    const bloco = criar('div', 'mg-hud__item');
    bloco.dataset.hud = item.id;
    const valor = criar('dd', 'mg-hud__valor', String(item.valor ?? ''));
    bloco.append(criar('dt', 'mg-hud__rotulo', item.rotulo), valor);
    lista.append(bloco);
    valores.set(item.id, { bloco, valor });
  }

  let totalDeVidas = vidas;
  const blocoVidas = criar('div', 'mg-hud__vidas');
  blocoVidas.setAttribute('role', 'img');

  // Avisos para leitor de tela: o resíduo da vez, acerto, erro. O relógio e o
  // placar ficam de fora, para não falar por cima do jogo a cada segundo.
  const aviso = criar('p', 'mg-hud__aviso');
  aviso.setAttribute('aria-live', 'polite');

  el.append(blocoObjetivo, lista);
  if (vidas !== null) el.append(blocoVidas);
  el.append(aviso);
  raiz.append(el);

  const api = {
    el,
    definir(id, valor) {
      const item = valores.get(id);
      if (!item) return;
      const texto = String(valor);
      if (item.valor.textContent !== texto) item.valor.textContent = texto;
    },
    // Destaca um item que pede atenção, como o tempo acabando.
    alerta(id, ligado) {
      valores.get(id)?.bloco.classList.toggle('mg-hud__item--alerta', ligado);
    },
    objetivo(texto) {
      if (textoObjetivo.textContent !== texto) textoObjetivo.textContent = texto;
    },
    progresso(fracao) {
      const pct = Math.round(Math.min(Math.max(fracao, 0), 1) * 100);
      barra.style.transform = `scaleX(${pct / 100})`;
      trilho.setAttribute('aria-valuenow', String(pct));
      trilho.classList.toggle('mg-hud__trilho--cheio', pct >= 100);
    },
    vidas(restantes, total = totalDeVidas) {
      totalDeVidas = total;
      const cheias = Math.max(0, Math.min(restantes, total));
      blocoVidas.replaceChildren(...Array.from({ length: total }, (_, i) =>
        criar('span', `mg-hud__vida${i < cheias ? '' : ' mg-hud__vida--perdida'}`, '♥')));
      blocoVidas.setAttribute('aria-label', `Vidas: ${cheias} de ${total}`);
    },
    anunciar(texto) {
      // Texto igual ao anterior não é lido de novo; trocar por vazio antes garante a leitura.
      aviso.textContent = '';
      aviso.textContent = texto;
    },
    remover() { el.remove(); }
  };

  if (vidas !== null) api.vidas(vidas, vidas);
  return api;
}
