import { expect, test, type Page } from '@playwright/test'

// 관리자 셸의 핵심 흐름: 인증 가드 → 로그인 → 대시보드 → 사이드바 이동 → 로그아웃.
// 데모 계정(admin/admin)은 공유 스토어의 mock 로그인이 받아 준다.

async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('아이디').fill('admin')
  await page.getByLabel('비밀번호').fill('admin')
  await page.getByRole('button', { name: '로그인' }).click()
}

test('redirects to login when signed out', async ({ page }) => {
  await page.goto('/users')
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
    .getByRole('link', { name: '유저 관리' })
    .click()
  await expect(page).toHaveURL(/\/users$/)
  await expect(page.getByRole('heading', { level: 1, name: '유저 관리' })).toBeVisible()
})

test('logs out back to the login page', async ({ page }) => {
  await login(page)
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)
})
