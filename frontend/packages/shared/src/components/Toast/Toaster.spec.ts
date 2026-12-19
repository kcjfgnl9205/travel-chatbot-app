import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useToast } from '../../composables/useToast'

import Toaster from './Toaster.vue'

afterEach(() => {
  useToast().clear()
})

/** reka 의 Toast 는 뷰포트로 옮겨 그리므로 document 전체에서 찾는다. */
function mountToaster() {
  return mount(Toaster, { attachTo: document.body })
}

describe('Toaster', () => {
  it('큐가 비어 있으면 토스트를 그리지 않는다', () => {
    mountToaster()
    expect(document.body.querySelector('[role="status"]')).toBeNull()
  })

  it('큐에 쌓인 제목과 설명을 보여 준다', async () => {
    const toast = useToast()
    mountToaster()

    toast.success('저장했습니다', { description: '3건이 반영됐습니다' })
    await nextTick()

    expect(document.body.textContent).toContain('저장했습니다')
    expect(document.body.textContent).toContain('3건이 반영됐습니다')
  })

  it('변형에 따라 색이 달라진다', async () => {
    const toast = useToast()
    const wrapper = mountToaster()

    toast.error('실패했습니다')
    await nextTick()

    expect(wrapper.html()).toContain('bg-red-50')
  })

  it('닫기 버튼에 접근성 이름이 붙는다', async () => {
    const toast = useToast()
    mountToaster()

    toast.info('알림')
    await nextTick()

    expect(document.body.querySelector('[aria-label="닫기"]')).not.toBeNull()
  })

  it('닫아도 퇴장 각본이 끝나기 전에는 큐에서 지우지 않는다', async () => {
    vi.useFakeTimers()
    try {
      const toast = useToast()
      mountToaster()

      toast.info('알림')
      await nextTick()
      document.body.querySelector<HTMLElement>('[aria-label="닫기"]')?.click()
      await nextTick()

      // 여기서 지워 버리면 DOM 이 먼저 사라져 퇴장 애니메이션이 재생되지 않는다.
      expect(toast.items.value).toHaveLength(1)

      vi.advanceTimersByTime(500)
      await nextTick()
      expect(toast.items.value).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('외부 클래스는 tailwind-merge 로 합쳐진다', () => {
    const wrapper = mount(Toaster, { props: { class: 'bottom-auto top-0' } })
    expect(wrapper.html()).toContain('top-0')
    expect(wrapper.html()).not.toContain('bottom-0')
  })
})
