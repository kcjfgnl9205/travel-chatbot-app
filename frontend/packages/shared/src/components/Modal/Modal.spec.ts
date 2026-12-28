import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import Modal from './Modal.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Modal', () => {
  it('renders title and description in the document when open', async () => {
    const wrapper = mount(Modal, {
      props: { open: true, title: 'My title', description: 'My desc' },
      attachTo: document.body,
    })
    await flushPromises()
    expect(document.body.textContent).toContain('My title')
    expect(document.body.textContent).toContain('My desc')
    wrapper.unmount()
  })

  it('renders the default slot content when open', async () => {
    const wrapper = mount(Modal, {
      props: { open: true, title: 'T' },
      slots: { default: '<p>Body content</p>' },
      attachTo: document.body,
    })
    await flushPromises()
    expect(document.body.textContent).toContain('Body content')
    wrapper.unmount()
  })

  it('does not render content when closed', async () => {
    const wrapper = mount(Modal, {
      props: { open: false, title: 'Hidden title' },
      attachTo: document.body,
    })
    await flushPromises()
    expect(document.body.textContent).not.toContain('Hidden title')
    wrapper.unmount()
  })

  it('renders the trigger slot', () => {
    const wrapper = mount(Modal, { slots: { trigger: '<button>Open me</button>' } })
    expect(wrapper.text()).toContain('Open me')
    wrapper.unmount()
  })
})
