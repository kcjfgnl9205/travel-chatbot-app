import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'

import { router } from '@/app/router'
import { setAuthTokenProvider, setUnauthorizedHandler } from '@/shared/api'
import { AppRoute } from '@/shared/config/routes'
import { configureLogger } from '@/shared/lib'
import { useAuthStore } from '@/shared/stores'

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
  app.use(VueQueryPlugin)

  // Wire the API interceptor (`shared/api/middleware`): it knows *how* to attach a
  // token and react to 401, the app decides *where* those come from. Passing the
  // pinia instance explicitly keeps this independent of the active-pinia timing.
  const auth = useAuthStore(pinia)
  setAuthTokenProvider(() => auth.token)
  setUnauthorizedHandler(async () => {
    auth.logout()
    await router.push(AppRoute.Login)
  })

  return app
}
