import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import AsyncContent from './AsyncContent.vue'

const slots = { default: '<p class="content">내용</p>' }

describe('AsyncContent', () => {
  it('shows a status skeleton while loading', () => {
    const wrapper = mount(AsyncContent, { props: { loading: true }, slots })
    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(wrapper.find('.content').exists()).toBe(false)
  })

  it('shows the error message as an alert and emits retry', async () => {
    const wrapper = mount(AsyncContent, { props: { error: new Error('권한이 없습니다') }, slots })
    expect(wrapper.find('[role="alert"]').text()).toContain('권한이 없습니다')
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('falls back to a generic message for non-Error values', () => {
    const wrapper = mount(AsyncContent, { props: { error: { status: 500 } } })
    expect(wrapper.text()).toContain('데이터를 불러오지 못했습니다.')
  })

  it('shows the empty text when there is nothing to show', () => {
    const wrapper = mount(AsyncContent, { props: { empty: true, emptyText: '없음' }, slots })
    expect(wrapper.text()).toBe('없음')
  })

  it('renders the slot once loaded', () => {
    const wrapper = mount(AsyncContent, { slots })
    expect(wrapper.find('.content').exists()).toBe(true)
  })
})
