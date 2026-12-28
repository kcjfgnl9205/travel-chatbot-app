import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import DataTable from './DataTable.vue'

const columns = [
  { key: 'name', label: '이름' },
  { key: 'clicks', label: '클릭', align: 'right' as const },
]
const rows = [
  { id: 1, name: '오사카성', clicks: 12 },
  { id: 2, name: '도톤보리', clicks: null },
]

describe('DataTable', () => {
  it('renders column headers with scope', () => {
    const wrapper = mount(DataTable, { props: { columns, rows } })
    const headers = wrapper.findAll('th')
    expect(headers.map((th) => th.text())).toEqual(['이름', '클릭'])
    expect(headers[0]!.attributes('scope')).toBe('col')
  })

  it('renders one row per item and a dash for empty values', () => {
    const wrapper = mount(DataTable, { props: { columns, rows } })
    const bodyRows = wrapper.findAll('tbody tr')
    expect(bodyRows).toHaveLength(2)
    expect(bodyRows[1]!.text()).toContain('—')
  })

  it('aligns cells per column', () => {
    const wrapper = mount(DataTable, { props: { columns, rows } })
    expect(wrapper.find('tbody td:nth-child(2)').classes()).toContain('text-right')
  })

  it('lets a named slot replace a cell', () => {
    const wrapper = mount(DataTable, {
      props: { columns, rows },
      slots: { name: `<template #name="{ row }"><strong>{{ row.name }}!</strong></template>` },
    })
    expect(wrapper.find('tbody strong').text()).toBe('오사카성!')
  })

  it('merges an external class and resolves conflicts via tailwind-merge', () => {
    const classes = mount(DataTable, { props: { columns, rows, class: 'rounded-none' } }).classes()
    expect(classes).toContain('rounded-none')
    expect(classes).not.toContain('rounded-xl')
  })

  describe('clickableRows', () => {
    const mountClickable = () =>
      mount(DataTable, {
        props: { columns, rows, clickableRows: true },
        slots: {
          clicks: `<template #clicks="{ row }"><a href="#">{{ row.clicks }}</a></template>`,
        },
      })

    it('줄을 누르거나 Enter 를 치면 그 줄을 알린다', async () => {
      const wrapper = mountClickable()
      const trs = wrapper.findAll('tbody tr')
      await trs[1]!.find('td').trigger('click')
      await trs[0]!.trigger('keydown', { key: 'Enter' })
      expect(wrapper.emitted('rowClick')).toEqual([
        [rows[1], 1],
        [rows[0], 0],
      ])
    })

    it('키보드로 줄에 갈 수 있다', () => {
      expect(mountClickable().find('tbody tr').attributes('tabindex')).toBe('0')
    })

    it('줄 안의 링크를 누르면 줄 이동은 일어나지 않는다', async () => {
      const wrapper = mountClickable()
      await wrapper.find('tbody a').trigger('click')
      expect(wrapper.emitted('rowClick')).toBeUndefined()
    })

    it('끄면(기본) 눌러도 알리지 않고 포커스도 받지 않는다', async () => {
      const wrapper = mount(DataTable, { props: { columns, rows } })
      await wrapper.find('tbody tr').trigger('click')
      expect(wrapper.emitted('rowClick')).toBeUndefined()
      expect(wrapper.find('tbody tr').attributes('tabindex')).toBeUndefined()
    })
  })
})
