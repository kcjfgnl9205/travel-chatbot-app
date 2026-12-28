import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import Dropdown from './Dropdown.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Dropdown', () => {
  it('renders the trigger slot', () => {
    const wrapper = mount(Dropdown, { slots: { trigger: '<button>Menu</button>' } })
    expect(wrapper.text()).toContain('Menu')
    wrapper.unmount()
  })

  it('keeps the menu content closed by default', () => {
    const wrapper = mount(Dropdown, {
      slots: { trigger: '<button>Menu</button>', default: '<div>Item A</div>' },
    })
    expect(document.body.textContent).not.toContain('Item A')
    wrapper.unmount()
  })
})
