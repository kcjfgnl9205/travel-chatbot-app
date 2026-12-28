import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Input from './Input.vue'

describe('Input', () => {
  it('renders the current value', () => {
    const wrapper = mount(Input, { props: { modelValue: 'hello' } })
    expect(wrapper.get('input').element.value).toBe('hello')
  })

  it('emits update:modelValue on input (v-model)', async () => {
    const wrapper = mount(Input)
    await wrapper.get('input').setValue('typed')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['typed'])
  })

  it('renders a label linked to the input by id', () => {
    const wrapper = mount(Input, { props: { label: 'Email' } })
    const id = wrapper.get('input').attributes('id')
    expect(wrapper.get('label').attributes('for')).toBe(id)
    expect(wrapper.get('label').text()).toBe('Email')
  })

  it('wires error state to aria and shows the message', () => {
    const wrapper = mount(Input, { props: { error: 'Required' } })
    const input = wrapper.get('input')
    expect(input.attributes('aria-invalid')).toBe('true')
    const describedby = input.attributes('aria-describedby')
    expect(describedby).toBeTruthy()
    expect(wrapper.get(`#${describedby}`).text()).toBe('Required')
    expect(input.classes()).toContain('border-red-500')
  })

  it('applies size classes', () => {
    expect(
      mount(Input, { props: { size: 'lg' } })
        .get('input')
        .classes(),
    ).toContain('h-11')
  })

  it('merges an external class and resolves conflicts via tailwind-merge', () => {
    // default size `md` is `px-3`; passing `px-1` should win and drop `px-3`.
    const classes = mount(Input, { props: { class: 'px-1' } })
      .get('input')
      .classes()
    expect(classes).toContain('px-1')
    expect(classes).not.toContain('px-3')
  })

  it('disables the input', () => {
    const wrapper = mount(Input, { props: { disabled: true } })
    expect(wrapper.get('input').attributes('disabled')).toBeDefined()
  })
})
