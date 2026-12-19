import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Card from './Card.vue'

describe('Card', () => {
  it('renders the title as a heading with its description', () => {
    const wrapper = mount(Card, { props: { title: '일별 추이', description: '최근 7일' } })
    expect(wrapper.find('h2').text()).toBe('일별 추이')
    expect(wrapper.text()).toContain('최근 7일')
  })

  it('omits the header when there is neither title nor actions', () => {
    const wrapper = mount(Card, { slots: { default: 'body' } })
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.text()).toBe('body')
  })

  it('renders the actions slot', () => {
    const wrapper = mount(Card, { slots: { actions: '<button>새로고침</button>' } })
    expect(wrapper.find('header button').text()).toBe('새로고침')
  })

  it('merges an external class and resolves conflicts via tailwind-merge', () => {
    const classes = mount(Card, { props: { class: 'p-0' } }).classes()
    expect(classes).toContain('p-0')
    expect(classes).not.toContain('p-5')
  })
})
