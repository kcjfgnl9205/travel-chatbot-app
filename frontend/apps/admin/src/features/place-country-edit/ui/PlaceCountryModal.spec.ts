import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { Place } from '@/entities/place'

import PlaceCountryModal from './PlaceCountryModal.vue'

const mutateAsync = vi.fn()

vi.mock('../api/useUpdatePlaceCountryMutation', () => ({
  useUpdatePlaceCountryMutation: () => ({ mutateAsync, isPending: ref(false) }),
}))

const place = {
  id: 3,
  name: '다낭',
  countryCode: null,
  country: '나라 미상',
} as Place

function mountModal(override: Partial<Place> = {}) {
  return mount(PlaceCountryModal, {
    props: { open: true, place: { ...place, ...override } },
    attachTo: document.body,
  })
}

const input = () => document.querySelector<HTMLInputElement>('input')!
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!

describe('PlaceCountryModal', () => {
  beforeEach(() => mutateAsync.mockReset())
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('입력한 나라를 앞뒤 공백 없이 보내고 닫힌다', async () => {
    mutateAsync.mockResolvedValue({ name: '다낭', country: '베트남' })
    const wrapper = mountModal()
    await flushPromises()
    input().value = ' VN '
    input().dispatchEvent(new Event('input'))
    document.querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(mutateAsync).toHaveBeenCalledWith({ id: 3, countryCode: 'VN' })
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })

  it('비운 채 저장하면 보내지 않고 오류를 보여 준다', async () => {
    const wrapper = mountModal()
    await flushPromises()
    document.querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(mutateAsync).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('"나라 미상으로"는 null 을 보낸다', async () => {
    mutateAsync.mockResolvedValue({ name: '다낭', country: '나라 미상' })
    const wrapper = mountModal({ countryCode: 'VN', country: '베트남' })
    await flushPromises()
    button('나라 미상으로').click()
    await flushPromises()

    expect(mutateAsync).toHaveBeenCalledWith({ id: 3, countryCode: null })
    wrapper.unmount()
  })

  it('이미 나라 미상이면 "나라 미상으로"가 꺼져 있다', async () => {
    const wrapper = mountModal()
    await flushPromises()
    expect(button('나라 미상으로').disabled).toBe(true)
    wrapper.unmount()
  })
})
