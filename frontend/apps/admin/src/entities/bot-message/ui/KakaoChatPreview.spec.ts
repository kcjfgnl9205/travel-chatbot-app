import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import KakaoChatPreview, { type KakaoPreviewPart } from './KakaoChatPreview.vue'

const message = (parts: KakaoPreviewPart[], pending = false) =>
  mount(KakaoChatPreview, { props: { parts, pending } }).get('[data-testid="kakao-message"]')

describe('KakaoChatPreview', () => {
  it('말풍선 자리는 꼬리 있는 말풍선으로 그린다', () => {
    const el = message([{ text: '찾고 있어요.\n잠시만요', format: '말풍선' }])
    expect(el.text()).toContain('찾고 있어요.')
    expect(el.classes()).toContain('rounded-tl-none')
    expect(el.classes()).toContain('whitespace-pre-line')
  })

  it('카드는 제목을 굵게, 본문을 그 아래에 한 카드로 그린다', () => {
    const el = message([
      { text: '사용 가이드', format: '카드 제목' },
      { text: '이렇게 물어보세요', format: '카드 본문' },
    ])
    expect(el.classes()).not.toContain('rounded-tl-none')
    const [title, body] = el.findAll('p')
    expect(title?.classes()).toContain('font-semibold')
    expect(body?.text()).toBe('이렇게 물어보세요')
    expect(body?.classes()).not.toContain('font-semibold')
  })

  it('봇 이름은 가자고, 프로필은 이미지로 보인다', () => {
    const wrapper = mount(KakaoChatPreview, { props: { parts: [{ text: 'a', format: '말풍선' }] } })
    expect(wrapper.text()).toContain('가자고')
    expect(wrapper.get('img').attributes('src')).toContain('gajago')
  })

  it('새 미리보기를 기다리는 중이면 흐리게', () => {
    expect(message([{ text: 'a', format: '말풍선' }], true).classes()).toContain('opacity-50')
  })
})
