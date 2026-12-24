/**
 * 도시를 "오사카 (OSA)" 로. 이름은 서버가 목록 행에 실어 준다(`originName`·`destName`) —
 * 도시 표에 없는 코드면 이름이 비어 코드만 보인다.
 */
export function cityLabel(
  name: string | null | undefined,
  code: string | null | undefined,
): string {
  if (!code) return '—'
  return name ? `${name} (${code})` : code
}
