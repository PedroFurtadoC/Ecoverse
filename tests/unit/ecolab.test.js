import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXPERIMENTOS, experimentoPorId, tamanhoDoExperimento } from '../../src/js/modules/ecolab/catalogo.js';
import {
  MAX_ESTRELAS, estrelasPorErros, estrelasPorRastro, estrelasDe, estaAberto, totalDeEstrelas, registrarEstrelas, juntarProgresso
} from '../../src/js/modules/ecolab/progresso.js';
import { embaralharSemAcertar, desenhoDeEstrelas, MANIFESTO } from '../../src/js/modules/ecolab/experimento.js';

const RAIZ = join(import.meta.dirname, '..', '..');
const SPRITES = join(RAIZ, 'design', 'sprites-recortados');

// Resolução CONAMA 275/2001, mais o coletor de eletrônicos do projeto.
const CONAMA = {
  'bin-paper': { nome: 'Papel', cor: 'azul' },
  'bin-plastic': { nome: 'Plástico', cor: 'vermelho' },
  'bin-glass': { nome: 'Vidro', cor: 'verde' },
  'bin-metal': { nome: 'Metal', cor: 'amarelo' },
  'bin-organic': { nome: 'Orgânico', cor: 'marrom' },
  'bin-hazard': { nome: 'Perigoso', cor: 'laranja' },
  'bin-trash': { nome: 'Rejeito', cor: 'cinza' }
};

const porMecanica = (m) => EXPERIMENTOS.filter((e) => e.mecanica === m);

// Todas as strings de um valor, em qualquer profundidade.
function textos(valor, saida = []) {
  if (typeof valor === 'string') saida.push(valor);
  else if (Array.isArray(valor)) valor.forEach((v) => textos(v, saida));
  else if (valor && typeof valor === 'object') Object.values(valor).forEach((v) => textos(v, saida));
  return saida;
}

describe('catálogo do EcoLab', () => {
  it('tem nove experimentos com ids únicos e nove temas diferentes', () => {
    expect(EXPERIMENTOS).toHaveLength(9);
    expect(new Set(EXPERIMENTOS.map((e) => e.id)).size).toBe(9);
    expect(new Set(EXPERIMENTOS.map((e) => e.tema)).size).toBe(9);
    expect(new Set(EXPERIMENTOS.map((e) => e.titulo)).size).toBe(9);
  });

  it('usa só as três mecânicas, com cada uma presente', () => {
    expect(new Set(EXPERIMENTOS.map((e) => e.mecanica))).toEqual(new Set(['classificar', 'ordenar', 'decidir']));
  });

  it('cada experimento tem objetivo e aprendizado completo', () => {
    for (const e of EXPERIMENTOS) {
      expect(e.objetivo, e.id).toBeTruthy();
      expect(e.aprendizado.problema, e.id).toBeTruthy();
      expect(e.aprendizado.saida, e.id).toBeTruthy();
      expect(e.aprendizado.ods.length, e.id).toBeGreaterThan(0);
      expect(experimentoPorId(e.id)).toBe(e);
    }
    expect(experimentoPorId('nao-existe')).toBeNull();
  });

  it('em classificar, todo item aponta para um alvo que existe, e há no máximo nove alvos (teclas 1 a 9)', () => {
    for (const e of porMecanica('classificar')) {
      const ids = e.alvos.map((a) => a.id);
      expect(new Set(ids).size, e.id).toBe(ids.length);
      expect(ids.length, e.id).toBeLessThanOrEqual(9);
      expect(new Set(e.itens.map((i) => i.id)).size, e.id).toBe(e.itens.length);
      for (const item of e.itens) expect(ids, `${e.id}/${item.id}`).toContain(item.alvo);
      // Todo alvo recebe pelo menos um item: não há botão que nunca serve.
      for (const id of ids) expect(e.itens.some((i) => i.alvo === id), `${e.id}/${id}`).toBe(true);
    }
  });

  it('com umPorAlvo, cada alvo recebe exatamente um item', () => {
    const comUm = porMecanica('classificar').filter((e) => e.umPorAlvo);
    expect(comUm.length).toBeGreaterThan(0);
    for (const e of comUm) {
      const alvos = e.itens.map((i) => i.alvo);
      expect(new Set(alvos).size, e.id).toBe(alvos.length);
      expect(alvos.length, e.id).toBe(e.alvos.length);
    }
  });

  it('em ordenar, os passos têm ids únicos, texto e explicação', () => {
    for (const e of porMecanica('ordenar')) {
      expect(e.passos.length, e.id).toBeGreaterThanOrEqual(3);
      expect(new Set(e.passos.map((p) => p.id)).size, e.id).toBe(e.passos.length);
      expect(new Set(e.passos.map((p) => p.texto)).size, e.id).toBe(e.passos.length);
      for (const p of e.passos) expect(p.explicacao, `${e.id}/${p.id}`).toBeTruthy();
    }
  });

  it('em decidir, cada situação tem 2 ou 3 opções, uma delas sem rastro, e o medidor tem nome', () => {
    for (const e of porMecanica('decidir')) {
      expect(e.medidor, e.id).toBeTruthy();
      expect(new Set(e.situacoes.map((s) => s.id)).size, e.id).toBe(e.situacoes.length);
      for (const s of e.situacoes) {
        expect(s.opcoes.length, `${e.id}/${s.id}`).toBeGreaterThanOrEqual(2);
        expect(s.opcoes.length, `${e.id}/${s.id}`).toBeLessThanOrEqual(3);
        for (const o of s.opcoes) {
          expect(Number.isInteger(o.rastro) && o.rastro >= 0, `${e.id}/${s.id}`).toBe(true);
          expect(o.explicacao, `${e.id}/${s.id}`).toBeTruthy();
        }
        expect(s.opcoes.some((o) => o.rastro === 0), `${e.id}/${s.id}`).toBe(true);
      }
    }
  });

  it('todo sprite citado existe nos recortes do projeto e está no manifesto', () => {
    const citados = new Set(EXPERIMENTOS.flatMap((e) => [...(e.alvos ?? []), ...(e.itens ?? [])]).map((x) => x.sprite).filter(Boolean));
    expect(citados.size).toBeGreaterThan(0);
    const urls = MANIFESTO.essenciais.map((r) => r.url);
    for (const nome of citados) {
      expect(existsSync(join(SPRITES, `${nome}.png`)), nome).toBe(true);
      expect(urls.some((u) => u.endsWith(`/${nome}.webp`)), nome).toBe(true);
    }
    expect(readdirSync(SPRITES).length).toBeGreaterThanOrEqual(citados.size);
  });

  it('as cores dos coletores batem com a CONAMA 275', () => {
    let vistos = 0;
    for (const e of porMecanica('classificar')) {
      for (const alvo of e.alvos) {
        if (!CONAMA[alvo.sprite]) continue;
        vistos++;
        expect(alvo.cor, `${e.id}/${alvo.id}`).toBe(CONAMA[alvo.sprite].cor);
        expect(alvo.nome, `${e.id}/${alvo.id}`).toBe(CONAMA[alvo.sprite].nome);
      }
    }
    expect(vistos).toBeGreaterThanOrEqual(11);
    const entrega = experimentoPorId('eletronicos').alvos.find((a) => a.id === 'entrega');
    expect(entrega.sprite).toBe('bin-ewaste');
  });

  it('o item de cada coletor é do material dele', () => {
    const separacao = experimentoPorId('separacao');
    const material = Object.fromEntries(separacao.itens.map((i) => [i.id, i.alvo]));
    expect(material).toMatchObject({ jornal: 'papel', pet: 'plastico', pote: 'vidro', lata: 'metal', isopor: 'plastico' });
    const descarte = experimentoPorId('descarte');
    expect(descarte.itens.find((i) => i.id === 'pilha').alvo).toBe('perigoso');
    expect(descarte.itens.find((i) => i.id === 'esponja').alvo).toBe('rejeito');
  });

  it('nenhum texto tem travessão nem a palavra "lixo"', () => {
    for (const texto of textos(EXPERIMENTOS)) {
      expect(texto, texto).not.toMatch(/[—–]/);
      expect(texto, texto).not.toMatch(/\blixo/i);
    }
  });

  it('o código e o estilo do EcoLab também não', () => {
    const pastas = [join(RAIZ, 'src', 'js', 'modules', 'ecolab')];
    const arquivos = pastas.flatMap((p) => readdirSync(p).map((n) => join(p, n)))
      .concat(join(RAIZ, 'src', 'css', 'components', 'ecolab.css'));
    for (const arquivo of arquivos) {
      const conteudo = readFileSync(arquivo, 'utf8').replace(/─/g, '');
      expect(conteudo, arquivo).not.toMatch(/[—–]/);
      expect(conteudo, arquivo).not.toMatch(/\blixo/i);
    }
  });

  it('o tamanho do experimento é o número de escolhas', () => {
    expect(tamanhoDoExperimento(experimentoPorId('separacao'))).toBe(8);
    expect(tamanhoDoExperimento(experimentoPorId('reciclagem'))).toBe(6);
    expect(tamanhoDoExperimento(experimentoPorId('consumo'))).toBe(5);
  });
});

describe('estrelas', () => {
  it('por erros: nenhum dá 3, até 2 dá 2, mais que isso dá 1', () => {
    expect([0, 1, 2, 3, 10].map(estrelasPorErros)).toEqual([3, 2, 2, 1, 1]);
  });

  it('por rastro: zero dá 3, até 2 dá 2, mais que isso dá 1', () => {
    expect([0, 1, 2, 3, 7].map((r) => estrelasPorRastro(r))).toEqual([3, 2, 2, 1, 1]);
  });

  it('o desenho mostra as ganhas e as que faltam', () => {
    expect(desenhoDeEstrelas(3)).toBe('★★★');
    expect(desenhoDeEstrelas(2)).toBe('★★☆');
    expect(desenhoDeEstrelas(1)).toBe('★☆☆');
  });

  it('só valem inteiros de 1 a 3', () => {
    expect(estrelasDe({ separacao: 2 }, 'separacao')).toBe(2);
    for (const ruim of [0, 4, 2.5, '3', null, -1]) expect(estrelasDe({ separacao: ruim }, 'separacao')).toBe(0);
    expect(estrelasDe(undefined, 'separacao')).toBe(0);
  });

  it('o total soma só experimentos conhecidos', () => {
    expect(totalDeEstrelas({ separacao: 3, reciclagem: 2, inventado: 3 })).toBe(5);
    expect(totalDeEstrelas({})).toBe(0);
  });

  it('a nova partida só grava quando é melhor', () => {
    const progresso = {};
    expect(registrarEstrelas(progresso, 'separacao', 2)).toBe(true);
    expect(registrarEstrelas(progresso, 'separacao', 1)).toBe(false);
    expect(registrarEstrelas(progresso, 'separacao', 2)).toBe(false);
    expect(registrarEstrelas(progresso, 'separacao', 3)).toBe(true);
    expect(registrarEstrelas(progresso, 'separacao', 4)).toBe(false);
    expect(registrarEstrelas(progresso, 'inventado', 3)).toBe(false);
    expect(progresso).toEqual({ separacao: MAX_ESTRELAS });
  });

  it('juntar dois progressos fica com o melhor de cada', () => {
    expect(juntarProgresso({ separacao: 2, reciclagem: 3 }, { separacao: 3, oceanos: 1, x: 3 }))
      .toEqual({ separacao: 3, reciclagem: 3, oceanos: 1 });
  });
});

describe('desbloqueio', () => {
  it('o primeiro vem aberto e os outros esperam o anterior', () => {
    expect(estaAberto({}, 'separacao')).toBe(true);
    expect(estaAberto({}, 'reciclagem')).toBe(false);
    expect(estaAberto({ separacao: 1 }, 'reciclagem')).toBe(true);
    expect(estaAberto({ separacao: 1 }, 'reutilizacao')).toBe(false);
    expect(estaAberto({ separacao: 3, reciclagem: 2 }, 'reutilizacao')).toBe(true);
    expect(estaAberto({}, 'inventado')).toBe(false);
  });

  it('com tudo feito, os nove estão abertos', () => {
    const tudo = Object.fromEntries(EXPERIMENTOS.map((e) => [e.id, 1]));
    for (const e of EXPERIMENTOS) expect(estaAberto(tudo, e.id), e.id).toBe(true);
  });
});

describe('embaralhar os passos', () => {
  it('nunca devolve a ordem certa', () => {
    for (const e of porMecanica('ordenar')) {
      for (let i = 0; i < 200; i++) {
        const ordem = embaralharSemAcertar(e.passos);
        expect(ordem.map((p) => p.id)).not.toEqual(e.passos.map((p) => p.id));
        expect(new Set(ordem)).toEqual(new Set(e.passos));
      }
    }
  });

  it('sorteia de novo quando a primeira tentativa sai na ordem certa', () => {
    // 0,999 em todas as trocas deixa cada elemento no lugar: a primeira
    // rodada sai igual à original, e a segunda tem de mudar.
    const valores = [0.999, 0.999, 0.999, 0, 0, 0];
    const sortear = () => valores.shift() ?? 0;
    const ordem = embaralharSemAcertar(['a', 'b', 'c', 'd'], sortear);
    expect(ordem).not.toEqual(['a', 'b', 'c', 'd']);
    expect(ordem.sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});
