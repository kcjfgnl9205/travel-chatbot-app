import { describe, expect, it } from 'vitest'

import { fromKakaoResponse } from './fromKakaoResponse'

const wrap = (...outputs: unknown[]) => ({ version: '2.0', template: { outputs } })
const mention = {
  textCard: {
    description: '가자고에게 이어서 말하기',
    buttons: [{ label: '@가자고', action: 'mention' }],
  },
}

describe('fromKakaoResponse', () => {
  it('글 말풍선과 멘션 카드를 그대로 옮긴다', () => {
    expect(
      fromKakaoResponse(wrap({ simpleText: { text: '어느 지역을 찾으세요?' } }, mention)),
    ).toEqual([{ kind: 'text', text: '어느 지역을 찾으세요?' }, { kind: 'mention' }])
  })

  it('textCard 의 버튼은 링크·발화로 나눈다', () => {
    const card = {
      textCard: {
        title: '서울 → 오사카',
        description: '1/12 왕복',
        buttons: [
          { label: '트립닷컴', action: 'webLink', webLinkUrl: 'https://x' },
          { label: '다시', action: 'message', messageText: '다시' },
        ],
      },
    }
    expect(fromKakaoResponse(wrap(card))).toEqual([
      {
        kind: 'textCard',
        title: '서울 → 오사카',
        description: '1/12 왕복',
        buttons: [
          { label: '트립닷컴', kind: 'link', url: 'https://x' },
          { label: '다시', kind: 'message', messageText: '다시' },
        ],
      },
    ])
  })

  it('listCard 는 머리글과 줄을 옮긴다', () => {
    const card = {
      listCard: {
        header: { title: '강릉 카페 추천' },
        items: [{ title: '안목커피', description: '바다 앞', link: { web: 'https://x' } }],
      },
    }
    expect(fromKakaoResponse(wrap(card))).toEqual([
      {
        kind: 'listCard',
        header: '강릉 카페 추천',
        items: [{ url: 'https://x', title: '안목커피', description: '바다 앞' }],
      },
    ])
  })

  it('목록 줄의 썸네일을 옮기고, 웹 주소가 아니면 버린다', () => {
    const items = [
      { title: '오죽헌', imageUrl: 'https://img.example/a.jpg' },
      { title: '선교장', imageUrl: 'javascript:alert(1)' },
    ]
    expect(fromKakaoResponse(wrap({ listCard: { header: { title: '강릉' }, items } }))).toEqual([
      {
        kind: 'listCard',
        header: '강릉',
        items: [{ title: '오죽헌', imageUrl: 'https://img.example/a.jpg' }, { title: '선교장' }],
      },
    ])
  })

  // 응답에 든 주소를 화면이 그대로 연다 — 웹 주소가 아니면 버린다.
  it('http(s) 가 아닌 주소는 버린다', () => {
    const card = {
      textCard: {
        description: '',
        buttons: [{ label: '보기', action: 'webLink', webLinkUrl: 'javascript:alert(1)' }],
      },
    }
    expect(fromKakaoResponse(wrap(card))).toEqual([
      { kind: 'textCard', description: '', buttons: [{ label: '보기', kind: 'link' }] },
    ])
  })

  it('그리지 못하는 꼴은 이름을 남기고, 응답이 비면 빈 목록이다', () => {
    expect(fromKakaoResponse(wrap({ carousel: {} }))[0]).toEqual({
      kind: 'text',
      text: '(화면에서 그리지 못하는 말풍선: carousel)',
    })
    expect(fromKakaoResponse({})).toEqual([])
    expect(fromKakaoResponse(null)).toEqual([])
  })
})
