// Orquestra uma partida de minigame do começo ao fim: baixa o código do jogo
// sob demanda, carrega os recursos que ele declara, monta, espera o jogador
// apertar "Jogar", cuida de pausa e saída e devolve o resultado para quem
// abriu. Cada passo anda pelo ciclo de vida em shell/ciclo.js.
//
// O contrato de cada jogo está em minigames/README.md.

import { JOGOS } from './minigames/shell/registro.js';
import { criarCiclo, ESTADOS } from './minigames/shell/ciclo.js';
import { criarCarregador } from './minigames/shell/carregador.js';
import * as palco from './minigames/shell/palco.js';

const { LOADING, READY, STARTING, PLAYING, PAUSED, COMPLETED, ERROR, CANCELLED } = ESTADOS;

const carregador = criarCarregador();
const modulos = new Map();
// Jogos apresentados depois, por módulos que só são baixados quando usados
// (o EcoLab). Os das missões ficam no registro fixo.
const extras = new Map();
const definicaoDe = (tipo) => JOGOS[tipo] ?? extras.get(tipo);
const errosRecentes = [];

let sessao = null;
let ganchos = { aoAbrir: () => {}, aoFechar: () => {} };
let teclasLigadas = false;

// O import() de um jogo que falhou não fica guardado: a próxima tentativa
// pede o arquivo de novo.
function pegarModulo(tipo) {
  if (!modulos.has(tipo)) {
    modulos.set(tipo, definicaoDe(tipo).carregar().catch((erro) => {
      modulos.delete(tipo);
      throw erro;
    }));
  }
  return modulos.get(tipo);
}

// Guarda só o necessário para entender a falha: qual jogo, em que estado e
// quais arquivos. Nada do jogador entra aqui.
function registrarErro(s, erro) {
  const registro = {
    quando: new Date().toISOString(),
    jogo: s.tipo,
    estado: s.ciclo.estado,
    mensagem: erro?.message ?? String(erro),
    recursos: erro?.falhas?.map((f) => f.chave) ?? []
  };
  errosRecentes.push(registro);
  if (errosRecentes.length > 10) errosRecentes.shift();
  console.warn('[minigames] falha ao preparar o jogo:', registro);
}

function destruirInstancia(s) {
  const jogo = s.instancia;
  s.instancia = null;
  if (!jogo) return;
  try {
    jogo.destroy?.();
  } catch (erro) {
    console.warn('[minigames] falha ao encerrar o minigame:', erro);
  }
}

async function preparar(s) {
  if (!s.ciclo.ir(LOADING)) return;
  destruirInstancia(s);
  palco.limparArea();
  palco.mostrarBotaoDePausa(false);
  const cena = palco.mostrarCarregando(s.jogo);

  try {
    const modulo = await pegarModulo(s.tipo);
    if (s !== sessao || s.cancelamento.signal.aborted) return;

    // O código do jogo conta como o primeiro passo da barra; cada recurso
    // do manifesto é mais um.
    const manifesto = modulo.MANIFESTO ?? {};
    const total = 1 + (manifesto.essenciais?.length ?? 0) + (manifesto.opcionais?.length ?? 0);
    cena.progredir(1 / total);

    const recursos = await carregador.carregar(manifesto, {
      sinal: s.cancelamento.signal,
      aoProgredir: (feitos) => { if (s === sessao) cena.progredir((1 + feitos) / total); }
    });
    if (s !== sessao || s.cancelamento.signal.aborted) return;

    const Classe = modulo[s.jogo.classe];
    const instancia = new Classe(palco.area(), (resultado) => terminar(s, resultado), s.jogo.opcoes ?? {});
    instancia.recursos = recursos;
    s.instancia = instancia;
    // Com montar(), o jogo deixa a tela e os controles prontos sem começar a
    // contar tempo. Jogo que só tem start() é montado na hora de jogar.
    instancia.montar?.();

    if (!s.ciclo.ir(READY)) return;
    if (s.repeticao) iniciar(s);
    else palco.mostrarPronto(s.jogo, { aoJogar: () => { palco.prepararTelaParaJogar(s.jogo); iniciar(s); } });
  } catch (erro) {
    if (erro?.name === 'AbortError' || s !== sessao) return;
    falhar(s, erro);
  }
}

function falhar(s, erro) {
  registrarErro(s, erro);
  destruirInstancia(s);
  palco.limparArea();
  palco.mostrarBotaoDePausa(false);
  if (!s.ciclo.ir(ERROR)) return;
  palco.mostrarErro(s.jogo, { aoTentar: () => preparar(s), aoSair: () => cancelar(s) });
}

function iniciar(s) {
  // Segundo clique em "Jogar" cai aqui com o ciclo já em outro estado.
  if (s !== sessao || !s.ciclo.ir(STARTING)) return;
  palco.esconderCena();
  try {
    s.instancia.start();
  } catch (erro) {
    falhar(s, erro);
    return;
  }
  // O jogo pode terminar dentro do próprio start(); aí o ciclo já fechou.
  if (!s.ciclo.ir(PLAYING)) return;
  palco.mostrarBotaoDePausa(typeof s.instancia.pause === 'function');
  palco.area().focus?.({ preventScroll: true });
}

function pausar(s) {
  if (s !== sessao || typeof s.instancia?.pause !== 'function') return;
  if (!s.ciclo.ir(PAUSED)) return;
  s.instancia.pause();
  palco.mostrarPausa({ aoContinuar: () => retomar(s), aoSair: () => cancelar(s) });
}

function retomar(s) {
  if (s !== sessao || !s.ciclo.ir(PLAYING)) return;
  palco.esconderCena();
  s.instancia.resume?.();
}

function terminar(s, resultado) {
  // Resultado de uma partida que já saiu da tela não vale para a seguinte.
  if (s !== sessao || s.ciclo.encerrado) return;
  if (s.ciclo.em(PAUSED)) s.ciclo.ir(PLAYING);
  if (!s.ciclo.ir(COMPLETED)) {
    console.warn(`[minigames] ${s.tipo} terminou antes de começar (estado ${s.ciclo.estado})`);
    return;
  }

  const venceu = resultado?.success === true;
  const perfeito = venceu && resultado?.perfect === true;
  const pontos = venceu && Number.isFinite(resultado?.finalScore) ? resultado.finalScore : 0;
  s.melhor = {
    success: s.melhor.success || venceu,
    perfect: s.melhor.perfect || perfeito,
    pontos: Math.max(s.melhor.pontos, pontos)
  };

  // Jogo que ainda mostra a própria tela de fim já passou por ela.
  if (s.jogo.resultadoProprio) {
    fechar(s, s.melhor);
    return;
  }

  // A partida acabou: o jogo para, e a última imagem dele fica de fundo.
  destruirInstancia(s);
  palco.mostrarBotaoDePausa(false);
  palco.mostrarResultado(s.jogo, { venceu, perfeito, ...resultado?.resumo }, {
    aoRepetir: () => repetir(s),
    aoContinuar: () => fechar(s, s.melhor)
  });
}

function repetir(s) {
  if (s !== sessao || !s.ciclo.em(COMPLETED)) return;
  s.ciclo = criarCiclo();
  s.repeticao = true;
  preparar(s);
}

function cancelar(s) {
  if (s !== sessao || s.ciclo.encerrado) return;
  s.cancelamento.abort();
  s.ciclo.ir(CANCELLED);
  // Sair no meio de uma revanche não apaga a vitória de antes.
  fechar(s, s.melhor);
}

function fechar(s, { success, perfect, pontos }) {
  destruirInstancia(s);
  palco.fechar();
  // As imagens decodificadas da partida saem da memória. Os arquivos seguem
  // no cache do navegador, então reabrir o jogo continua rápido.
  carregador.esquecer();
  sessao = null;
  ganchos.aoFechar();
  s.aoFim(success, perfect, { pontos });
}

// Botão Voltar e tecla Esc. No meio da partida os dois pausam, e a saída
// fica a um toque na tela de pausa: um esbarrão não joga a partida fora.
function pedirSaida() {
  const s = sessao;
  if (!s) return;
  if (s.ciclo.em(COMPLETED)) fechar(s, s.melhor);
  else if (s.ciclo.em(PLAYING) && typeof s.instancia?.pause === 'function') pausar(s);
  else cancelar(s);
}

function ligarTeclas() {
  if (teclasLigadas) return;
  teclasLigadas = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !sessao) return;
    if (sessao.ciclo.em(PAUSED)) retomar(sessao);
    else pedirSaida();
  });
  // Aba escondida ou tela apagada: o jogo para e espera o jogador voltar.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sessao?.ciclo.em(PLAYING)) pausar(sessao);
  });
}

export function open(tipo, aoFim) {
  // Já existe uma partida na tela: um segundo pedido (clique duplo) não abre outra.
  if (sessao) return false;

  const jogo = definicaoDe(tipo);
  if (!jogo) {
    console.warn(`[minigames] rota desconhecida: ${tipo}`);
    aoFim(true, false, { pontos: 0 });
    return true;
  }

  const s = {
    tipo,
    jogo,
    aoFim,
    instancia: null,
    cancelamento: new AbortController(),
    ciclo: criarCiclo(),
    // "Jogar de novo" pula a abertura e começa direto.
    repeticao: false,
    // O melhor desfecho da sessão é o que vale: quem venceu e resolveu jogar
    // de novo não perde a vitória se for pior na revanche.
    melhor: { success: false, perfect: false, pontos: 0 }
  };
  sessao = s;

  ligarTeclas();
  palco.abrir(jogo, {
    aoSair: pedirSaida,
    aoPausar: () => pausar(s)
  });
  ganchos.aoAbrir();
  preparar(s);
  return true;
}

// Apresenta um jogo que não é de missão. A definição tem o mesmo formato
// das entradas de shell/registro.js. Nome que já existe não é trocado.
export function registrar(tipo, definicao) {
  if (JOGOS[tipo] || extras.has(tipo)) return false;
  extras.set(tipo, Object.freeze({ ...definicao }));
  return true;
}

// Adianta o download do jogo e dos recursos dele, sem abrir nada. Chamado
// quando o card da missão aparece. Quem pediu economia de dados fica de fora.
export function precarregar(tipo) {
  if (!definicaoDe(tipo) || navigator.connection?.saveData) return;
  pegarModulo(tipo)
    .then((modulo) => carregador.carregar(modulo.MANIFESTO ?? {}))
    .catch(() => { /* a abertura de verdade tenta de novo e mostra o erro */ });
}

// Baixa em segundo plano o código e as imagens de todos os jogos, um por vez,
// para que eles abram mesmo sem internet depois da primeira visita. Só faz
// sentido com o service worker ativo, que é quem guarda os arquivos.
export async function aquecer() {
  const conexao = navigator.connection;
  if (conexao?.saveData || /(^|-)2g$/.test(conexao?.effectiveType ?? '')) return;
  for (const tipo of Object.keys(JOGOS)) {
    // Uma partida aberta tem prioridade: o aquecimento espera a vez dele.
    if (sessao) return;
    try {
      const modulo = await pegarModulo(tipo);
      const imagens = (modulo.MANIFESTO?.essenciais ?? []).filter((r) => r.tipo === 'imagem');
      // Só baixa, sem decodificar: o que importa aqui é o arquivo ficar
      // guardado, e imagem decodificada à toa ocuparia memória do aparelho.
      await Promise.all(imagens.map((r) => fetch(r.url).then((resposta) => resposta.arrayBuffer())));
    } catch (erro) { /* sem rede agora: fica para a próxima visita */ }
    await new Promise((seguir) => setTimeout(seguir, 300));
  }
}

export function configurar(novos) {
  ganchos = { ...ganchos, ...novos };
}

export function estaAberto() {
  return sessao !== null;
}

// Retrato da partida atual e das últimas falhas, para suporte e testes.
export function diagnostico() {
  return {
    aberto: sessao !== null,
    jogo: sessao?.tipo ?? null,
    estado: sessao?.ciclo.estado ?? null,
    erros: [...errosRecentes]
  };
}

export const MiniGames = { open, precarregar, aquecer, configurar, estaAberto, diagnostico, registrar };
