import path from 'node:path';
import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.js';

const RAIZ = path.resolve(import.meta.dirname, '../..');

// Medições e capturas de tela. Não fazem parte dos testes: rodam sob demanda
// (npm run medir) e gravam em interno/reforma, fora do repositório.
export default defineConfig({
  ...base,
  testDir: '.',
  outputDir: path.join(RAIZ, 'test-results/medicao'),
  fullyParallel: false,
  workers: 1,
  timeout: 900_000,
  reporter: [['list']],
  projects: [{ name: 'medicao', use: base.projects[0].use }],
  webServer: { ...base.webServer, cwd: RAIZ }
});
