import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'

import TestRunDetailModal from './TestRunDetailModal.vue'
import TestRunsPage from './TestRunsPage.vue'

const open = vi.fn()

// 쪽 번호는 주소(`?page=`)에 남는다.
const route = reactive({ query: {} as Record<string, string> })
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ open }),
}))

const run = (id: number, stage: string | null, utterance: string, response: unknown = {}) => ({
  id,
  sessionId: 1,
  utterance,
  intent: 'PLACE_RECOMMEND',
  parsedQuery: null,
  replyText: '추천: 안목해변',
  placeIds: [1, 2],
  trace: stage ? { stage } : null,
  response,
  analyzeMs: 900,
  searchMs: 120,
  totalMs: 1100,
  error: null,
  createdBy: null,
  createdAt: '2026-12-23T01:00:00Z',
})

const kakao = {
  version: '2.0',
  template: {
    outputs: [
      { listCard: { header: { title: '강릉 호텔 추천' }, items: [{ title: '파도호텔' }] } },
      {
        textCard: {
          description: '가자고에게 이어서 말하기',
          buttons: [{ label: '@가자고', action: 'mention' }],
        },
      },
    ],
  },
}

vi.mock('@/entities/v2-test-run', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/v2-test-run')>()),
  useTestRunsQuery: () => ({
    data: ref({
      items: [run(11, 'places', '강릉 호텔 추천', kakao), run(12, 'no-places', '강릉 한옥 호텔')],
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

// 발화 입력창은 자기 몫이 따로다.
vi.mock('@/features/v2-test-run', () => ({
  TestRunForm: defineComponent({ setup: () => () => h('form') }),
}))

describe('TestRunsPage', () => {
  beforeEach(() => open.mockReset())

  const mountPage = () => mount(TestRunsPage)
  const items = () => mountPage().findAll('li')

  it('끝난 곳을 한국어로 보여 준다', () => {
    const text = mountPage().text()
    expect(text).toContain('장소 추천')
    expect(text).toContain('맞는 장소 없음')
  })

  it('추천이 나가지 않은 실행은 눈에 띄게 표시한다', () => {
    const badges = items()
      .filter((li) => li.text().includes('강릉 한옥 호텔'))[0]!
      .findAll('span')
    expect(badges.some((b) => b.classes().join(' ').includes('amber'))).toBe(true)
  })

  it('카카오 응답을 말풍선으로 그린다', () => {
    const text = mountPage().text()
    expect(text).toContain('강릉 호텔 추천')
    expect(text).toContain('파도호텔')
    expect(text).toContain('가자고에게 이어서 말하기')
  })

  it('카카오 응답이 비면 봇이 한 말을 그대로 보여 준다', () => {
    const second = mountPage().findAll('ul')[0]!.element.children[1]!
    expect(second.textContent).toContain('추천: 안목해변')
  })

  it('상세보기를 누르면 그 실행을 모달로 연다', async () => {
    const button = mountPage()
      .findAll('button')
      .find((b) => b.text() === '상세보기')!
    await button.trigger('click')
    expect(open).toHaveBeenCalledWith(
      TestRunDetailModal,
      { run: expect.objectContaining({ id: 11 }) },
      { once: false },
    )
  })
})
