import { fileURLToPath } from 'node:url'

import { mergeConfig, defineConfig } from 'vitest/config'

import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'happy-dom',
      // Node 26 의 내장 localStorage 가 happy-dom 것을 가리는 문제를 되돌린다.
      setupFiles: ['./vitest.setup.ts'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)
