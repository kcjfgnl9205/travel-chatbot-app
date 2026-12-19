import { markRaw, ref, readonly, type Component, type DeepReadonly, type Ref } from 'vue'

import ConfirmModal from '../components/Modal/ConfirmModal.vue'

export interface ModalOptions {
  /**
   * 같은 컴포넌트가 이미 떠 있으면 또 열지 않는다. 버튼 연타로 같은 모달이
   * 겹쳐 쌓이는 걸 막는다. 같은 모달을 의도적으로 여러 개 띄우려면 `false`.
   */
  once?: boolean
}

export interface ModalRecord {
  id: number
  component: Component
  props: Record<string, unknown>
}

/** `confirm()` 에 넘기는 값 — `ConfirmModal` 의 props 와 같다. */
export interface ConfirmOptions {
  title?: string
  description?: string
  confirmText?: string
  cancelText?: string
  /** 삭제처럼 되돌릴 수 없는 동작이면 `danger`. */
  variant?: 'primary' | 'danger'
}

/**
 * 열린 모달 스택. 토스트와 같은 이유로 **모듈 싱글턴**이다 — 컴포저블이나 이벤트
 * 핸들러처럼 컴포넌트 밖에서도 열 수 있어야 한다.
 */
const items = ref<ModalRecord[]>([])
let nextId = 0

function open(
  component: Component,
  props: Record<string, unknown> = {},
  options: ModalOptions = {},
): number {
  const { once = true } = options
  if (once) {
    const existing = items.value.find((item) => item.component === component)
    if (existing) return existing.id
  }

  const id = ++nextId
  // markRaw: 컴포넌트 정의는 상태가 아니다. 반응형으로 감싸면 불필요한 프록시가 생긴다.
  items.value = [...items.value, { id, component: markRaw(component), props }]
  return id
}

function close(id: number): void {
  items.value = items.value.filter((item) => item.id !== id)
}

function closeAll(): void {
  items.value = []
}

/**
 * 확인 모달을 띄우고 **답을 기다린다**. 콜백 대신 `await` 로 읽어 호출부가 평평해진다.
 *
 * ```ts
 * if (await confirm({ title: '삭제할까요?', variant: 'danger' })) {
 *   await remove(id)
 * }
 * ```
 */
function confirm(options: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const settle = (answer: boolean) => {
      if (settled) return
      settled = true
      resolve(answer)
    }

    // 같은 문구의 확인 모달을 연달아 띄울 수 있어야 하므로 `once` 를 끈다.
    const id = open(
      ConfirmModal,
      { ...options, onConfirm: () => settle(true), onCancel: () => settle(false) },
      { once: false },
    )

    // 바깥 클릭·Esc 로 닫히면 '취소' 로 본다. 호스트가 close 할 때 호출된다.
    closeHandlers.set(id, () => settle(false))
  })
}

/** 모달이 닫힐 때 실행할 뒷정리 — 지금은 `confirm()` 의 약속을 매듭짓는 데만 쓴다. */
const closeHandlers = new Map<number, () => void>()

function handleClosed(id: number): void {
  closeHandlers.get(id)?.()
  closeHandlers.delete(id)
  close(id)
}

export interface UseModalReturn {
  /** `ModalHost` 가 그리는 스택. 읽기 전용 — 여닫기는 아래 함수로만 한다. */
  items: DeepReadonly<Ref<ModalRecord[]>>
  open: (component: Component, props?: Record<string, unknown>, options?: ModalOptions) => number
  close: (id: number) => void
  closeAll: () => void
  confirm: (options?: ConfirmOptions) => Promise<boolean>
  /** `ModalHost` 전용 — 닫힘을 알린다. 화면 코드에서는 `close` 를 쓴다. */
  handleClosed: (id: number) => void
}

/**
 * 모달을 코드에서 연다. 부모에 `<SomeModal v-model:open>` 과 `ref` 를 선언하지 않아도
 * 되므로, 목록 행 액션이나 컴포저블처럼 마크업이 없는 곳에서 특히 편하다.
 *
 * ```ts
 * const modal = useModal()
 * modal.open(UserEditModal, { userId })
 * ```
 *
 * 여는 컴포넌트는 `open` prop 을 받고 `update:open` 을 쏘기만 하면 된다 — 공용
 * `Modal`·`ConfirmModal` 이 이미 그렇게 생겼다. 배경 클릭·Esc·포커스 가둠·스크롤 잠금은
 * 그 안의 reka-ui 가 처리하므로 여기서 따로 만들지 않는다.
 */
export function useModal(): UseModalReturn {
  return { items: readonly(items), open, close, closeAll, confirm, handleClosed }
}
