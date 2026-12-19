import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useAuthStore } from './useAuthStore'

const session = {
  token: 'jwt-token',
  user: { id: 'u1', email: 'admin@example.com', role: 'admin' },
}

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('starts unauthenticated with no stored session', () => {
    const auth = useAuthStore()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.user).toBeNull()
  })

  it('stores and persists a session', () => {
    const auth = useAuthStore()
    auth.setSession(session)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.user?.email).toBe('admin@example.com')
    expect(localStorage.getItem('auth-token')).toBe('jwt-token')
  })

  it('rehydrates the session after a reload', () => {
    useAuthStore().setSession(session)
    setActivePinia(createPinia())
    const auth = useAuthStore()
    expect(auth.token).toBe('jwt-token')
    expect(auth.user?.id).toBe('u1')
  })

  it('ignores a token stored without its account', () => {
    localStorage.setItem('auth-token', 'orphan')
    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it('clears state and storage on logout', () => {
    const auth = useAuthStore()
    auth.setSession(session)
    auth.logout()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.user).toBeNull()
    expect(localStorage.getItem('auth-token')).toBeNull()
    expect(localStorage.getItem('auth-user')).toBeNull()
  })
})
