import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import PaginationBar from './PaginationBar.vue'

const base = { page: 1, totalPages: 3, pageSize: 20, pageSizeOptions: [20, 50, 100], total: 55 }

describe('PaginationBar', () => {
  it('쪽당 개수 선택지와 페이지 이동을 그린다', () => {
    const wrapper = mount(PaginationBar, { props: base })
    const options = wrapper.findAll('option').map((option) => option.text())
    expect(options).toEqual(['20개씩', '50개씩', '100개씩'])
    expect(wrapper.find('nav').exists()).toBe(true)
  })

  it('쪽당 개수를 바꾸면 숫자로 알린다', async () => {
    const wrapper = mount(PaginationBar, { props: base })
    await wrapper.find('select').setValue('50')
    expect(wrapper.emitted('update:pageSize')).toEqual([[50]])
  })

  it('선택에는 접근성 이름이 붙는다', () => {
    const wrapper = mount(PaginationBar, { props: base })
    const id = wrapper.find('select').attributes('id')
    expect(wrapper.find(`label[for="${id}"]`).text()).toBe('한 페이지에 볼 개수')
  })

  it('한 쪽이면 페이지 이동은 숨기고 개수 선택만 둔다', () => {
    const wrapper = mount(PaginationBar, { props: { ...base, totalPages: 1, pageSize: 100 } })
    expect(wrapper.find('select').exists()).toBe(true)
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('가장 작은 개수보다 적으면 아무것도 그리지 않는다', () => {
    const wrapper = mount(PaginationBar, { props: { ...base, total: 20, totalPages: 1 } })
    expect(wrapper.find('select').exists()).toBe(false)
  })

  it('문구와 외부 클래스를 바꿀 수 있다', () => {
    const wrapper = mount(PaginationBar, {
      props: { ...base, formatSize: (size: number) => `${size} / page`, class: 'justify-end' },
    })
    expect(wrapper.find('option').text()).toBe('20 / page')
    expect(wrapper.classes()).toContain('justify-end')
    expect(wrapper.classes()).not.toContain('justify-between')
  })
})
