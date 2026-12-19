import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { useModal } from './useModal'

const DummyModal = defineComponent({ name: 'DummyModal', template: '<div />' })
const OtherModal = defineComponent({ name: 'OtherModal', template: '<div />' })

afterEach(() => {
  // 스택은 모듈 싱글턴이라 테스트끼리 샌다.
  useModal().closeAll()
})

describe('useModal', () => {
  it('빈 스택으로 시작한다', () => {
    expect(useModal().items.value).toEqual([])
  })

  it('컴포넌트와 props 를 쌓는다', () => {
    const modal = useModal()
    modal.open(DummyModal, { userId: 7 })

    const [item] = modal.items.value
    expect(item?.component).toBe(DummyModal)
    expect(item?.props).toEqual({ userId: 7 })
  })

  it('어디서 열든 같은 스택을 본다', () => {
    useModal().open(DummyModal)
    expect(useModal().items.value).toHaveLength(1)
  })

  it('같은 컴포넌트를 두 번 열면 하나만 남는다 — 버튼 연타 방지', () => {
    const modal = useModal()
    const first = modal.open(DummyModal)
    const second = modal.open(DummyModal)

    expect(second).toBe(first)
    expect(modal.items.value).toHaveLength(1)
  })

  it('once: false 면 같은 컴포넌트도 겹쳐 쌓는다', () => {
    const modal = useModal()
    modal.open(DummyModal, {}, { once: false })
    modal.open(DummyModal, {}, { once: false })

    expect(modal.items.value).toHaveLength(2)
  })

  it('다른 컴포넌트는 스택으로 쌓인다', () => {
    const modal = useModal()
    modal.open(DummyModal)
    modal.open(OtherModal)

    expect(modal.items.value.map((item) => item.component)).toEqual([DummyModal, OtherModal])
  })

  it('id 로 하나만 닫는다', () => {
    const modal = useModal()
    const id = modal.open(DummyModal)
    modal.open(OtherModal)

    modal.close(id)

    expect(modal.items.value.map((item) => item.component)).toEqual([OtherModal])
  })

  it('closeAll 로 전부 닫는다 — 화면 전환 시', () => {
    const modal = useModal()
    modal.open(DummyModal)
    modal.open(OtherModal)

    modal.closeAll()

    expect(modal.items.value).toEqual([])
  })
})

describe('useModal().confirm', () => {
  /** 호스트가 하는 일: props 로 받은 리스너를 부르고, 닫히면 알린다. */
  function answer(accept: boolean) {
    const modal = useModal()
    const [item] = modal.items.value
    const props = item!.props as { onConfirm: () => void; onCancel: () => void }
    if (accept) props.onConfirm()
    else props.onCancel()
    modal.handleClosed(item!.id)
  }

  it('확인을 누르면 true 로 풀린다', async () => {
    const modal = useModal()
    const asked = modal.confirm({ title: '삭제할까요?' })

    answer(true)

    await expect(asked).resolves.toBe(true)
    expect(modal.items.value).toEqual([])
  })

  it('취소를 누르면 false 로 풀린다', async () => {
    const modal = useModal()
    const asked = modal.confirm()

    answer(false)

    await expect(asked).resolves.toBe(false)
  })

  it('Esc·바깥 클릭처럼 그냥 닫히면 취소로 본다', async () => {
    const modal = useModal()
    const asked = modal.confirm()

    modal.handleClosed(modal.items.value[0]!.id)

    await expect(asked).resolves.toBe(false)
  })

  it('확인 뒤에 오는 닫힘이 답을 뒤집지 않는다', async () => {
    const modal = useModal()
    const asked = modal.confirm()
    const [item] = modal.items.value
    const props = item!.props as { onConfirm: () => void }

    props.onConfirm()
    // reka 가 확인 버튼을 누른 뒤 곧바로 닫으면서 close 가 한 번 더 온다.
    modal.handleClosed(item!.id)

    await expect(asked).resolves.toBe(true)
  })

  it('전달한 문구를 그대로 모달에 넘긴다', () => {
    const modal = useModal()
    void modal.confirm({ title: '삭제할까요?', variant: 'danger', confirmText: '삭제' })

    expect(modal.items.value[0]?.props).toMatchObject({
      title: '삭제할까요?',
      variant: 'danger',
      confirmText: '삭제',
    })
  })

  it('같은 확인 모달을 연달아 띄울 수 있다', () => {
    const modal = useModal()
    void modal.confirm({ title: '첫 번째' })
    void modal.confirm({ title: '두 번째' })

    expect(modal.items.value).toHaveLength(2)
  })

  it('닫힌 뒤에는 뒷정리가 남지 않는다', async () => {
    const modal = useModal()
    const asked = modal.confirm()
    const id = modal.items.value[0]!.id

    modal.handleClosed(id)
    await asked

    // 같은 id 로 다시 불러도 이미 푼 약속을 건드리지 않는다.
    expect(() => modal.handleClosed(id)).not.toThrow()
  })

  it('open 은 열린 모달의 id 를 돌려준다', () => {
    const spy = vi.fn()
    const modal = useModal()
    const id = modal.open(DummyModal, { onSaved: spy })

    expect(modal.items.value[0]?.id).toBe(id)
  })
})
