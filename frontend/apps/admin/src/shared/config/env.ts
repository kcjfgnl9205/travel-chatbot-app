/**
 * Typed access to Vite environment variables.
 * Define new variables in `.env*` files with the `VITE_` prefix and add them here.
 */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api',
} as const
