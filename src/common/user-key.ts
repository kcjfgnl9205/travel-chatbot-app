/**
 * 카카오 사용자 키(`users.kakao_user_key`)를 관리 화면에 보일 모양으로 가린다.
 *
 * 키는 카카오가 채널별로 주는 익명 값이지만, 통째로 알면 그 사람의 대화를 이어 붙이거나
 * 그 사람인 척 스킬 서버를 부를 수 있다. 관리 화면에는 **앞 6글자만** 보인다 —
 * 사람을 구별하고, 검색창에 넣어 찾기에는 그거면 된다.
 *
 * ⚠️ **관리 API 가 키를 내보내는 곳은 전부 이걸 거친다.** 한 곳만 빠져도 가린 의미가 없다.
 */
export const USER_KEY_VISIBLE = 6;

export function maskUserKey(key: string | null | undefined): string | null {
  if (!key) return null;
  return `${key.slice(0, USER_KEY_VISIBLE)}…`;
}
