import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Pagination from './Pagination.vue'

function open(props: Partial<InstanceType<typeof Pagination>['$props']> = {}) {
  return mount(Pagination, { props: { page: 1, totalPages: 10, ...props } })
}

/** 화살표 두 개를 뺀 번호 버튼만 고른다. */
function pageButtons(wrapper: ReturnType<typeof open>) {
  return wrapper.findAll('button').filter((b) => /^\d+$/.test(b.text()))
}

describe('Pagination', () => {
  it('현재 쪽을 aria-current 로 알린다', () => {
    const wrapper = open({ page: 5 })
    const current = wrapper.findAll('button').find((b) => b.text() === '5')!
    expect(current.attributes('aria-current')).toBe('page')
  })

  it('번호를 누르면 그 쪽을 올려보낸다', async () => {
    const wrapper = open({ page: 5 })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '6')!
      .trigger('click')
    expect(wrapper.emitted('update:page')).toEqual([[6]])
  })

  it('지금 보고 있는 쪽을 다시 눌러도 알리지 않는다', async () => {
    const wrapper = open({ page: 5 })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '5')!
      .trigger('click')
    expect(wrapper.emitted('update:page')).toBeUndefined()
  })

  // 끝에서 화살표가 살아 있으면 범위 밖 쪽을 올려보낸다.
  it('첫 쪽에서는 이전 화살표가 꺼진다', () => {
    const wrapper = open({ page: 1 })
    expect(wrapper.find('button[aria-label="이전 페이지"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('button[aria-label="다음 페이지"]').attributes('disabled')).toBeUndefined()
  })

  it('마지막 쪽에서는 다음 화살표가 꺼진다', () => {
    const wrapper = open({ page: 10 })
    expect(wrapper.find('button[aria-label="다음 페이지"]').attributes('disabled')).toBeDefined()
  })

  it('disabled 면 어떤 버튼도 알리지 않는다', async () => {
    const wrapper = open({ page: 5, disabled: true })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === '6')!
      .trigger('click')
    expect(wrapper.emitted('update:page')).toBeUndefined()
  })

  // 한 쪽뿐이면 아무것도 할 수 없는 화살표 두 개만 남는다.
  it('한 쪽뿐이면 아예 그리지 않는다', () => {
    expect(open({ page: 1, totalPages: 1 }).find('nav').exists()).toBe(false)
  })

  it('가운데에서는 양쪽을 접는다', () => {
    const wrapper = open({ page: 5 })
    expect(pageButtons(wrapper).map((b) => b.text())).toEqual(['1', '4', '5', '6', '10'])
    expect(wrapper.text()).toContain('…')
  })

  // 접힌 자리가 버튼이면 Tab 이 누를 수 없는 칸에 멈춘다.
  it('접힌 자리는 버튼이 아니고 보조기기에서 숨긴다', () => {
    const wrapper = open({ page: 5 })
    const ellipsis = wrapper.findAll('span').filter((s) => s.text() === '…')
    expect(ellipsis).toHaveLength(2)
    expect(ellipsis[0]!.attributes('aria-hidden')).toBe('true')
  })

  it('화살표 이름을 바꿔 줄 수 있다 — i18n 앱용', () => {
    const wrapper = open({ previousLabel: 'Previous', nextLabel: 'Next' })
    expect(wrapper.find('button[aria-label="Previous"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="Next"]').exists()).toBe(true)
  })

  it('외부 class 를 cn 으로 병합한다', () => {
    const wrapper = mount(Pagination, {
      props: { page: 1, totalPages: 5, class: 'justify-end' },
    })
    expect(wrapper.find('nav').classes()).toContain('justify-end')
  })
})
