import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import KakaoRoom from './KakaoRoom.vue'

const turn = {
  key: 1,
  utterance: '강릉 호텔',
  reply: [{ kind: 'mention' as const }],
  time: '오후 3:12',
}

describe('KakaoRoom', () => {
  it('대화가 없으면 빈 자리 안내를 보여 준다', () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [] }, slots: { empty: '말을 걸어 보세요' } })
    expect(wrapper.text()).toContain('말을 걸어 보세요')
  })

  it('마지막 말풍선 옆에 meta 와 시각을 붙인다', () => {
    const wrapper = mount(KakaoRoom, {
      props: { turns: [turn] },
      slots: { meta: '<b>#1</b>' },
    })
    expect(wrapper.text()).toContain('강릉 호텔')
    expect(wrapper.text()).toContain('#1')
    expect(wrapper.text()).toContain('오후 3:12')
  })

  it('답을 기다리는 동안 내 말과 입력 중 표시를 그린다', () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [turn], pending: '근처 맛집' } })
    expect(wrapper.text()).toContain('근처 맛집')
    expect(wrapper.find('[role="status"]').text()).toContain('답을 만드는 중')
  })

  const card = {
    key: 2,
    utterance: '1월 일본 비행기 가장 싼 곳',
    time: '오후 3:13',
    reply: [
      {
        kind: 'textCard' as const,
        description: '1. 후쿠오카 255,256원',
        buttons: [
          {
            label: '후쿠오카 255,256원',
            kind: 'message' as const,
            messageText: '서울에서 후쿠오카 2027년 1월 항공권',
          },
        ],
      },
      {
        kind: 'listCard' as const,
        header: '서울에서 어디로 갈까요?',
        items: [{ title: '오사카', messageText: '서울에서 오사카 항공권' }],
      },
    ],
  }

  it('말을 보내는 단추와 목록 줄을 누르면 그 문장을 보낸다', async () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [card] } })
    const buttons = wrapper.findAll('button')
    await buttons.find((b) => b.text() === '후쿠오카 255,256원')!.trigger('click')
    await buttons.find((b) => b.text().includes('오사카'))!.trigger('click')
    expect(wrapper.emitted('say')).toEqual([
      ['서울에서 후쿠오카 2027년 1월 항공권'],
      ['서울에서 오사카 항공권'],
    ])
  })

  it('답을 기다리는 동안은 누를 수 없다', () => {
    const wrapper = mount(KakaoRoom, { props: { turns: [card], pending: '다른 말' } })
    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})
