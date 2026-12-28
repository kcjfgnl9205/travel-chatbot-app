export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/**
 * 올리기 전에 서버와 같은 조건(JPEG·PNG·WebP, 5MB)으로 먼저 걸러 기다림 없이 알린다.
 * 서버는 내용으로 다시 판정하므로 확장자만 바꾼 파일은 거기서 걸린다.
 */
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!IMAGE_ACCEPT.split(',').includes(file.type)) return 'JPEG·PNG·WebP 파일만 올릴 수 있습니다.'
  if (file.size > MAX_IMAGE_BYTES) return '5MB 이하 파일만 올릴 수 있습니다.'
  return null
}
