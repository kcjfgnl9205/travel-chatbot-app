import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'

import type { BotMessage, BotMessageEntry } from '@/entities/bot-message'

import BotMessagesPage from './BotMessagesPage.vue'

const msg = (key: string, group: string, label: string, format = '말풍선') =>
  ({
    key,
    group,
    label,
    format,
    when: '언제',
    preview: '미리보기',
    customized: false,
  }) as BotMessage

const confirm = vi.fn()

vi.mock('@/entities/bot-message', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/bot-message')>()),
  useBotMessagesQuery: () => ({
    data: ref({
      items: [
        msg('guide.title', '사용 안내', '사용 가이드 카드 — 제목', '카드 제목'),
        msg('guide.body', '사용 안내', '사용 가이드 카드 — 본문', '카드 본문'),
        msg('slow', '사용 안내', '답이 늦을 때'),
        msg('search.started', '검색 상황', '검색 시작'),
      ],
    }),
    isPending: ref(false),
    error: ref(null),
    refetch: vi.fn(),
  }),
}))
// 편집창은 자기 스펙이 있으므로, 여기서는 어떤 문구를 받았는지와 dirty 신호만 흉내 낸다.
vi.mock('@/features/bot-message-edit', () => ({
  BotMessageEditor: defineComponent({
    props: { entry: { type: Object, required: true } },
    emits: ['dirty'],
    setup:
      (props, { emit }) =>
      () =>
        h('div', { 'data-testid': 'editor' }, [
          (props.entry as BotMessageEntry).label,
          h('button', { 'data-testid': 'make-dirty', onClick: () => emit('dirty', true) }),
        ]),
  }),
}))
vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ confirm }),
}))

const item = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAll('nav button').find((b) => b.text().includes(label))!

describe('BotMessagesPage', () => {
  beforeEach(() => confirm.mockReset())

  it('가이드 카드(제목·본문 한 항목)와 답이 늦을 때만 보여 주고 첫 편집창에 연다', () => {
    const wrapper = mount(BotMessagesPage)
    expect(wrapper.findAll('nav h2').map((h) => h.text())).toEqual(['사용 안내'])
    expect(wrapper.find('nav').text()).not.toContain('검색 시작')
    expect(wrapper.get('[data-testid="editor"]').text()).toBe('사용 가이드 카드')
    expect(item(wrapper, '사용 가이드').attributes('aria-current')).toBe('true')
    expect(wrapper.findAll('nav li')).toHaveLength(2)
  })

  it('고친 게 없으면 묻지 않고 옮긴다', async () => {
    const wrapper = mount(BotMessagesPage)
    await item(wrapper, '답이 늦을 때').trigger('click')
    await flushPromises()
    expect(confirm).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="editor"]').text()).toBe('답이 늦을 때')
  })

  it('고치던 중이면 확인을 받고, 취소하면 그대로 머문다', async () => {
    confirm.mockResolvedValue(false)
    const wrapper = mount(BotMessagesPage)
    await wrapper.get('[data-testid="make-dirty"]').trigger('click')
    await item(wrapper, '답이 늦을 때').trigger('click')
    await flushPromises()

    expect(confirm).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="editor"]').text()).toBe('사용 가이드 카드')
  })
})
