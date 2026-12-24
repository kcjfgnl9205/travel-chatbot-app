import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'

import { router } from '@/app/router'
import { setApiErrorHandler, setAuthTokenProvider, setUnauthorizedHandler } from '@/shared/api'
import { AppRoute } from '@/shared/config/routes'
import { configureLogger } from '@/shared/lib'
import { useAuthStore } from '@/shared/stores'
import { useToast } from '@/shared/ui'

import { queryClientConfig } from './queryClient'

import type { App } from 'vue'

/**
 * Registers all global plugins/providers on the Vue app instance.
 * The admin app is Korean-only, so no i18n is registered. Add app-wide providers
 * (error handlers, etc.) here.
 */
export function registerProviders(app: App): App {
  // Logging level is an app decision, not a call-site one: verbose while
  // developing, warnings and errors only in production. Pass a `sink` here too
  // to ship records somewhere other than the console.
  configureLogger({ level: import.meta.env.DEV ? 'debug' : 'warn' })

  const pinia = createPinia()
  app.use(pinia)
  app.use(router)
  app.use(VueQueryPlugin, { queryClientConfig })

  // Wire the API interceptor (`shared/api/middleware`): it knows *how* to attach a
  // token and react to 401, the app decides *where* those come from. Passing the
  // pinia instance explicitly keeps this independent of the active-pinia timing.
  const auth = useAuthStore(pinia)
  setAuthTokenProvider(() => auth.token)
  setUnauthorizedHandler(async () => {
    auth.logout()
    await router.push(AppRoute.Login)
  })
  // 실패 토스트는 여기 한 곳이 띄운다(rules/60). 조회 화면은 에러를 화면 안에 보여 주므로
  // 쿼리 훅이 `skipErrorToast` 로 빠지고, 등록·삭제 같은 변경 요청만 토스트로 알린다.
  // 401 은 로그인 화면으로 보내는 것 자체가 알림이라 띄우지 않는다.
  const toast = useToast()
  setApiErrorHandler((error) => {
    if (error.status !== 401) toast.error(error.messages[0] ?? error.message)
  })

  return app
}
