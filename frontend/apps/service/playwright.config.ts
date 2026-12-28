import { defineConfig, devices } from '@playwright/test'

// 앱마다 다른 포트를 준다 — turbo 가 앱들의 e2e 를 병렬로 돌리는데 `reuseExistingServer`
// 라서, 포트가 같으면 한 앱의 테스트가 다른 앱의 프리뷰 서버에 붙는다.
const PORT = 4174
const baseURL = `http://localhost:${PORT}`

// https://playwright.dev/docs/test-configuration
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Build once, then serve the production bundle for E2E.
  webServer: {
    command: `pnpm run build && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
