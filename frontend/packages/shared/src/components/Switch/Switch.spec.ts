import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Switch from './Switch.vue'

describe('Switch', () => {
  it('renders a switch control', () => {
    const wrapper = mount(Switch)
    expect(wrapper.get('[role="switch"]')).toBeTruthy()
  })

  it('renders a label linked to the control by id', () => {
    const wrapper = mount(Switch, { props: { label: 'Notify' } })
    const id = wrapper.get('[role="switch"]').attributes('id')
    expect(wrapper.get('label').attributes('for')).toBe(id)
    expect(wrapper.get('label').text()).toBe('Notify')
  })

  it('reflects the on state', () => {
    const wrapper = mount(Switch, { props: { modelValue: true } })
    expect(wrapper.get('[role="switch"]').attributes('data-state')).toBe('checked')
  })

  it('emits update:modelValue when toggled', async () => {
    const wrapper = mount(Switch)
    await wrapper.get('[role="switch"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([true])
  })

  it('does not toggle when disabled', async () => {
    const wrapper = mount(Switch, { props: { disabled: true } })
    await wrapper.get('[role="switch"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})
