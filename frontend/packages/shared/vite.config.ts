import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import svgLoader from 'vite-svg-loader'

// 이 컴포넌트 라이브러리는 소스(.vue)를 그대로 내보내고, 컴파일은 소비하는 앱이 한다.
// 이 설정은 패키지 자체 스펙을 돌릴 때 Vitest 가 SFC 와 `?component` svg 를 변환하기
// 위해서만 존재한다.
export default defineConfig({
  plugins: [vue(), svgLoader()],
})
