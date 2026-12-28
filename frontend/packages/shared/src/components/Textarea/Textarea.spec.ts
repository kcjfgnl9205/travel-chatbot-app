import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Textarea from './Textarea.vue'

describe('Textarea', () => {
  it('renders the current value', () => {
    const wrapper = mount(Textarea, { props: { modelValue: 'hello' } })
    expect(wrapper.get('textarea').element.value).toBe('hello')
  })

  it('emits update:modelValue on input (v-model)', async () => {
    const wrapper = mount(Textarea)
    await wrapper.get('textarea').setValue('typed')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['typed'])
  })

  it('renders a label linked to the textarea by id', () => {
    const wrapper = mount(Textarea, { props: { label: 'Bio' } })
    const id = wrapper.get('textarea').attributes('id')
    expect(wrapper.get('label').attributes('for')).toBe(id)
    expect(wrapper.get('label').text()).toBe('Bio')
  })

  it('wires error state to aria and shows the message', () => {
    const wrapper = mount(Textarea, { props: { error: 'Required' } })
    const field = wrapper.get('textarea')
    expect(field.attributes('aria-invalid')).toBe('true')
    const describedby = field.attributes('aria-describedby')
    expect(describedby).toBeTruthy()
    expect(wrapper.get(`#${describedby}`).text()).toBe('Required')
  })

  it('applies the rows attribute', () => {
    expect(
      mount(Textarea, { props: { rows: 8 } })
        .get('textarea')
        .attributes('rows'),
    ).toBe('8')
  })

  it('disables the textarea', () => {
    const wrapper = mount(Textarea, { props: { disabled: true } })
    expect(wrapper.get('textarea').attributes('disabled')).toBeDefined()
  })
})
