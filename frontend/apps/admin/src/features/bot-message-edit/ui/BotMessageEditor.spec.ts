import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, toValue, type MaybeRefOrGetter } from 'vue'

import type { BotMessage, BotMessageEntry } from '@/entities/bot-message'
import { ApiError } from '@/shared/api'

import BotMessageEditor from './BotMessageEditor.vue'

interface PreviewState {
  data: ReturnType<typeof ref<{ preview: string; length: number; maxLength: number }>>
  error: ReturnType<typeof ref<ApiError | null>>
  checking: ReturnType<typeof ref<boolean>>
}
const previews = new Map<string, PreviewState>()
const previewOf = (key: string, preview = `${key} 미리보기`): PreviewState => {
  const state = {
    data: ref({ preview, length: 15, maxLength: 1000 }),
    error: ref<ApiError | null>(null),
    checking: ref(false),
  }
  previews.set(key, state)
  return state
}

const updateText = vi.fn()
const resetText = vi.fn()
const confirm = vi.fn()
const success = vi.fn()

vi.mock('../api/useBotMessagePreviewQuery', () => ({
  useBotMessagePreviewQuery: (key: MaybeRefOrGetter<string>) => previews.get(toValue(key)),
}))
vi.mock('../api/useBotMessageMutations', () => ({
  useUpdateBotMessageMutation: () => ({ mutateAsync: updateText, isPending: ref(false) }),
  useResetBotMessageMutation: () => ({ mutateAsync: resetText, isPending: ref(false) }),
}))
vi.mock('@/shared/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/ui')>()),
  useModal: () => ({ confirm }),
  useToast: () => ({ success }),
}))

const base = {
  caution: null,
  format: '말풍선',
  maxLength: 1000,
  placeholders: [],
  required: [],
  customized: false,
  updatedBy: null,
  updatedAt: null,
}
const started: BotMessage = {
  ...base,
  key: 'search.started',
  group: '검색 상황',
  label: '검색 시작',
  when: '처음 묻는 검색이라 결과를 만드는 중일 때',
  caution: '"완료되면 보내드릴게요"라고 하면 안 된다',
  placeholders: [
    { name: '대상', description: '찾는 것', sample: '오사카 호텔' },
    { name: '대상을', description: '대상 + 을/를', sample: '오사카 호텔을' },
  ],
  required: [['대상', '대상을']],
  text: '{대상을} 찾고 있어요.',
  defaultText: '{대상을} 찾고 있어요.',
  preview: '오사카 호텔을 찾고 있어요.',
}
const guideTitle: BotMessage = {
  ...base,
  key: 'guide.title',
  group: '사용 안내',
  label: '사용 가이드 카드 — 제목',
  when: '처음 쓰는 사람에게',
  format: '카드 제목',
  maxLength: 50,
  text: '사용 가이드',
  defaultText: '사용 가이드',
  preview: '사용 가이드',
}
const guideBody: BotMessage = {
  ...guideTitle,
  key: 'guide.body',
  label: '사용 가이드 카드 — 본문',
  format: '카드 본문',
  maxLength: 400,
  text: '이렇게 물어보세요',
  defaultText: '이렇게 물어보세요',
  preview: '이렇게 물어보세요',
}

const single = (override: Partial<BotMessage> = {}): BotMessageEntry => ({
  id: started.key,
  label: started.label,
  group: started.group,
  messages: [{ ...started, ...override }],
})
const card = (title: Partial<BotMessage> = {}, body: Partial<BotMessage> = {}) => ({
  id: guideTitle.key,
  label: '사용 가이드 카드',
  group: guideTitle.group,
  messages: [
    { ...guideTitle, ...title },
    { ...guideBody, ...body },
  ],
})

const mountEditor = (entry: BotMessageEntry) => mount(BotMessageEditor, { props: { entry } })
const button = (wrapper: ReturnType<typeof mountEditor>, text: string) =>
  wrapper.findAll('button').find((b) => b.text() === text)
const field = (wrapper: ReturnType<typeof mountEditor>, label: string) => {
  const id = wrapper
    .findAll('label')
    .find((l) => l.text() === label)!
    .attributes('for')
  return wrapper.get<HTMLTextAreaElement>(`textarea[id="${id}"]`)
}

describe('BotMessageEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    previews.clear()
    previewOf('search.started', '오사카 호텔을 찾고 있어요.')
    previewOf('guide.title', '사용 가이드')
    previewOf('guide.body', '이렇게 물어보세요')
  })

  describe('문구 하나', () => {
    it('주의·필수 빈칸·글자 수와 카톡 미리보기를 보여 준다', () => {
      const wrapper = mountEditor(single())
      expect(wrapper.get('[role="note"]').text()).toContain('완료되면 보내드릴게요')
      expect(wrapper.text()).toContain('필수: {대상} 또는 {대상을}')
      expect(wrapper.text()).toContain('15 / 1000자')
      expect(wrapper.get('[data-testid="kakao-message"]').text()).toBe('오사카 호텔을 찾고 있어요.')
    })

    it('고치지 않았으면 저장할 수 없고, 고치면 그 문구로 저장한다', async () => {
      updateText.mockResolvedValue({})
      const wrapper = mountEditor(single())
      expect(button(wrapper, '저장')!.attributes('disabled')).toBeDefined()
      expect(wrapper.emitted('dirty')).toEqual([[false]])

      await field(wrapper, '문구').setValue('잠깐만요! {대상을} 찾는 중')
      await button(wrapper, '저장')!.trigger('click')
      await flushPromises()

      expect(updateText).toHaveBeenCalledWith({
        key: 'search.started',
        text: '잠깐만요! {대상을} 찾는 중',
      })
      expect(success).toHaveBeenCalled()
      expect(wrapper.emitted('dirty')?.at(-1)).toEqual([true])
    })

    it('검사에 걸리면 이유를 목록으로 보여 주고 저장을 막는다', async () => {
      const wrapper = mountEditor(single())
      await field(wrapper, '문구').setValue('찾는 중')
      previews.get('search.started')!.error.value = new ApiError({
        status: 400,
        messages: ['꼭 들어가야 하는 빈칸이 빠졌다: {대상} 또는 {대상을}'],
      })
      await flushPromises()

      expect(wrapper.get('[role="alert"]').text()).toContain('꼭 들어가야 하는 빈칸이 빠졌다')
      expect(field(wrapper, '문구').attributes('aria-invalid')).toBe('true')
      expect(button(wrapper, '저장')!.attributes('disabled')).toBeDefined()
    })

    it('미리보기를 기다리는 동안에는 저장을 막는다', async () => {
      const wrapper = mountEditor(single())
      await field(wrapper, '문구').setValue('새 문구 {대상}')
      previews.get('search.started')!.checking.value = true
      await flushPromises()
      expect(button(wrapper, '저장')!.attributes('disabled')).toBeDefined()
    })

    it('빈칸 버튼은 커서 자리에 {이름} 을 넣는다', async () => {
      const wrapper = mountEditor(single({ text: '찾고 있어요.' }))
      const textarea = field(wrapper, '문구').element as HTMLTextAreaElement
      textarea.setSelectionRange(0, 0)
      await wrapper.get('button[aria-label^="{대상을} 넣기"]').trigger('click')
      expect(textarea.value).toBe('{대상을}찾고 있어요.')
    })

    it('되돌리기는 고친 문구에만 보이고, 확인 뒤에 되돌린다', async () => {
      expect(button(mountEditor(single()), '기본 문구로 되돌리기')).toBeUndefined()

      confirm.mockResolvedValue(true)
      resetText.mockResolvedValue({})
      const wrapper = mountEditor(single({ customized: true, text: '고친 문구 {대상}' }))
      await button(wrapper, '기본 문구로 되돌리기')!.trigger('click')
      await flushPromises()

      expect(confirm).toHaveBeenCalled()
      expect(resetText).toHaveBeenCalledWith('search.started')
    })

    it('확인창에서 취소하면 되돌리지 않는다', async () => {
      confirm.mockResolvedValue(false)
      const wrapper = mountEditor(single({ customized: true }))
      await button(wrapper, '기본 문구로 되돌리기')!.trigger('click')
      await flushPromises()
      expect(resetText).not.toHaveBeenCalled()
    })
  })

  describe('카드 (제목 + 본문)', () => {
    it('제목·본문 입력칸을 함께 두고, 미리보기는 카드 하나로 그린다', () => {
      const wrapper = mountEditor(card())
      expect(field(wrapper, '제목').element.value).toBe('사용 가이드')
      expect(field(wrapper, '본문').element.value).toBe('이렇게 물어보세요')
      const ps = wrapper.get('[data-testid="kakao-message"]').findAll('p')
      expect(ps.map((p) => p.text())).toEqual(['사용 가이드', '이렇게 물어보세요'])
    })

    it('고친 쪽만 제목 → 본문 순서로 저장한다', async () => {
      updateText.mockResolvedValue({})
      const wrapper = mountEditor(card())
      await field(wrapper, '본문').setValue('새 본문 {멘션}')
      await button(wrapper, '저장')!.trigger('click')
      await flushPromises()
      expect(updateText).toHaveBeenCalledTimes(1)
      expect(updateText).toHaveBeenCalledWith({ key: 'guide.body', text: '새 본문 {멘션}' })

      updateText.mockClear()
      await field(wrapper, '제목').setValue('새 제목')
      await button(wrapper, '저장')!.trigger('click')
      await flushPromises()
      expect(updateText.mock.calls.map(([arg]) => arg.key)).toEqual(['guide.title', 'guide.body'])
    })

    it('한쪽이라도 검사에 걸리면 둘 다 저장하지 않는다', async () => {
      const wrapper = mountEditor(card())
      await field(wrapper, '제목').setValue('새 제목')
      previews.get('guide.body')!.error.value = new ApiError({ status: 400, messages: ['x'] })
      await flushPromises()
      expect(button(wrapper, '저장')!.attributes('disabled')).toBeDefined()
    })

    it('되돌리기는 고친 쪽만 되돌린다', async () => {
      confirm.mockResolvedValue(true)
      resetText.mockResolvedValue({})
      const wrapper = mountEditor(card({}, { customized: true }))
      await button(wrapper, '기본 문구로 되돌리기')!.trigger('click')
      await flushPromises()
      expect(resetText.mock.calls).toEqual([['guide.body']])
    })
  })
})
