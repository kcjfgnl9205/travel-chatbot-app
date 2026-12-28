import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import BarList from './BarList.vue'

const items = [
  { label: '검색', value: 80 },
  { label: '이해 못 함', value: 20, display: '20건' },
]

describe('BarList', () => {
  it('renders each label with its value as text', () => {
    const wrapper = mount(BarList, { props: { items } })
    const rows = wrapper.findAll('li')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('검색')
    expect(rows[0]!.text()).toContain('80')
    expect(rows[1]!.text()).toContain('20건')
  })

  it('scales bars against the largest value by default', () => {
    const bars = mount(BarList, { props: { items } }).findAll('[aria-hidden="true"] > div')
    expect(bars[0]!.attributes('style')).toContain('width: 100%')
    expect(bars[1]!.attributes('style')).toContain('width: 25%')
  })

  it('scales against an explicit max and keeps empty data at zero width', () => {
    const scaled = mount(BarList, { props: { items, max: 160 } })
    expect(scaled.find('[aria-hidden="true"] > div').attributes('style')).toContain('width: 50%')

    const empty = mount(BarList, { props: { items: [{ label: 'x', value: 0 }] } })
    expect(empty.find('[aria-hidden="true"] > div').attributes('style')).toContain('width: 0%')
  })

  it('merges an external class and resolves conflicts via tailwind-merge', () => {
    const classes = mount(BarList, { props: { items, class: 'space-y-4' } }).classes()
    expect(classes).toContain('space-y-4')
    expect(classes).not.toContain('space-y-2.5')
  })
})
