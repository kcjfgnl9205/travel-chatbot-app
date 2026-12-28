import { readonly, ref, type DeepReadonly, type Ref } from 'vue'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

export interface ToastOptions {
  /** 제목 아래 작은 글씨로 붙는 부연. 길면 두 줄까지 보인다. */
  description?: string
  /** 자동으로 닫히기까지의 시간(ms). `0` 이면 사용자가 닫을 때까지 남는다. */
  duration?: number
}

export interface ToastRecord extends ToastOptions {
  id: number
  variant: ToastVariant
  title: string
}

/** 에러는 읽는 데 시간이 더 걸리므로 조금 더 오래 둔다. */
const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 6000,
}

/**
 * 토스트 큐는 **모듈 단위 싱글턴**이다. 컴포넌트 밖(API 인터셉터 등)에서도 띄워야 하는데,
 * pinia 스토어로 두면 활성 pinia 가 있어야만 호출할 수 있어 그 지점에서 깨진다.
 * 대신 `Toaster` 하나가 이 큐를 구독해 그린다.
 */
const items = ref<ToastRecord[]>([])
let nextId = 0

function push(variant: ToastVariant, title: string, options: ToastOptions = {}): number {
  const id = ++nextId
  items.value = [
    ...items.value,
    { id, variant, title, duration: DEFAULT_DURATION[variant], ...options },
  ]
  return id
}

function dismiss(id: number): void {
  items.value = items.value.filter((item) => item.id !== id)
}

function clear(): void {
  items.value = []
}

export interface UseToastReturn {
  /** `Toaster` 가 그리는 목록. 읽기 전용 — 추가/삭제는 아래 함수로만 한다. */
  items: DeepReadonly<Ref<ToastRecord[]>>
  success: (title: string, options?: ToastOptions) => number
  error: (title: string, options?: ToastOptions) => number
  warning: (title: string, options?: ToastOptions) => number
  info: (title: string, options?: ToastOptions) => number
  dismiss: (id: number) => void
  /** 화면을 떠날 때처럼 남은 토스트를 한 번에 치울 때. 테스트 정리에도 쓴다. */
  clear: () => void
}

/**
 * 토스트를 띄우는 유일한 통로. 화면·스토어·API 인터셉터 어디서든 같은 큐에 쌓인다.
 *
 * ```ts
 * const toast = useToast()
 * toast.success('저장했습니다')
 * toast.error('삭제에 실패했습니다', { description: '권한이 없습니다' })
 * ```
 *
 * 문구는 호출부가 넘긴다 — 이 패키지는 vue-i18n 에 묶이지 않는다(admin 은 한글 전용이라
 * i18n 이 설치되지 않는다).
 */
export function useToast(): UseToastReturn {
  return {
    items: readonly(items),
    success: (title, options) => push('success', title, options),
    error: (title, options) => push('error', title, options),
    warning: (title, options) => push('warning', title, options),
    info: (title, options) => push('info', title, options),
    dismiss,
    clear,
  }
}
