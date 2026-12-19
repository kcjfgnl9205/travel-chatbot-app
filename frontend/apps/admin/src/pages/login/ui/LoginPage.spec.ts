import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import LoginPage from './LoginPage.vue'

const push = vi.fn()
const mutateAsync = vi.fn()

// 라우터·API 를 띄우지 않고 페이지가 하는 일(입력 전달·이동·문구 표시)만 확인한다.
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/features/auth', () => ({
  useLoginMutation: () => ({ mutateAsync, isPending: ref(false) }),
}))

describe('LoginPage', () => {
  beforeEach(() => {
    push.mockReset()
    mutateAsync.mockReset()
  })

  async function submit(email: string, password: string) {
    const wrapper = mount(LoginPage)
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue(email)
    await inputs[1]!.setValue(password)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return wrapper
  }

  it('sends the trimmed email and goes to the dashboard', async () => {
    mutateAsync.mockResolvedValue({})
    await submit(' admin@example.com ', 'secret-password')
    expect(mutateAsync).toHaveBeenCalledWith({
      email: 'admin@example.com',
      password: 'secret-password',
    })
    expect(push).toHaveBeenCalledWith('/')
  })

  it('shows the error and stays put when login fails', async () => {
    mutateAsync.mockRejectedValue(new Error('이메일 또는 비밀번호가 올바르지 않습니다.'))
    const wrapper = await submit('admin@example.com', 'wrong-password')
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('[aria-invalid="true"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('이메일 또는 비밀번호가 올바르지 않습니다.')
  })
})
