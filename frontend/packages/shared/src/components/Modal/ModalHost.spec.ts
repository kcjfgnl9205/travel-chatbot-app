import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick } from 'vue'

import { useModal } from '../../composables/useModal'

import ModalHost from './ModalHost.vue'

/** `open` 을 받고 `update:open` 을 쏘는, 공용 Modal 과 같은 모양의 가짜 모달. */
const FakeModal = defineComponent({
  name: 'FakeModal',
  props: { open: Boolean, label: { type: String, default: '내용' } },
  emits: ['update:open'],
  template: `<div data-test="fake">{{ label }}<button @click="$emit('update:open', false)">닫기</button></div>`,
})

afterEach(() => {
  useModal().closeAll()
})

describe('ModalHost', () => {
  it('스택이 비어 있으면 아무것도 그리지 않는다', () => {
    const wrapper = mount(ModalHost)
    expect(wrapper.find('[data-test="fake"]').exists()).toBe(false)
  })

  it('열린 모달을 props 와 함께 그린다', async () => {
    const wrapper = mount(ModalHost)
    useModal().open(FakeModal, { label: '유저 수정' })
    await nextTick()

    expect(wrapper.find('[data-test="fake"]').text()).toContain('유저 수정')
  })

  it('open 을 참으로 넘겨 준다 — 모달이 알아서 열리게', async () => {
    const wrapper = mount(ModalHost)
    useModal().open(FakeModal)
    await nextTick()

    expect(wrapper.findComponent(FakeModal).props('open')).toBe(true)
  })

  it('모달이 닫히겠다고 하면 스택에서 뺀다', async () => {
    const modal = useModal()
    const wrapper = mount(ModalHost)
    modal.open(FakeModal)
    await nextTick()

    await wrapper.find('button').trigger('click')

    expect(modal.items.value).toEqual([])
    expect(wrapper.find('[data-test="fake"]').exists()).toBe(false)
  })

  it('여러 개를 쌓아 그린다', async () => {
    const SecondModal = defineComponent({ ...FakeModal, name: 'SecondModal' })
    const wrapper = mount(ModalHost)
    useModal().open(FakeModal)
    useModal().open(SecondModal)
    await nextTick()

    expect(wrapper.findAll('[data-test="fake"]')).toHaveLength(2)
  })
})
