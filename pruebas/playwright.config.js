const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: __dirname,
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { locale: 'es-ES', timezoneId: 'Europe/Madrid' },
  projects: [
    /* WebKit es el motor de Safari: lo más parecido al iPhone. */
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
    { name: 'chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } }
  ]
});
