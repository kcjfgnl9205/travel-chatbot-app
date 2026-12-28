import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import TestRunForm from './TestRunForm.vue'

const mutateAsync = vi.fn()

vi.mock('../api/useRunTestMutation', () => ({
  useRunTestMutation: () => ({ mutateAsync, isPending: ref(false) }),
}))

const flush = () => new Promise((resolve) => setTimeout(resolve))

describe('TestRunForm', () => {
  beforeEach(() => {
    mutateAsync.mockReset()
  })

  const typed = async (text: string) => {
    const wrapper = mount(TestRunForm, { props: { sessionId: 7 } })
    await wrapper.find('textarea').setValue(text)
    return wrapper
  }

  it('Enter 로 그 채팅방에 보내고, 보내는 순간 입력창을 비운다', async () => {
    mutateAsync.mockResolvedValue({ id: 1, sessionId: 7 })
    const wrapper = await typed('강릉 호텔')
    await wrapper.find('textarea').trigger('keydown', { key: 'Enter' })
    expect(mutateAsync).toHaveBeenCalledWith({ utterance: '강릉 호텔', sessionId: 7, title: null })
    expect(wrapper.emitted('sending')).toEqual([['강릉 호텔']])
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('')
    await flush()
    expect(wrapper.emitted('ran')).toEqual([[{ id: 1, sessionId: 7 }]])
  })

  it('Shift+Enter 는 줄바꿈이고, 한글 조합 중 Enter 는 보내지 않는다', async () => {
    const wrapper = await typed('강릉')
    await wrapper.find('textarea').trigger('keydown', { key: 'Enter', shiftKey: true })
    await wrapper.find('textarea').trigger('keydown', { key: 'Enter', isComposing: true })
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('빈 말은 보내지 않는다', async () => {
    const wrapper = await typed('   ')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
    await wrapper.find('form').trigger('submit')
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('실패하면 친 말을 돌려놓는다', async () => {
    mutateAsync.mockRejectedValue(new Error('500'))
    const wrapper = await typed('강릉 호텔')
    await wrapper.find('form').trigger('submit')
    await flush()
    expect(wrapper.emitted('failed')).toHaveLength(1)
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('강릉 호텔')
  })

  it('너무 길면 보내지 않고 입력창과 이어진 오류를 보여 준다', async () => {
    const wrapper = await typed('가'.repeat(1001))
    await wrapper.find('form').trigger('submit')
    expect(mutateAsync).not.toHaveBeenCalled()
    const error = wrapper.find('[role="alert"]')
    expect(error.text()).toContain('1000자')
    expect(wrapper.find('textarea').attributes('aria-describedby')).toBe(error.attributes('id'))
  })

  it('채팅방 단추로 보낼 때는 치던 말을 건드리지 않는다', async () => {
    mutateAsync.mockResolvedValue({ id: 2, sessionId: 7 })
    const wrapper = await typed('치던 말')
    await (wrapper.vm as unknown as { send: (t: string) => Promise<boolean> }).send(
      '서울에서 후쿠오카 2027년 1월 항공권',
    )
    expect(mutateAsync).toHaveBeenCalledWith({
      utterance: '서울에서 후쿠오카 2027년 1월 항공권',
      sessionId: 7,
      title: null,
    })
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('치던 말')
  })
})
