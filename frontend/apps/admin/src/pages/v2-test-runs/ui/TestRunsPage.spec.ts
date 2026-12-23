import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'

import { AppRouteName } from '@/shared/config/routes'

import TestRunsPage from './TestRunsPage.vue'

const route = reactive({ query: {} as Record<string, string> })
const push = vi.fn()

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push, replace: vi.fn() }),
}))

const run = (id: number, stage: string | null, utterance: string) => ({
  id,
  sessionId: 1,
  utterance,
  intent: 'PLACE_RECOMMEND',
  parsedQuery: null,
  replyText: '추천: 안목해변',
  placeIds: [1, 2],
  trace: stage ? { stage } : null,
  response: {},
  analyzeMs: 900,
  searchMs: 120,
  totalMs: 1100,
  error: null,
  createdBy: null,
  createdAt: '2026-12-23T01:00:00Z',
})

vi.mock('@/entities/v2-test-run', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/v2-test-run')>()),
  useTestRunsQuery: () => ({
    data: ref({
      items: [run(11, 'places', '강릉 호텔 추천'), run(12, 'no-places', '강릉 한옥 호텔')],
      pagination: { page: 1, pageSize: 20, total: 2, totalPages: 1, hasNext: false },
    }),
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
  useTestSessionsQuery: () => ({
    data: ref({ items: [{ id: 1, title: '강릉 묶음' }] }),
    isPending: ref(false),
    error: ref(null),
  }),
}))

// 발화 입력창은 자기 몫이 따로다. 여기서는 "돌렸다" 신호만 흉내 낸다.
vi.mock('@/features/v2-test-run', () => ({
  TestRunForm: defineComponent({
    emits: ['ran'],
    setup:
      (_props, { emit }) =>
      () =>
        h('button', { 'data-testid': 'ran', onClick: () => emit('ran', { id: 99, sessionId: 1 }) }),
  }),
}))

describe('TestRunsPage', () => {
  beforeEach(() => {
    route.query = {}
    push.mockReset()
  })

  const mountPage = () => mount(TestRunsPage)

  it('끝난 곳을 한국어로 보여 준다', () => {
    const text = mountPage().find('tbody').text()
    expect(text).toContain('장소 추천')
    expect(text).toContain('맞는 장소 없음')
  })

  it('추천이 나가지 않은 실행은 눈에 띄게 표시한다', () => {
    const badges = mountPage().findAll('tbody tr')[1]!.findAll('span')
    expect(badges.some((b) => b.classes().join(' ').includes('amber'))).toBe(true)
  })

  it('줄을 누르면 그 실행의 과정으로 간다', async () => {
    await mountPage().find('tbody td').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: AppRouteName.V2TestRunDetail, params: { id: '11' } })
  })

  it('새로 돌리면 바로 그 결과를 연다 — 과정을 보려고 돌리는 화면이다', async () => {
    await mountPage().find('[data-testid="ran"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: AppRouteName.V2TestRunDetail, params: { id: '99' } })
  })
})
