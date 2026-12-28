import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Badge from './Badge.vue'

describe('Badge', () => {
  it('renders the default slot content', () => {
    const wrapper = mount(Badge, { slots: { default: 'New' } })
    expect(wrapper.text()).toBe('New')
  })

  it('applies variant-specific classes', () => {
    expect(mount(Badge, { props: { variant: 'danger' } }).classes()).toContain('bg-red-100')
    expect(mount(Badge, { props: { variant: 'success' } }).classes()).toContain('bg-green-100')
  })

  it('applies size classes', () => {
    expect(mount(Badge, { props: { size: 'sm' } }).classes()).toContain('text-xs')
  })

  it('merges an external class and resolves conflicts via tailwind-merge', () => {
    // default `neutral` uses `bg-slate-100`; passing `bg-black` should win.
    const classes = mount(Badge, { props: { class: 'bg-black' } }).classes()
    expect(classes).toContain('bg-black')
    expect(classes).not.toContain('bg-slate-100')
  })
})
