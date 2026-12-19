import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig } from 'vite'
import vueDevTools from 'vite-plugin-vue-devtools'
import svgLoader from 'vite-svg-loader'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    tailwindcss(),
    // `import Icon from './icon.svg?component'` 가 svg 파일을 Vue 컴포넌트로
    // 컴파일한다(svgo 최적화 포함). `?url`·`?raw` 도 그대로 쓸 수 있다.
    svgLoader(),
    // `ANALYZE=true vite build` 는 프로덕션 번들 트리맵을 띄운다.
    process.env.ANALYZE === 'true' &&
      visualizer({ open: true, gzipSize: true, brotliSize: true, filename: 'dist/stats.html' }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // 백엔드가 CORS 프리플라이트(OPTIONS)를 받지 않아 브라우저에서 바로 부를 수 없다.
  // 개발·프리뷰 서버가 같은 출처에서 `/api` 를 백엔드로 넘겨 준다.
  server: {
    proxy: {
      '/api': { target: 'https://bot.puzmu.com', changeOrigin: true },
    },
  },
  // 공유 디자인시스템 패키지는 소스(.vue)를 그대로 내보낸다. 사전 번들을 막아
  // Vite 가 앱 모듈 그래프의 일부로 직접 컴파일하게 한다.
  optimizeDeps: {
    exclude: ['@travel-chatbot-admin/shared'],
  },
})
