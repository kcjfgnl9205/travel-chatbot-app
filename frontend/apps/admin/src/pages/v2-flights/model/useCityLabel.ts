import { computed } from 'vue'

import { useV2ResourceOptionsQuery } from '@/entities/v2-resource'

/**
 * 도시 코드를 "오사카 (OSA)" 로 보여 주는 함수. 도시 표에 없는 코드는 코드만 보인다.
 * 도시 표는 선택지 쿼리와 같은 키라 드롭다운이 이미 받아 둔 것을 함께 쓴다.
 */
export function useCityLabel() {
  const { data } = useV2ResourceOptionsQuery({
    resource: 'flight-cities',
    value: 'code',
    label: 'name',
  })
  const names = computed(() => new Map((data.value ?? []).map((city) => [city.value, city.label])))

  return (code: string | null | undefined): string => {
    if (!code) return '—'
    const name = names.value.get(code)
    return name ? `${name} (${code})` : code
  }
}
