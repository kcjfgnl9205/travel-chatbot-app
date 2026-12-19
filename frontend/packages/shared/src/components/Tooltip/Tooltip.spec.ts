import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import Tooltip from './Tooltip.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Tooltip', () => {
  it('renders the trigger (default slot) content', () => {
    const wrapper = mount(Tooltip, {
      props: { text: 'Help' },
      slots: { default: '<button>Hover me</button>' },
    })
    expect(wrapper.text()).toContain('Hover me')
    wrapper.unmount()
  })

  it('does not render the tooltip content until hovered', () => {
    const wrapper = mount(Tooltip, {
      props: { text: 'Helpful hint' },
      slots: { default: '<button>Hover me</button>' },
    })
    expect(document.body.textContent).not.toContain('Helpful hint')
    wrapper.unmount()
  })
})
