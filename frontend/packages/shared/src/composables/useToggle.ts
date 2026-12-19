import { ref, type Ref } from 'vue'

export interface UseToggleReturn {
  /** Reactive boolean state. */
  state: Ref<boolean>
  /** Flip the state, or set it explicitly when a boolean is passed. */
  toggle: (value?: boolean) => void
  setTrue: () => void
  setFalse: () => void
}

/**
 * Boolean toggle state for disclosures (modals, dropdowns, accordions).
 * Shared across apps via `@travel-chatbot-admin/shared` — the single home for common composables.
 */
export function useToggle(initial = false): UseToggleReturn {
  const state = ref(initial)
  function toggle(value?: boolean) {
    state.value = typeof value === 'boolean' ? value : !state.value
  }
  return {
    state,
    toggle,
    setTrue: () => {
      state.value = true
    },
    setFalse: () => {
      state.value = false
    },
  }
}
