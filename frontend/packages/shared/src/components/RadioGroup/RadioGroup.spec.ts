import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'

import Radio from './Radio.vue'
import RadioGroup from './RadioGroup.vue'

const Host = defineComponent({
  components: { RadioGroup, Radio },
  props: { modelValue: { type: String, default: '' }, disabled: Boolean },
  emits: ['update:modelValue'],
  template: `
    <RadioGroup :model-value="modelValue" :disabled="disabled" @update:model-value="$emit('update:modelValue', $event)">
      <Radio value="free" label="Free" />
      <Radio value="pro" label="Pro" />
    </RadioGroup>
  `,
})

describe('RadioGroup', () => {
  it('renders a radio for each option with its label', () => {
    const wrapper = mount(Host)
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios).toHaveLength(2)
    expect(wrapper.text()).toContain('Free')
    expect(wrapper.text()).toContain('Pro')
  })

  it('marks the selected value as checked', () => {
    const wrapper = mount(Host, { props: { modelValue: 'pro' } })
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios[1]!.attributes('data-state')).toBe('checked')
  })

  it('emits update:modelValue with the clicked value', async () => {
    const wrapper = mount(Host)
    await wrapper.findAll('[role="radio"]')[1]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['pro'])
  })
})
