// Carrega os recursos que um minigame declara no manifesto e só devolve o
// pacote quando todos os essenciais estão prontos de verdade: imagem
// decodificada, fonte disponível, áudio tocável. O progresso sobe um passo
// por recurso concluído, então a barra nunca chega ao fim antes da hora.
//
// Formato do manifesto:
//   { essenciais: [{ tipo: 'imagem', url }], opcionais: [{ tipo: 'fonte', familia: 'Outfit', peso: 700 }] }

export class ErroDeCarregamento extends Error {
  constructor(falhas) {
    super(`Recursos essenciais não carregaram: ${falhas.map((f) => f.chave).join(', ')}`);
    this.name = 'ErroDeCarregamento';
    this.falhas = falhas;
  }
}

function erroDeCancelamento() {
  return new DOMException('Carregamento cancelado', 'AbortError');
}

export function chaveDoRecurso(recurso) {
  return recurso.tipo === 'fonte'
    ? `fonte:${recurso.peso ?? 400} ${recurso.familia}`
    : `${recurso.tipo}:${recurso.url}`;
}

const CARREGADORES_DO_NAVEGADOR = {
  async imagem({ url }) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  },

  async fonte({ familia, peso = 400 }) {
    const carregadas = await document.fonts.load(`${peso} 1em "${familia}"`);
    if (!carregadas.length) throw new Error(`fonte ${familia} ${peso} indisponível`);
    return carregadas[0];
  },

  audio({ url }) {
    return new Promise((pronto, falhou) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.addEventListener('canplaythrough', () => pronto(audio), { once: true });
      audio.addEventListener('error', () => falhou(new Error(`áudio ${url} não carregou`)), { once: true });
      audio.src = url;
      audio.load();
    });
  },

  async dados({ url }) {
    const resposta = await fetch(url);
    if (!resposta.ok) throw new Error(`${url} respondeu ${resposta.status}`);
    return resposta.json();
  }
};

export function criarCarregador({ carregadores = CARREGADORES_DO_NAVEGADOR, limiteMs = 20_000 } = {}) {
  // O que já carregou fica guardado: abrir o jogo de novo ou tentar outra vez
  // depois de uma falha não baixa de novo o que já estava pronto.
  const prontos = new Map();
  // Downloads em curso são compartilhados: a precarga do card da missão e a
  // abertura do jogo pedem os mesmos arquivos, e cada um desce uma vez só.
  const emAndamento = new Map();

  function baixar(recurso) {
    const chave = chaveDoRecurso(recurso);
    if (prontos.has(chave)) return Promise.resolve(prontos.get(chave));
    if (emAndamento.has(chave)) return emAndamento.get(chave);

    const carregador = carregadores[recurso.tipo];
    const download = new Promise((pronto, falhou) => {
      if (!carregador) { falhou(new Error(`tipo de recurso desconhecido: ${recurso.tipo}`)); return; }
      const limite = setTimeout(() => falhou(new Error(`tempo esgotado em ${chave}`)), limiteMs);
      Promise.resolve()
        .then(() => carregador(recurso))
        .then(pronto, falhou)
        .finally(() => clearTimeout(limite));
    }).then(
      (valor) => { emAndamento.delete(chave); prontos.set(chave, valor); return valor; },
      (erro) => { emAndamento.delete(chave); throw erro; }
    );

    emAndamento.set(chave, download);
    return download;
  }

  // Quem cancela para de esperar na hora. O download em si segue até o fim e
  // fica guardado, pronto para a próxima vez.
  function carregarUm(recurso, sinal) {
    if (sinal?.aborted) return Promise.reject(erroDeCancelamento());
    const download = baixar(recurso);
    if (!sinal) return download;
    return new Promise((pronto, falhou) => {
      const aoCancelar = () => falhou(erroDeCancelamento());
      sinal.addEventListener('abort', aoCancelar, { once: true });
      download.then(pronto, falhou).finally(() => sinal.removeEventListener('abort', aoCancelar));
    });
  }

  async function carregar(manifesto = {}, { sinal, aoProgredir } = {}) {
    const essenciais = manifesto.essenciais ?? [];
    const opcionais = manifesto.opcionais ?? [];
    const total = essenciais.length + opcionais.length;
    let feitos = 0;
    aoProgredir?.(feitos, total);

    const falhasEssenciais = [];
    const falhasOpcionais = [];

    const tentar = (recurso, falhas) => carregarUm(recurso, sinal).then(
      () => { feitos++; aoProgredir?.(feitos, total); },
      (erro) => {
        if (erro?.name === 'AbortError') throw erro;
        falhas.push({ chave: chaveDoRecurso(recurso), motivo: erro?.message ?? String(erro) });
        // A falha também conta como passo concluído: a barra não pode ficar
        // parada esperando um recurso que não vem.
        feitos++;
        aoProgredir?.(feitos, total);
      }
    );

    await Promise.all([
      ...essenciais.map((r) => tentar(r, falhasEssenciais)),
      ...opcionais.map((r) => tentar(r, falhasOpcionais))
    ]);

    if (sinal?.aborted) throw erroDeCancelamento();
    if (falhasEssenciais.length) throw new ErroDeCarregamento(falhasEssenciais);

    const pegar = (tipo, url) => prontos.get(`${tipo}:${url}`) ?? null;
    return {
      imagem: (url) => pegar('imagem', url),
      audio: (url) => pegar('audio', url),
      dados: (url) => pegar('dados', url),
      falhasOpcionais
    };
  }

  return { carregar, esquecer: () => prontos.clear() };
}
