// @ts-check
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const envFile = path.resolve(process.cwd(), '.env');
if (!process.env.SUPABASE_URL || !process.env.TEST_EMAIL) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    // La variable de entorno obligatoria faltará y las pruebas lo reportarán.
  }
}

const appPort = Number.parseInt(process.env.PORT ?? '3000', 10);
const baseURL = process.env.APP_URL ?? `http://127.0.0.1:${appPort}`;

export default defineConfig({
  testDir: './tests',
  globalSetup: './tests/global-setup.js',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    storageState: 'tests/.auth/sesion.json',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'escritorio',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'movil',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: 'npm start',
    url: `${baseURL}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'ignore',
  },
});
