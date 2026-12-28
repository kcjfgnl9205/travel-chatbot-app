import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

import MessageLogPage from './MessageLogPage.vue'

const route = reactive({ query: {} as Record<string, string> })

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

// 상세에서 뒤로 오면 목록 화면은 새로 만들어지지만 응답은 캐시에 그대로 있다.
// 그 상황을 "마운트 시점에 이미 데이터가 있음"으로 재현한다.
vi.mock('@/entities/analytics', () => ({
  useMessagesQuery: () => ({
    data: ref({ items: [], pagination: { page: 1, pageSize: 20, total: 55 } }),
    isPending: ref(false),
    error: ref(undefined),
    refetch: vi.fn(),
  }),
}))

describe('MessageLogPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    route.query = {}
  })

  it('캐시된 응답으로 다시 들어와도 페이지 이동이 보인다', () => {
    const wrapper = mount(MessageLogPage, {
      global: { stubs: { MessageFilters: true, MessageTable: true, PeriodFilter: true } },
    })

    expect(wrapper.find('select').exists()).toBe(true)
    expect(wrapper.find('nav').exists()).toBe(true)
  })
})
