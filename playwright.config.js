import { defineConfig, devices } from '@playwright/test';

// Software rendering keeps the suite runnable on machines without a GPU. It says nothing about real frame rates.
const gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const chromium = { launchOptions: { args: gl, executablePath: process.env.CHROME || undefined } };

export default defineConfig({
  testDir: 'tests/e2e', timeout: 180_000, expect: { timeout: 60_000 }, workers: 1, retries: process.env.CI ? 1 : 0, reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:4173', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', testIgnore: /touch|devices/, use: { ...devices['Desktop Chrome'], viewport: { width: 960, height: 540 }, ...chromium } },
    { name: 'android', testMatch: /touch|layout|devices/, use: { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1, ...chromium } },
    { name: 'firefox', testMatch: /game|layout/, use: { ...devices['Desktop Firefox'], viewport: { width: 960, height: 540 }, launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } } } },
    { name: 'webkit', testMatch: /game|layout/, use: { ...devices['Desktop Safari'], viewport: { width: 960, height: 540 } } },
    { name: 'iphone', testMatch: /touch|layout/, use: { ...devices['iPhone 14 landscape'], deviceScaleFactor: 1 } },
  ],
});
