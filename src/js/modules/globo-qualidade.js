// Qualidade do globo ajustada ao aparelho.
//
// Em máquina sem placa de vídeo, ou com o driver bloqueado (comum em
// computador de escola), o navegador desenha o WebGL pela CPU. Em resolução
// cheia o globo cai para 10 a 20 quadros por segundo e, como o desenho ocupa
// a mesma linha de execução dos botões, a página inteira fica lenta. Baixar a
// resolução de desenho devolve a fluidez. Marcadores, textos e HUD são HTML e
// continuam nítidos: só a textura do planeta fica mais suave.

export const DEGRAUS = [
  { nome: 'alta', escala: 1 },
  { nome: 'media', escala: 0.75 },
  { nome: 'baixa', escala: 0.55 },
  { nome: 'minima', escala: 0.4, semAtmosfera: true }
];

export const FPS_MINIMO = 28;
export const JANELA_MS = 2000;
// Quantas janelas seguidas de boa fluidez encerram a medição.
const JANELAS_BOAS = 2;
// O globo leva um instante para montar e voar até a primeira missão.
const ESPERA_INICIAL_MS = 2500;
export const CHAVE = 'ecoverse_globo_qualidade';
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

const ultimo = DEGRAUS.length - 1;
const limitar = (i) => Math.max(0, Math.min(ultimo, i));

// O degrau guardado vale por uma semana: o aparelho podia estar ocupado com
// outra coisa no dia em que foi medido.
export function lerGuardado(texto, agora) {
  try {
    const { degrau, quando } = JSON.parse(texto);
    if (!Number.isInteger(degrau) || degrau < 0 || degrau > ultimo) return null;
    if (!Number.isFinite(quando) || agora - quando > VALIDADE_MS || quando > agora) return null;
    return degrau;
  } catch (e) {
    return null;
  }
}

// Nome do desenhista de WebGL que roda na CPU: SwiftShader (Chrome e Edge),
// llvmpipe (Linux) e o "Basic Render" do Windows sem driver.
export function desenhadoPelaCpu(nomeDaPlaca) {
  return /swiftshader|llvmpipe|software|basic render/i.test(String(nomeDaPlaca ?? ''));
}

export function degrauInicial({ guardado = null, pelaCpu = false } = {}) {
  if (guardado !== null) return limitar(guardado);
  return pelaCpu ? 2 : 0;
}

// Com a fluidez abaixo do mínimo, desce um degrau; senão fica onde está.
// Nunca sobe sozinho, para não ficar oscilando.
export function proximoDegrau(degrau, fps) {
  return fps < FPS_MINIMO ? limitar(degrau + 1) : degrau;
}

function nomeDaPlaca(renderer) {
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  } catch (e) {
    return '';
  }
}

function guardar(degrau) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ degrau, quando: Date.now() }));
  } catch (e) { /* sem armazenamento, mede de novo na próxima visita */ }
}

function ler() {
  try {
    return lerGuardado(localStorage.getItem(CHAVE), Date.now());
  } catch (e) {
    return null;
  }
}

// Liga o ajuste. `podeMedir` diz se o globo está mesmo sendo desenhado
// (aba à vista, nenhum minigame na frente).
export function ajustarQualidade(globe, { podeMedir = () => true } = {}) {
  const renderer = globe.renderer();
  const nativa = Math.min(2, window.devicePixelRatio || 1);
  let degrau = degrauInicial({ guardado: ler(), pelaCpu: desenhadoPelaCpu(nomeDaPlaca(renderer)) });

  const aplicar = () => {
    const { nome, escala, semAtmosfera } = DEGRAUS[degrau];
    renderer.setPixelRatio(nativa * escala);
    globe.postProcessingComposer?.()?.setPixelRatio(nativa * escala);
    globe.showAtmosphere(!semAtmosfera);
    document.documentElement.dataset.globo = nome;
  };
  aplicar();
  if (degrau === ultimo) return;

  let inicio = null;
  let quadros = 0;
  let anterior = 0;
  let boas = 0;
  const reiniciar = (agora) => { inicio = agora; quadros = 0; };

  const contar = (agora) => {
    // Um intervalo de mais de um segundo é a página parada por outro motivo
    // (um diálogo do navegador, a aba em segundo plano), não o globo lento.
    const parou = anterior && agora - anterior > 1000;
    anterior = agora;
    if (parou || !podeMedir()) {
      inicio = null;
      requestAnimationFrame(contar);
      return;
    }
    if (inicio === null) reiniciar(agora + ESPERA_INICIAL_MS);
    if (agora >= inicio) quadros++;
    const passou = agora - inicio;
    if (passou >= JANELA_MS) {
      const novo = proximoDegrau(degrau, (quadros - 1) / (passou / 1000));
      if (novo !== degrau) {
        degrau = novo;
        boas = 0;
        aplicar();
        guardar(degrau);
        if (degrau === ultimo) return;
        // Dá um instante para a resolução nova assentar antes de medir de novo.
        reiniciar(agora + 500);
      } else {
        boas++;
        if (boas >= JANELAS_BOAS) return;
        reiniciar(agora);
      }
    }
    requestAnimationFrame(contar);
  };
  requestAnimationFrame(contar);
}
