import { expect, test, type Page } from '@playwright/test'

// 관리자 셸의 핵심 흐름: 인증 가드 → 로그인 → 대시보드 → 사이드바 이동 → 로그아웃.
// 실제 백엔드에 기대지 않도록 API 를 가로챈다. 로그인만 성공 응답을 주고, 나머지 통계
// 요청은 503 으로 막는다 — 화면이 에러 상태로 그려질 뿐 세션은 끊기지 않는다(401 이 아니라서).

const loginResponse = {
  accessToken: 'e2e-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  account: {
    id: 'e2e-admin',
    email: 'admin@example.com',
    role: 'admin',
    createdAt: '2026-01-01T00:00:00Z',
    lastLoginAt: null,
  },
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) =>
    route.request().url().endsWith('/api/v1/auth/login')
      ? route.fulfill({ json: loginResponse })
      : route.fulfill({ status: 503, json: {} }),
  )
})

async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('이메일').fill('admin@example.com')
  await page.getByLabel('비밀번호').fill('correct horse battery')
  await page.getByRole('button', { name: '로그인' }).click()
}

test('redirects to login when signed out', async ({ page }) => {
  await page.goto('/messages')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: '관리자 로그인' })).toBeVisible()
})

test('signs in and lands on the dashboard', async ({ page }) => {
  await login(page)
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1, name: '대시보드' })).toBeVisible()
})

test('navigates via the sidebar', async ({ page }) => {
  await login(page)
  // 정적 레일과 모바일 드로어가 같은 내비를 쓰므로, 보이는 것 중 첫 번째를 고른다.
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .first()
    .getByRole('link', { name: '대화 로그' })
    .click()
  await expect(page).toHaveURL(/\/messages$/)
  await expect(page.getByRole('heading', { level: 1, name: '대화 로그' })).toBeVisible()
})

test('logs out back to the login page', async ({ page }) => {
  await login(page)
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)
})
