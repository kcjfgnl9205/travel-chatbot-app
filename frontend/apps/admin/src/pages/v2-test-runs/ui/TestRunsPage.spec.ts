import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'

import TestRunDetailModal from './TestRunDetailModal.vue'
import TestRunsPage from './TestRunsPage.vue'

const open = vi.fn()
const runsQuery = vi.fn()
const send = vi.fn()

vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ open }),
}))

const run = (id: number, utterance: string, response: unknown = {}) => ({
  id,
  sessionId: 7,
  utterance,
  intent: 'PLACE_RECOMMEND',
  parsedQuery: null,
  replyText: `답 ${id}`,
  placeIds: [],
  trace: null,
  response,
  analyzeMs: 900,
  searchMs: 120,
  totalMs: 1100,
  error: null,
  createdBy: null,
  createdAt: '2026-12-23T06:12:00Z',
})

const kakao = {
  version: '2.0',
  template: { outputs: [{ simpleText: { text: '강릉 어디가 좋을까요?' } }] },
}

vi.mock('@/entities/v2-test-run', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/v2-test-run')>()),
  useTestRunsQuery: (query: () => unknown, options: { enabled: () => boolean }) => {
    runsQuery(query(), options.enabled())
    return {
      // 서버는 최근 것부터 준다.
      data: ref({ items: [run(12, '두 번째 말'), run(11, '첫 번째 말', kakao)] }),
      isPending: ref(false),
      error: ref(null),
      refetch: vi.fn(),
    }
  },
  useTestSessionsQuery: () => ({ data: ref({ items: [{ id: 7 }] }), isPending: ref(false) }),
}))

// 입력창은 자기 스펙이 따로 있다 — 여기서는 보낸 뒤 일어나는 일만 흉내 낸다.
vi.mock('@/features/v2-test-run', () => ({
  TestRunForm: defineComponent({
    name: 'TestRunForm',
    props: { sessionId: { type: Number, default: null } },
    emits: ['sending', 'ran', 'failed'],
    setup: (props, { expose }) => {
      expose({ send })
      return () => h('form', { 'data-session': props.sessionId })
    },
  }),
}))

describe('TestRunsPage', () => {
  beforeEach(() => {
    open.mockReset()
    runsQuery.mockReset()
  })

  it('가장 최근 채팅방의 대화를 불러오고, 거기에 이어서 보낸다', () => {
    const wrapper = mount(TestRunsPage)
    expect(runsQuery).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 7 }), true)
    expect(wrapper.find('form').attributes('data-session')).toBe('7')
  })

  it('오래된 말부터 위에서 아래로 쌓는다', () => {
    const text = mount(TestRunsPage).text()
    expect(text.indexOf('첫 번째 말')).toBeLessThan(text.indexOf('두 번째 말'))
    expect(text).toContain('강릉 어디가 좋을까요?')
    // 카카오 응답이 비면 봇이 한 말을 그대로.
    expect(text).toContain('답 12')
  })

  it('실행 id 옆 i 를 누르면 그 실행을 모달로 연다', async () => {
    const wrapper = mount(TestRunsPage)
    expect(wrapper.text()).toContain('#11')
    await wrapper.find('button[aria-label="실행 #11 상세보기"]').trigger('click')
    expect(open).toHaveBeenCalledWith(
      TestRunDetailModal,
      { run: expect.objectContaining({ id: 11 }) },
      { once: false },
    )
  })

  it('보내면 내 말을 먼저 그리고, 답이 오면 그 자리에 답을 붙인다', async () => {
    const wrapper = mount(TestRunsPage)
    const form = wrapper.findComponent({ name: 'TestRunForm' })
    form.vm.$emit('sending', '세 번째 말')
    await nextTick()
    expect(wrapper.text()).toContain('세 번째 말')
    expect(wrapper.find('[role="status"]').exists()).toBe(true)

    form.vm.$emit('ran', run(13, '세 번째 말'))
    await nextTick()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('답 13')
  })

  it('채팅방에서 단추를 누르면 입력창으로 그 문장을 보낸다', () => {
    const wrapper = mount(TestRunsPage)
    wrapper.findComponent({ name: 'KakaoRoom' }).vm.$emit('say', '서울에서 오사카 항공권')
    expect(send).toHaveBeenCalledWith('서울에서 오사카 항공권')
  })
})
