import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import ConfirmModal from './ConfirmModal.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('ConfirmModal', () => {
  it('renders title, confirm and cancel actions in confirm mode', async () => {
    const wrapper = mount(ConfirmModal, {
      props: { open: true, title: 'Sure?', confirmText: 'Yes', cancelText: 'No' },
      attachTo: document.body,
    })
    await flushPromises()
    expect(document.body.textContent).toContain('Sure?')
    expect(document.body.textContent).toContain('Yes')
    expect(document.body.textContent).toContain('No')
    wrapper.unmount()
  })

  it('hides the cancel action in alert mode', async () => {
    const wrapper = mount(ConfirmModal, {
      props: { open: true, mode: 'alert', confirmText: 'OK', cancelText: 'Cancel' },
      attachTo: document.body,
    })
    await flushPromises()
    expect(document.body.textContent).toContain('OK')
    expect(document.body.textContent).not.toContain('Cancel')
    wrapper.unmount()
  })

  it('emits confirm when the confirm action is clicked', async () => {
    const wrapper = mount(ConfirmModal, {
      props: { open: true, confirmText: 'Yes' },
      attachTo: document.body,
    })
    await flushPromises()
    const button = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Yes',
    )
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('confirm')).toBeTruthy()
    wrapper.unmount()
  })
})
