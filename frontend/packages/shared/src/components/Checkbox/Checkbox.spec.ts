import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Checkbox from './Checkbox.vue'

describe('Checkbox', () => {
  it('renders a checkbox control', () => {
    const wrapper = mount(Checkbox)
    expect(wrapper.get('[role="checkbox"]')).toBeTruthy()
  })

  it('renders a label linked to the control by id', () => {
    const wrapper = mount(Checkbox, { props: { label: 'Agree' } })
    const id = wrapper.get('[role="checkbox"]').attributes('id')
    expect(wrapper.get('label').attributes('for')).toBe(id)
    expect(wrapper.get('label').text()).toBe('Agree')
  })

  it('reflects the checked state', () => {
    const wrapper = mount(Checkbox, { props: { modelValue: true } })
    expect(wrapper.get('[role="checkbox"]').attributes('data-state')).toBe('checked')
  })

  it('emits update:modelValue when toggled', async () => {
    const wrapper = mount(Checkbox)
    await wrapper.get('[role="checkbox"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([true])
  })

  it('does not toggle when disabled', async () => {
    const wrapper = mount(Checkbox, { props: { disabled: true } })
    await wrapper.get('[role="checkbox"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})
