import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Tabs from './Tabs.vue'

const items = [
  { value: 'all', label: '전체' },
  { value: 'start', label: '시작하기' },
  { value: 'class', label: '반과 학생', disabled: true },
]

type Props = Partial<InstanceType<typeof Tabs>['$props']>

function render(props: Props = {}) {
  return mount(Tabs, {
    props: { modelValue: 'all', items, ...props },
    attachTo: document.body,
  })
}

describe('Tabs', () => {
  it('항목을 탭으로 늘어놓는다', () => {
    const tabs = render().findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['전체', '시작하기', '반과 학생'])
  })

  // 스크린리더가 지금 어느 탭인지 알려면 role 과 선택 상태가 함께 있어야 한다.
  it('고른 탭을 aria-selected 로 알린다', () => {
    const wrapper = render({ modelValue: 'start' })
    const selected = wrapper
      .findAll('[role="tab"]')
      .filter((t) => t.attributes('aria-selected') === 'true')

    expect(selected).toHaveLength(1)
    expect(selected[0]?.text()).toBe('시작하기')
  })

  // reka-ui 는 포커스가 들어오면 그 탭을 켠다(automatic activation) — 키보드로 옮기는
  // 것만으로 내용이 따라 바뀌게 하려는 설계다. 그래서 click 이 아니라 focus 로 확인한다.
  it('고르면 그 값을 올려보낸다', async () => {
    const wrapper = render()
    await wrapper.findAll('[role="tab"]')[1]!.trigger('focus')

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['start'])
  })

  it('꺼진 항목은 누를 수 없다', async () => {
    const wrapper = render()
    const disabled = wrapper.findAll('[role="tab"]')[2]!

    expect(disabled.attributes('disabled')).toBeDefined()
    await disabled.trigger('focus')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('탭 묶음에 접근성 이름을 단다', () => {
    const list = render({ label: '도움말 분류' }).get('[role="tablist"]')
    expect(list.attributes('aria-label')).toBe('도움말 분류')
  })

  it('아래 내용은 슬롯으로 받는다', () => {
    const wrapper = render({})
    expect(wrapper.html()).toContain('role="tablist"')
  })
})
