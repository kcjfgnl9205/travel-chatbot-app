import createClient from 'openapi-fetch'

import { env } from '@/shared/config/env'

import { authMiddleware } from './middleware'

import type { paths } from './schema'

/**
 * Type-safe API client backed by the OpenAPI schema in `./schema.d.ts`.
 * Paths, params and responses are all inferred from the generated types.
 */
export const apiClient = createClient<paths>({
  baseUrl: env.apiBaseUrl,
})

// Central interceptor: attaches the session token and reacts to 401s. What the
// token is and what a 401 should do are wired by the app (`app/providers`).
apiClient.use(authMiddleware)
