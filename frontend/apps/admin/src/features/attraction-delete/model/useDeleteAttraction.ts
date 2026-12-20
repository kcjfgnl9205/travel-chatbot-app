import { useModal, useToast } from '@/shared/ui'

import { useDeleteAttractionMutation } from '../api/useDeleteAttractionMutation'

/**
 * 확인 → 삭제 → 성공 알림을 한 번에. 되돌릴 수 없는 동작이라 항상 먼저 묻는다(rules/60).
 * 취소했거나 실패하면 `false` 를 돌려준다. 실패 알림은 중앙 에러 토스트가 이미 띄운다.
 */
export function useDeleteAttraction() {
  const modal = useModal()
  const toast = useToast()
  const { mutateAsync, isPending } = useDeleteAttractionMutation()

  async function remove(attraction: { id: number; name: string }): Promise<boolean> {
    const confirmed = await modal.confirm({
      title: `'${attraction.name}'을(를) 삭제할까요?`,
      description: '카드 노출 순서와 클릭 기록에서도 사라지고 되돌릴 수 없습니다.',
      confirmText: '삭제',
      variant: 'danger',
    })
    if (!confirmed) return false
    try {
      await mutateAsync(attraction.id)
    } catch {
      return false
    }
    toast.success(`'${attraction.name}'을(를) 삭제했습니다.`)
    return true
  }

  return { remove, isPending }
}
