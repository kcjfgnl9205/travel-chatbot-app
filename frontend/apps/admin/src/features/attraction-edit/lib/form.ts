export interface AttractionForm {
  name: string
  nameEn: string
  area: string
  imageUrl: string
}

/** PATCH 로 보낼 값 — 바뀐 칸만, 비운 칸은 null(서버가 지운다) */
export interface AttractionPatch {
  name?: string
  nameEn?: string | null
  area?: string | null
  imageUrl?: string | null
}

export type AttractionFormErrors = Partial<Record<keyof AttractionForm, string>>

export function toForm(source: {
  name: string
  nameEn: string | null
  area: string | null
  imageUrl: string | null
}): AttractionForm {
  return {
    name: source.name,
    nameEn: source.nameEn ?? '',
    area: source.area ?? '',
    imageUrl: source.imageUrl ?? '',
  }
}

const NULLABLE_FIELDS = ['nameEn', 'area', 'imageUrl'] as const

/** 원래 값과 비교해 바뀐 칸만 골라낸다. 앞뒤 공백은 변경으로 치지 않는다. */
export function toPatch(original: AttractionForm, next: AttractionForm): AttractionPatch {
  const patch: AttractionPatch = {}
  if (next.name.trim() !== original.name.trim()) patch.name = next.name.trim()
  for (const key of NULLABLE_FIELDS) {
    const value = next[key].trim()
    if (value !== original[key].trim()) patch[key] = value || null
  }
  return patch
}

export function validateForm(form: AttractionForm): AttractionFormErrors {
  const errors: AttractionFormErrors = {}
  if (!form.name.trim()) errors.name = '이름을 입력하세요.'
  const imageUrl = form.imageUrl.trim()
  // 카카오는 http 사진을 그리지 않는다 — 저장돼도 카드에는 사진 없이 나간다.
  if (imageUrl && !imageUrl.startsWith('https://')) {
    errors.imageUrl = 'https:// 로 시작하는 주소만 카드에 사진이 나갑니다.'
  }
  return errors
}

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
