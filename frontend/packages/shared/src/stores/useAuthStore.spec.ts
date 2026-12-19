import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useAuthStore } from './useAuthStore'

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('starts unauthenticated with no stored token', () => {
    const auth = useAuthStore()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.user).toBeNull()
  })

  it('authenticates with the demo credentials and persists the token', async () => {
    const auth = useAuthStore()
    await auth.login('admin', 'admin')
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.user?.id).toBe('admin')
    expect(localStorage.getItem('auth-token')).toBeTruthy()
  })

  it('rejects invalid credentials', async () => {
    const auth = useAuthStore()
    await expect(auth.login('admin', 'wrong')).rejects.toThrow()
    expect(auth.isAuthenticated).toBe(false)
  })

  it('clears state and storage on logout', async () => {
    const auth = useAuthStore()
    await auth.login('admin', 'admin')
    auth.logout()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.user).toBeNull()
    expect(localStorage.getItem('auth-token')).toBeNull()
  })
})
