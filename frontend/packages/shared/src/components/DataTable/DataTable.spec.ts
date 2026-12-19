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
})
