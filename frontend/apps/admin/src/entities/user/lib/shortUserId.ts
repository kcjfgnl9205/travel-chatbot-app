/**
 * 사용자 id(UUID)는 길어 표에서는 앞 8글자만 보여 준다. 목록 검색(`q`)이 앞부분 일치라
 * 이 8글자를 그대로 넣으면 그 사람을 찾을 수 있다.
 */
export function shortUserId(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id
}
