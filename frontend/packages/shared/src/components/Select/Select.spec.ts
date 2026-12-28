import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Select from './Select.vue'

const options = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
]

describe('Select', () => {
  it('renders the placeholder when no value is selected', () => {
    const wrapper = mount(Select, { props: { options, placeholder: 'Pick one' } })
    expect(wrapper.text()).toContain('Pick one')
  })

  it('renders a combobox trigger', () => {
    const wrapper = mount(Select, { props: { options } })
    expect(wrapper.find('[role="combobox"]').exists()).toBe(true)
  })

  it('reflects the disabled state on the trigger', () => {
    const wrapper = mount(Select, { props: { options, disabled: true } })
    expect(wrapper.get('[role="combobox"]').attributes('data-disabled')).toBeDefined()
  })
})
