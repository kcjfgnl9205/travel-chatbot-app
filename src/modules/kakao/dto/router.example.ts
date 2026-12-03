/**
 * 스웨거 예시.
 *
 * 진짜 페이로드/응답이어야 한다 — 여기 있는 걸 그대로 붙여 넣어 Execute 했을 때
 * 동작하지 않으면 예시가 아니라 거짓말이다. (그걸 지키는 게 swagger-examples.spec.ts)
 */

/** 오픈빌더 폴백 블록이 보내는 페이로드. 엔티티가 없으므로 params 는 늘 비어 있다. */
export const ROUTER_REQUEST_EXAMPLE = {
  intent: { id: 'intent-1', name: '폴백 블록' },
  userRequest: {
    timezone: 'Asia/Seoul',
    params: {},
    block: { id: '6a90f3a995f722d77d9fd0e6', name: '폴백 블록' },
    utterance: '@가자고 오사카 호텔 4명 9월 22~24일 추천해줘',
    lang: 'kr',
    user: { id: 'u1', type: 'botUserKey', properties: { botUserKey: 'u1' } },
  },
  bot: { id: '6a90f3a995f722d77d9fd0e6', name: '가자고 TST' },
  action: { name: '폴백액션', clientExtra: {}, params: {}, detailParams: {}, id: 'action-1' },
};

/** 콜백을 켠 블록만 callbackUrl 을 실어 보낸다. 그 존재가 곧 "콜백을 써도 된다" 다. */
export const ROUTER_REQUEST_WITH_CALLBACK_EXAMPLE = {
  ...ROUTER_REQUEST_EXAMPLE,
  userRequest: {
    ...ROUTER_REQUEST_EXAMPLE.userRequest,
    callbackUrl: 'https://bot-api.kakao.com/v1/bots/xxx/callback/yyy',
  },
};

/** "더 보기" 버튼이 보내는 페이로드. **clientExtra 가 커서를 들고 온다.** */
export const MORE_REQUEST_EXAMPLE = {
  ...ROUTER_REQUEST_EXAMPLE,
  userRequest: { ...ROUTER_REQUEST_EXAMPLE.userRequest, utterance: '오사카 호텔 더 보기' },
  action: {
    ...ROUTER_REQUEST_EXAMPLE.action,
    clientExtra: { cache_key: 'hotel:12', offset: 5 },
  },
};

/** 여행과 무관하거나 의도를 못 잡았을 때. **오류 문구를 쓰지 않는다.** */
export const HELP_RESPONSE_EXAMPLE = {
  version: '2.0',
  template: {
    outputs: [
      {
        // ⚠️ **멘션 버튼이 같은 카드에 있다.** 팀채팅 챗봇은 QuickReplies 를 지원하지
        // 않아서(그룹 챗봇 beta 가이드 표 3) 이어서 말할 길이 이 버튼뿐이다. 누르면
        // 입력창에 `@봇이름` 이 들어간다. 예문의 봇 이름도 그 방의 봇 이름이다.
        textCard: {
          title: '🧳 가자고 사용 가이드',
          description:
            '가자고는 여행 정보를 찾아주는 AI 여행 도우미예요!\n\n' +
            '🗺️ 관광지 찾기\n“@가자고 TST 오사카 가볼 만한 곳 추천해줘”\n\n' +
            '🏨 호텔 찾기\n“@가자고 TST 도쿄 신주쿠 호텔 찾아줘”\n\n' +
            '✈️ 항공권 찾기\n“@가자고 TST 인천에서 오사카 가는 항공권 찾아줘”\n\n' +
            '💡 더 정확하게 찾고 싶다면?\n여행 날짜, 인원, 예산을 함께 알려주세요.\n\n' +
            '궁금한 건 언제든 편하게 물어보세요! 😊',
          buttons: [
            { label: '@가자고 TST', action: 'mention' },
            { label: '도움말', action: 'guide' },
          ],
        },
      },
    ],
  },
};

/** 저장된 결과가 있을 때. 카드 + 고지 말풍선 + 더보기 버튼. */
export const CARD_RESPONSE_EXAMPLE = {
  version: '2.0',
  template: {
    outputs: [
      {
        listCard: {
          header: { title: '오사카 호텔 5곳' },
          items: [
            {
              title: '호텔 그란비아 오사카',
              description: '평점 8.7 · 우메다',
              link: { web: 'https://bot.puzmu.com/r/Ab3xY9zQ1mKd' },
            },
          ],
          buttons: [
            {
              label: '더 보기',
              action: 'block',
              blockId: '6a90f3a995f722d77d9fd0e6',
              messageText: '오사카 호텔 더 보기',
              extra: { cache_key: 'hotel:12', offset: 5 },
            },
          ],
        },
      },
      // 고지 말풍선은 **할 말이 있을 때만** 붙는다. 날짜·인원을 말하지 않은 질문이면
      // 이 말풍선 없이 카드 하나만 나간다.
      { simpleText: { text: '날짜·인원(9월 22~24일, 4명)은 반영되지 않았어요.' } },
      // ⚠️ **퀵리플라이 자리를 대신하는 말풍선이다.** 팀채팅 챗봇은 QuickReplies 를
      // 지원하지 않아서(그룹 챗봇 beta 가이드 표 3) 단톡방에서는 아무것도 안 보였다.
      // 누르면 입력창에 `@봇이름` 이 들어간다 — 멘션이 없으면 봇이 아예 못 듣는다.
      {
        textCard: {
          description: '가자고 TST에게 이어서 말하기',
          buttons: [
            { label: '@가자고 TST', action: 'mention' },
            { label: '도움말', action: 'guide' },
          ],
        },
      },
    ],
  },
};

/** 캐시 미스 + 콜백 켜짐. 5초 안에 이걸 주고, 결과는 callbackUrl 로 민다. */
export const CALLBACK_ACK_EXAMPLE = {
  version: '2.0',
  useCallback: true,
  data: { text: '오사카 호텔을 찾고 있어요. 잠시만요.' },
};

/** 캐시 미스 + 콜백 꺼짐. 스웨거에서 Execute 하면 보통 이게 나온다. */
export const SEARCH_STARTED_EXAMPLE = {
  version: '2.0',
  template: {
    outputs: [
      {
        simpleText: {
          text: '오사카 호텔을 찾고 있어요.\n정리가 끝나면 바로 보여드릴게요. 잠시 뒤 다시 말씀해 주세요.',
        },
      },
      // ⚠️ **퀵리플라이 자리를 대신하는 말풍선이다.** 팀채팅 챗봇은 QuickReplies 를
      // 지원하지 않아서(그룹 챗봇 beta 가이드 표 3) 단톡방에서는 아무것도 안 보였다.
      // 누르면 입력창에 `@봇이름` 이 들어간다 — 멘션이 없으면 봇이 아예 못 듣는다.
      {
        textCard: {
          description: '가자고 TST에게 이어서 말하기',
          buttons: [
            { label: '@가자고 TST', action: 'mention' },
            { label: '도움말', action: 'guide' },
          ],
        },
      },
    ],
  },
};

/** 다른 사람이 먼저 같은 걸 물어 검색이 돌고 있을 때. AI 를 두 번 부르지 않는다. */
export const BUSY_EXAMPLE = {
  version: '2.0',
  template: {
    outputs: [
      { simpleText: { text: '오사카 호텔 정보를 이미 찾고 있어요.\n잠시 후 ‘오사카 호텔 추천해줘’라고 다시 말씀해 주세요.' } },
      // ⚠️ **퀵리플라이 자리를 대신하는 말풍선이다.** 팀채팅 챗봇은 QuickReplies 를
      // 지원하지 않아서(그룹 챗봇 beta 가이드 표 3) 단톡방에서는 아무것도 안 보였다.
      // 누르면 입력창에 `@봇이름` 이 들어간다 — 멘션이 없으면 봇이 아예 못 듣는다.
      {
        textCard: {
          description: '가자고 TST에게 이어서 말하기',
          buttons: [
            { label: '@가자고 TST', action: 'mention' },
            { label: '도움말', action: 'guide' },
          ],
        },
      },
    ],
  },
};
