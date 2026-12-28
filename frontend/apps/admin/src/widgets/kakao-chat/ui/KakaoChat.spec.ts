import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import type { KakaoBubble } from '@/entities/v2-scenario'

import KakaoChat from './KakaoChat.vue'

const mountChat = (reply: KakaoBubble[], utterance = '인천에서 오사카 1월 12일 3박') =>
  mount(KakaoChat, { props: { utterance, reply } })

describe('KakaoChat', () => {
  it('사용자가 한 말을 그대로 보여 준다', () => {
    expect(mountChat([{ kind: 'mention' }]).text()).toContain('인천에서 오사카 1월 12일 3박')
  })

  it('카드의 제목·본문·단추를 그린다', () => {
    const wrapper = mountChat([
      {
        kind: 'textCard',
        title: '인천 → 오사카',
        description: '1/12(화) ~ 1/15(금) 왕복 · 성인 1명\n가격은 판매처에서 확인해 주세요.',
        buttons: [{ label: '트립닷컴에서 보기' }],
      },
    ])
    expect(wrapper.text()).toContain('인천 → 오사카')
    expect(wrapper.text()).toContain('가격은 판매처에서 확인해 주세요.')
    expect(wrapper.text()).toContain('트립닷컴에서 보기')
  })

  // 판매처 주소를 하나도 못 만들면 단추가 없다 — 단추 줄이 통째로 없어야 한다.
  it('단추가 없으면 단추 줄을 그리지 않는다', () => {
    const wrapper = mountChat([
      { kind: 'textCard', title: '인천 → 다낭', description: '가격만 있다', buttons: [] },
    ])
    expect(wrapper.text()).not.toContain('보기')
  })

  it('목록 카드는 줄마다 이름과 가격을 보여 준다', () => {
    const wrapper = mountChat([
      {
        kind: 'listCard',
        header: '인천에서 어디로 갈까요?',
        items: [{ title: '오사카', description: '2027년 1월 318,400원~' }, { title: '방콕' }],
      },
    ])
    expect(wrapper.text()).toContain('인천에서 어디로 갈까요?')
    expect(wrapper.text()).toContain('2027년 1월 318,400원~')
    expect(wrapper.text()).toContain('방콕')
  })

  it('목록 줄에 썸네일이 있으면 그리고, 없는 줄은 글만 둔다', () => {
    const wrapper = mountChat([
      {
        kind: 'listCard',
        header: '강릉 관광지 추천',
        items: [
          { title: '오죽헌', description: '강릉 죽헌동', imageUrl: 'https://img.example/a.jpg' },
          { title: '선교장' },
        ],
      },
    ])
    const rows = wrapper.findAll('li')
    expect(rows[0]!.find('img').attributes('src')).toBe('https://img.example/a.jpg')
    expect(rows[1]!.find('img').exists()).toBe(false)
  })

  it('줄바꿈이 있는 안내도 한 말풍선에 담는다', () => {
    const wrapper = mountChat([{ kind: 'text', text: '항공권을 찾으려면\n예) 어쩌고' }])
    expect(wrapper.text()).toContain('항공권을 찾으려면')
  })

  it('주소가 있는 단추와 목록 줄은 새 탭으로 여는 링크다', () => {
    const wrapper = mountChat([
      {
        kind: 'textCard',
        description: '1/12 왕복',
        buttons: [
          { label: '트립닷컴에서 보기', kind: 'link', url: 'https://trip.example/a' },
          { label: '스카이스캐너에서 보기', kind: 'link' },
        ],
      },
      {
        kind: 'listCard',
        header: '강릉',
        items: [{ title: '안목커피', url: 'https://map.example/b' }],
      },
    ])
    const links = wrapper.findAll('a')
    expect(links.map((a) => a.attributes('href'))).toEqual([
      'https://trip.example/a',
      'https://map.example/b',
    ])
    for (const a of links) {
      expect(a.attributes('target')).toBe('_blank')
      expect(a.attributes('rel')).toBe('noopener noreferrer')
    }
    // 주소가 없으면 그림일 뿐이라 링크가 아니다.
    expect(wrapper.text()).toContain('스카이스캐너에서 보기')
  })

  // 발화 사례는 그림일 뿐이다 — 누를 수 있는 척하지 않는다.
  it('말을 보내는 단추도 사례에서는 단추가 아니다', () => {
    const wrapper = mountChat([
      {
        kind: 'textCard',
        description: '1. 후쿠오카',
        buttons: [{ label: '후쿠오카', kind: 'message', messageText: '서울에서 후쿠오카 항공권' }],
      },
    ])
    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})
