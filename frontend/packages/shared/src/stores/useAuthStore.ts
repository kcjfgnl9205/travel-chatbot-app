import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/**
 * Cross-app auth/session store (admin + service share it). Lives in `packages/shared`
 * so every app gets the SAME singleton. `defineStore` registers lazily against the
 * app's active Pinia, so each app only needs `app.use(createPinia())`.
 *
 * The `login` here is a **mock** — swap the credential check for a real request
 * (`@/shared/api`) and store the returned token/user.
 */

const STORAGE_KEY = 'auth-token'

/** Demo credentials for the mock login — remove once a real API is wired. */
const DEMO_CREDENTIALS = { id: 'admin', password: 'admin' }

export interface AuthUser {
  id: string
  name: string
}

export const useAuthStore = defineStore('auth', () => {
  // Rehydrate from localStorage so a refresh keeps the session.
  const token = ref<string | null>(localStorage.getItem(STORAGE_KEY))
  const user = ref<AuthUser | null>(
    token.value ? { id: DEMO_CREDENTIALS.id, name: 'Administrator' } : null,
  )

  const isAuthenticated = computed(() => token.value !== null)

  /** Mock sign-in. Replace the credential check with a real API call. */
  async function login(id: string, password: string): Promise<void> {
    // Simulate a network round-trip.
    await new Promise((resolve) => setTimeout(resolve, 300))

    if (id !== DEMO_CREDENTIALS.id || password !== DEMO_CREDENTIALS.password) {
      throw new Error('아이디 또는 비밀번호가 올바르지 않습니다.')
    }

    const issued = `mock-token-${id}`
    token.value = issued
    user.value = { id, name: 'Administrator' }
    localStorage.setItem(STORAGE_KEY, issued)
  }

  function logout(): void {
    token.value = null
    user.value = null
    localStorage.removeItem(STORAGE_KEY)
  }

  return { token, user, isAuthenticated, login, logout }
})
