import { mount, RouterLinkStub } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

import { AppRoute, AppRouteName } from '@/shared/config/routes'

import UsersPage from './UsersPage.vue'

const route = reactive({ query: {} as Record<string, string> })
const push = vi.fn()

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push, replace: vi.fn() }),
}))

// 상세에서 뒤로 온 상황 — 마운트 시점에 응답이 이미 캐시에 있다.
vi.mock('@/entities/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/user')>()),
  useUsersQuery: () => ({
    data: ref({
      items: [
        {
          id: 'u1',
          firstSeenAt: '2026-12-01T00:00:00Z',
          lastSeenAt: '2026-12-19T00:00:00Z',
          messageCount: 12,
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 45 },
    }),
    isPending: ref(false),
    error: ref(undefined),
    refetch: vi.fn(),
  }),
}))

describe('UsersPage', () => {
  beforeEach(() => {
    route.query = {}
    push.mockReset()
  })

  function mountPage() {
    return mount(UsersPage, { global: { stubs: { RouterLink: RouterLinkStub } } })
  }

  it('줄을 누르면 그 사용자의 상세로 간다', async () => {
    await mountPage().find('tbody td').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: AppRouteName.UserDetail, params: { id: 'u1' } })
  })

  it('"대화 보기"는 상세가 아니라 그 사람의 대화 로그로 간다', () => {
    const links = mountPage().findAllComponents(RouterLinkStub)
    expect(links).toHaveLength(1)
    expect(links[0]!.props('to')).toEqual({ path: AppRoute.Messages, query: { userId: 'u1' } })
  })

  it('캐시된 응답으로 다시 들어와도 페이지 이동이 보인다', () => {
    expect(mountPage().find('nav').exists()).toBe(true)
  })
})
