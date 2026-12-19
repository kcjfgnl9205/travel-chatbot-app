import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import LoginPage from './LoginPage.vue'

const push = vi.fn()

// 라우터 전체를 띄우지 않고 이동 요청만 확인한다.
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

describe('LoginPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    push.mockReset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  async function submit(id: string, password: string) {
    const wrapper = mount(LoginPage)
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue(id)
    await inputs[1]!.setValue(password)
    await wrapper.find('form').trigger('submit')
    // mock 로그인의 네트워크 지연(setTimeout)을 건너뛴다.
    await vi.runAllTimersAsync()
    await flushPromises()
    return wrapper
  }

  it('goes to the dashboard with the demo credentials', async () => {
    await submit('admin', 'admin')
    expect(push).toHaveBeenCalledWith('/')
  })

  it('shows an error and stays put on wrong credentials', async () => {
    const wrapper = await submit('admin', 'wrong')
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('[aria-invalid="true"]').exists()).toBe(true)
  })
})
