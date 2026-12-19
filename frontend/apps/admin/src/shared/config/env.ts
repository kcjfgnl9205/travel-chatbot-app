/**
 * Typed access to Vite environment variables.
 * Define new variables in `.env*` files with the `VITE_` prefix and add them here.
 */
export const env = {
  // 명세의 경로가 이미 `/api/v1/...` 로 시작해서 기본값은 같은 출처('')다.
  // 개발 서버는 vite proxy 가 `/api` 를 백엔드로 넘긴다(`vite.config.ts`).
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
} as const
