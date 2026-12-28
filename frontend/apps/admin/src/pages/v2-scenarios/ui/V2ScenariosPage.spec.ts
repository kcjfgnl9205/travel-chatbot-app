import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'

import { Tabs } from '@/shared/ui'

import ScenarioCase from './ScenarioCase.vue'
import V2ScenariosPage from './V2ScenariosPage.vue'

const route = reactive({ query: {} as Record<string, string> })
const replace = vi.fn()

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace }),
}))

const mountPage = () => mount(V2ScenariosPage, { global: { stubs: { RouterLink: true } } })

describe('V2ScenariosPage', () => {
  beforeEach(() => {
    route.query = {}
    replace.mockClear()
  })

  it('주소에 분야가 없으면 항공권 사례를 보여 준다', () => {
    const wrapper = mountPage()
    expect(wrapper.text()).toContain('항공권 발화 사례')
    expect(wrapper.text()).not.toContain('준비 중입니다.')
    expect(wrapper.findAllComponents(ScenarioCase).length).toBeGreaterThan(0)
  })

  it('관광지 사례를 보여 준다', () => {
    route.query = { tab: 'attraction' }
    const wrapper = mountPage()
    expect(wrapper.text()).toContain('관광지 발화 사례')
    expect(wrapper.findAllComponents(ScenarioCase).length).toBeGreaterThan(0)
  })

  it('호텔은 아직 준비 중으로 보여 준다', () => {
    route.query = { tab: 'hotel' }
    const wrapper = mountPage()
    expect(wrapper.text()).toContain('준비 중입니다.')
    expect(wrapper.findAllComponents(ScenarioCase)).toHaveLength(0)
  })

  it('분야를 고르면 주소에 남기고, 첫 분야로 돌아오면 주소를 비운다', async () => {
    const wrapper = mountPage()
    const tabs = wrapper.findComponent(Tabs)
    await tabs.vm.$emit('update:modelValue', 'hotel')
    await tabs.vm.$emit('update:modelValue', 'flight')
    expect(replace.mock.calls).toEqual([[{ query: { tab: 'hotel' } }], [{ query: {} }]])
  })
})
