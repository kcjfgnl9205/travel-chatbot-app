import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'

import { router } from '@/app/router'
import { setApiErrorHandler } from '@/shared/api'
import { i18n } from '@/shared/i18n'
import { configureLogger } from '@/shared/lib'
import { useToast } from '@/shared/ui'

import type { App } from 'vue'

/**
 * Registers all global plugins/providers on the Vue app instance.
 * Add new app-wide providers here (error handlers, etc.).
 */
export function registerProviders(app: App): App {
  // Logging level is an app decision, not a call-site one: verbose while
  // developing, warnings and errors only in production. Pass a `sink` here too
  // to ship records somewhere other than the console.
  configureLogger({ level: import.meta.env.DEV ? 'debug' : 'warn' })

  app.use(createPinia())
  app.use(router)
  app.use(VueQueryPlugin)
  app.use(i18n)

  // 실패한 요청을 사용자에게 알리는 일은 인터셉터 한 곳이 맡는다(`rules/60`).
  // 띄우는 방법만 여기서 주입한다 — `shared/api` 는 디자인시스템을 모른다.
  // 화면 안에 인라인으로 보여 주고 싶은 요청은 `skipErrorToast` 헤더로 뺀다.
  const toast = useToast()
  setApiErrorHandler((error) => {
    const [first, ...rest] = error.messages
    toast.error(first ?? '요청을 처리하지 못했습니다', {
      description: rest.length > 0 ? rest.join('\n') : undefined,
    })
  })

  // 세션이 생기면 `setAuthTokenProvider()` / `setUnauthorizedHandler()` 도
  // 여기서 연결한다 — 이 데모 앱에는 아직 세션이 없다.

  return app
}
