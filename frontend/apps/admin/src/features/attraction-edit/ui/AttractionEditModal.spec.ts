import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { Attraction } from '@/entities/attraction'

import AttractionEditModal from './AttractionEditModal.vue'

const update = vi.fn()

// 서버 없이 창이 무엇을 보내는지(바뀐 칸만)와 닫힘만 확인한다.
vi.mock('../api/useUpdateAttractionMutation', () => ({
  useUpdateAttractionMutation: () => ({ mutateAsync: update, isPending: ref(false) }),
}))
vi.mock('../api/useUploadAttractionImageMutation', () => ({
  useUploadAttractionImageMutation: () => ({ mutateAsync: vi.fn(), isPending: ref(false) }),
}))

const attraction = {
  id: 7,
  name: '오사카성',
  nameEn: 'Osaka Castle',
  area: '주오구',
  imageUrl: null,
  country: '일본',
  city: '오사카',
} as Attraction

function mountModal() {
  return mount(AttractionEditModal, { props: { open: true, attraction }, attachTo: document.body })
}

// 모달은 body 로 포털되므로 document 에서 찾는다. 순서: 이름 → 위치 → 영문 → 사진 주소
const textInputs = () =>
  [...document.querySelectorAll<HTMLInputElement>('input:not([type=file])')] as const

async function type(input: HTMLInputElement | undefined, value: string) {
  input!.value = value
  input!.dispatchEvent(new Event('input'))
  await flushPromises()
}

async function submit() {
  document.querySelector('form')!.dispatchEvent(new Event('submit'))
  await flushPromises()
}

describe('AttractionEditModal', () => {
  beforeEach(() => update.mockReset())
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('바뀐 칸만 보내고 저장되면 닫힌다', async () => {
    update.mockResolvedValue({})
    const wrapper = mountModal()
    await flushPromises()
    await type(textInputs()[0], '오사카 성')
    await type(textInputs()[2], '')
    await submit()

    expect(update).toHaveBeenCalledWith({ id: 7, patch: { name: '오사카 성', nameEn: null } })
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })

  it('이름을 비우면 보내지 않고 오류를 보여 준다', async () => {
    const wrapper = mountModal()
    await flushPromises()
    await type(textInputs()[0], ' ')
    await submit()

    expect(update).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('바뀐 게 없으면 저장 버튼이 꺼져 있다', async () => {
    const wrapper = mountModal()
    await flushPromises()
    const save = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === '저장',
    )
    expect(save?.disabled).toBe(true)
    wrapper.unmount()
  })
})
