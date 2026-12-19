import { fileURLToPath } from 'node:url'

import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'

import viteConfig from './vite.config'

// Reuses the Vite resolve/alias config so tests import exactly like the app.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'happy-dom',
      // Node 26 의 내장 localStorage 가 happy-dom 것을 가리는 문제를 되돌린다.
      setupFiles: ['./vitest.setup.ts'],
      // Unit/component specs live next to source as `*.spec.ts`.
      // Playwright owns everything under `e2e/`.
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'lcov'],
        include: ['src/**/*.{ts,vue}'],
        exclude: [
          'src/**/*.spec.{ts,tsx}',
          'src/**/*.stories.{ts,tsx}',
          'src/shared/api/schema.d.ts',
          'src/main.ts',
        ],
      },
    },
  }),
)
