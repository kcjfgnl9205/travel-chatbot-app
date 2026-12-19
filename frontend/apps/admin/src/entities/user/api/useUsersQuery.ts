import { useQuery } from '@tanstack/vue-query'

import { apiClient, toApiError } from '@/shared/api'

export const usersQueryKey = ['users'] as const

/**
 * Example server-state hook: fetches users through the typed API client.
 * Pattern to copy for new endpoints — keep query keys colocated with the hook.
 */
export function useUsersQuery() {
  return useQuery({
    queryKey: usersQueryKey,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users')
      // Normalize the backend envelope in one place so every screen reads the same
      // shape (`ApiError.messages`) — see `shared/api/errors.ts`. Pass
      // `response.status` as the second argument when the schema declares error
      // responses (this demo schema declares only a 200, so `response` narrows away).
      if (error) throw toApiError(error)
      return data
    },
  })
}
