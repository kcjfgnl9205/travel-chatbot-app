import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/**
 * Cross-app auth/session store (admin + service share it). Lives in `packages/shared`
 * so every app gets the SAME singleton. `defineStore` registers lazily against the
 * app's active Pinia, so each app only needs `app.use(createPinia())`.
 *
 * 스토어는 세션을 **보관만** 한다. 로그인 요청은 앱마다 API 가 달라서 앱의
 * `features/auth` 가 보내고, 받은 토큰·계정을 `setSession` 으로 넘긴다.
 */

const TOKEN_KEY = 'auth-token'
const USER_KEY = 'auth-user'

export interface AuthUser {
  id: string
  email: string
  role: string
}

export interface AuthSession {
  token: string
  user: AuthUser
}

// 새로고침 뒤에도 사이드바에 계정을 보여 주려고 토큰과 함께 저장해 둔다.
// 손상된 값이면 세션이 없는 것으로 본다.
function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const storedUser = readStoredUser()
  const token = ref<string | null>(storedUser ? localStorage.getItem(TOKEN_KEY) : null)
  const user = ref<AuthUser | null>(token.value ? storedUser : null)

  const isAuthenticated = computed(() => token.value !== null)

  function setSession(session: AuthSession): void {
    token.value = session.token
    user.value = session.user
    localStorage.setItem(TOKEN_KEY, session.token)
    localStorage.setItem(USER_KEY, JSON.stringify(session.user))
  }

  function logout(): void {
    token.value = null
    user.value = null
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }

  return { token, user, isAuthenticated, setSession, logout }
})
