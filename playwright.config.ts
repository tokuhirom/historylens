import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // Each test launches its own browser with the extension; keep CI load modest
  workers: process.env.CI ? 1 : undefined,
  retries: process.env.CI ? 1 : 0,
  timeout: 30000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure'
  }
});
