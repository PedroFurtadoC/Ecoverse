import { describe, it, expect } from 'vitest';
import {
  DEGRAUS, FPS_MINIMO, lerGuardado, desenhadoPelaCpu, degrauInicial, proximoDegrau
} from '../../src/js/modules/globo-qualidade.js';

const DIA = 24 * 60 * 60 * 1000;
const AGORA = 1_800_000_000_000;
const guardado = (degrau, quando) => JSON.stringify({ degrau, quando });

describe('qualidade do globo', () => {
  it('os degraus só diminuem a resolução, e o último abre mão da atmosfera', () => {
    expect(DEGRAUS[0].escala).toBe(1);
    for (let i = 1; i < DEGRAUS.length; i++) expect(DEGRAUS[i].escala).toBeLessThan(DEGRAUS[i - 1].escala);
    expect(DEGRAUS.filter((d) => d.semAtmosfera)).toEqual([DEGRAUS.at(-1)]);
    expect(new Set(DEGRAUS.map((d) => d.nome)).size).toBe(DEGRAUS.length);
  });

  it('reconhece o WebGL desenhado pela CPU', () => {
    expect(desenhadoPelaCpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(true);
    expect(desenhadoPelaCpu('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(desenhadoPelaCpu('Microsoft Basic Render Driver')).toBe(true);
    expect(desenhadoPelaCpu('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)')).toBe(false);
    expect(desenhadoPelaCpu('Mali-G52')).toBe(false);
    expect(desenhadoPelaCpu('')).toBe(false);
    expect(desenhadoPelaCpu(null)).toBe(false);
  });

  it('começa no alto com placa de vídeo e mais baixo sem ela', () => {
    expect(degrauInicial()).toBe(0);
    expect(degrauInicial({ pelaCpu: true })).toBe(2);
  });

  it('o degrau guardado manda, mesmo com placa de vídeo', () => {
    expect(degrauInicial({ guardado: 3, pelaCpu: false })).toBe(3);
    expect(degrauInicial({ guardado: 0, pelaCpu: true })).toBe(0);
    expect(degrauInicial({ guardado: 99 })).toBe(DEGRAUS.length - 1);
  });

  it('desce um degrau por vez quando a fluidez fica abaixo do mínimo, e nunca sobe', () => {
    expect(proximoDegrau(0, FPS_MINIMO - 1)).toBe(1);
    expect(proximoDegrau(1, 12)).toBe(2);
    expect(proximoDegrau(0, FPS_MINIMO)).toBe(0);
    expect(proximoDegrau(2, 120)).toBe(2);
    expect(proximoDegrau(DEGRAUS.length - 1, 5)).toBe(DEGRAUS.length - 1);
  });

  it('o que foi guardado vale por uma semana', () => {
    expect(lerGuardado(guardado(2, AGORA - DIA), AGORA)).toBe(2);
    expect(lerGuardado(guardado(2, AGORA - 8 * DIA), AGORA)).toBeNull();
  });

  it('descarta o que não tem o formato esperado', () => {
    expect(lerGuardado(null, AGORA)).toBeNull();
    expect(lerGuardado('não é json', AGORA)).toBeNull();
    expect(lerGuardado(guardado(7, AGORA), AGORA)).toBeNull();
    expect(lerGuardado(guardado(-1, AGORA), AGORA)).toBeNull();
    expect(lerGuardado(guardado(1.5, AGORA), AGORA)).toBeNull();
    expect(lerGuardado(guardado(1, AGORA + DIA), AGORA)).toBeNull();
    expect(lerGuardado(JSON.stringify({ degrau: 1 }), AGORA)).toBeNull();
  });
});
