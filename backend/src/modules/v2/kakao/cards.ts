/**
 * v2 카카오 응답. 말풍선 빌더(길이·개수 제한)는 v1 templates 를 그대로 쓴다.
 *
 * 카드 + 안내 + 멘션 버튼이면 outputs 3개로 꽉 찬다 (v1 과 같은 제약).
 */
import { AFFILIATE_NOTICE, withObjectParticle } from '../../kakao/cards';
import * as t from '../../kakao/templates';
import { ResolvedStay } from '../../hotel/search-url';
import { MissingField } from '../ai/query.types';
import { IssuedLink } from '../links/outbound-link.service';
import { monthLabel, shortDate } from '../recommend/dates';
import { FlightPlan } from '../recommend/flight.service';
import { Meta } from '../recommend/meta.service';
import { PlacePick, PlaceSearch } from '../recommend/place-search.service';
import { formatDistance } from '../recommend/scoring';

/** 애드픽을 거치는 판매처. 고지 문구를 붙일지 가른다. */
const AFFILIATE_MERCHANTS = new Set(['trip', 'myrealtrip']);

export const EXAMPLES = {
  place: '강릉 바다 보이는 카페 추천해줘',
  stay: '강릉 오션뷰 호텔 1월 12일부터 2박 2명',
  flight: '인천에서 오사카 1월 12일 출발 3박',
};

export function helpText(botName: string | null): t.Json {
  return t.simpleTextWithMention(
    [
      '지역과 찾는 것을 같이 말해 주세요.',
      `· ${EXAMPLES.place}`,
      `· ${EXAMPLES.stay}`,
      `· ${EXAMPLES.flight}`,
    ].join('\n'),
    botName,
  );
}

export function notUnderstoodText(botName: string | null): t.Json {
  return t.simpleTextWithMention(
    `질문을 이해하지 못했어요. 지역과 찾는 것을 같이 말해 주세요.\n예) ${EXAMPLES.place}`,
    botName,
  );
}

export function errorText(botName: string | null): t.Json {
  return t.simpleTextWithMention('잠시 문제가 생겼어요. 조금 뒤에 다시 물어봐 주세요.', botName);
}

export function slowText(botName: string | null): t.Json {
  return t.simpleTextWithMention('찾는 데 시간이 걸리고 있어요. 같은 질문을 한 번 더 보내 주세요.', botName);
}

export function comingSoonText(kind: 'COURSE' | 'DESTINATION', botName: string | null): t.Json {
  const what = kind === 'COURSE' ? '여행 코스 추천은' : '여행지 추천은';
  return t.simpleTextWithMention(
    `${what} 준비 중이에요. 지금은 장소 추천과 항공권 검색을 도와드릴 수 있어요.\n예) ${EXAMPLES.place}`,
    botName,
  );
}

const FLIGHT_FIELD: Partial<Record<MissingField, string>> = {
  'flight.origin': '출발지',
  'flight.destination': '도착지',
  'flight.nights': '머무는 기간',
};

/** 되묻기. 무엇이 빠졌는지 한 번에 말한다. */
export function askMissingText(missing: MissingField[], botName: string | null): t.Json {
  if (missing.includes('region')) {
    return t.simpleTextWithMention(`어느 지역을 찾으세요?\n예) ${EXAMPLES.place}`, botName);
  }
  const fields = missing.map((m) => FLIGHT_FIELD[m]).filter(Boolean);
  return t.simpleTextWithMention(
    `항공권을 찾으려면 ${withObjectParticle(fields.join(', '))} 알려주세요.${missing.includes('flight.nights') ? ' 편도면 편도라고 말해 주세요.' : ''}\n예) ${EXAMPLES.flight}`,
    botName,
  );
}

export function unknownRegionText(name: string, botName: string | null): t.Json {
  return t.simpleTextWithMention(
    `'${t.cut(name, 20)}' 지역은 아직 준비되지 않았어요. 다른 지역으로 물어봐 주세요.`,
    botName,
  );
}

/**
 * 아무것도 못 찾았을 때. `filling` 이면 **다른 데를 권하지 않는다** — 지금 채우는
 * 중이라 잠시 뒤 같은 질문에 답이 나온다. 둘을 같이 말하면 어느 쪽을 하라는 건지
 * 알 수 없다.
 */
export function noPlacesText(
  search: Extract<PlaceSearch, { kind: 'ok' }>,
  meta: Meta,
  botName: string | null,
  filling = false,
): t.Json {
  const where = search.center ? `${search.center.name} 근처` : (search.region?.name ?? '그 지역');
  const what = withObjectParticle(categoryLabel(search.categories, meta));
  return t.simpleTextWithMention(
    filling
      ? `${where}에서 ${what} 아직 찾지 못했어요. ${FILLING_NOTICE}`
      : `${where}에서 ${what} 아직 찾지 못했어요. 다른 지역이나 종류로 물어봐 주세요.`,
    botName,
  );
}

/** 백그라운드로 채우는 중일 때 붙는 말 (11장). 카카오 콜백은 한 번뿐이라 이번 답에는 못 넣는다. */
export const FILLING_NOTICE = '지금 더 찾아보고 있어요. 잠시 뒤에 다시 물어봐 주세요.';

export function categoryLabel(codes: string[], meta: Meta): string {
  const all = meta.categories.filter((c) => c.code !== 'STAY').map((c) => c.code);
  if (codes.length === all.length && all.every((c) => codes.includes(c))) return '장소';
  const names = codes.map((c) => meta.categories.find((x) => x.code === c)?.name ?? c);
  return names.join('·') || '장소';
}

/** 추천 장소 카드. `links` 는 `places` 와 같은 순서다. */
export function placesCard(
  search: Extract<PlaceSearch, { kind: 'ok' }>,
  links: IssuedLink[],
  meta: Meta,
  botName: string | null,
  filling = false,
): t.Json {
  const label = categoryLabel(search.categories, meta);
  const header = search.center
    ? `${search.center.name} 근처 ${label}`
    : `${search.region?.name ?? ''} ${label} 추천`.trim();
  const items = search.places.map((p, i) =>
    t.listItem({ title: p.auto ? `${p.name} *` : p.name, description: descriptionOf(p), imageUrl: p.imageUrl, linkUrl: links[i]?.url }),
  );
  return t.listCardWithNotice({ headerTitle: header, items }, placesNotice(search, links, filling), botName);
}

/**
 * 지역만 적는다. 설명·입장료 같은 나머지는 DB 에만 둔다.
 *
 * 예외는 **사용자가 물은 것** 둘이다 — "근처" 의 거리와, 요청했지만 확인 안 된 시설.
 * 시설을 말하지 않으면 주차되는 곳을 달랬을 때 전부 되는 줄 안다.
 */
function descriptionOf(p: PlacePick): string {
  const parts: string[] = [];
  if (p.meters !== null) parts.push(formatDistance(p.meters));
  if (p.unconfirmed.length) parts.push(`${p.unconfirmed.join('·')} 확인 필요`);
  if (p.regionLabel) parts.push(p.regionLabel);
  return parts.join(' · ');
}

export function placesNotice(
  search: Pick<Extract<PlaceSearch, { kind: 'ok' }>, 'stay' | 'center' | 'radiusM' | 'places'>,
  links: IssuedLink[],
  filling = false,
): string {
  const lines: string[] = [];
  if (search.stay) lines.push(stayLine(search.stay));
  if (filling) lines.push(FILLING_NOTICE);
  if (search.center && search.radiusM && search.radiusM > 2000) {
    lines.push(`가까운 곳이 적어 ${formatDistance(search.radiusM)} 안에서 찾았어요.`);
  }
  if (search.places.some((p) => p.unconfirmed.length)) {
    lines.push('"확인 필요" 표시는 시설 정보가 확인되지 않은 곳이에요.');
  }
  if (search.places.some((p) => p.auto)) lines.push('* 표시는 아직 검수 전 정보예요.');
  if (search.places.some((p) => p.imageUrl && p.imageSource)) lines.push('사진 출처: 위키백과·위키미디어 커먼즈');
  if (links.some((l) => l.merchant && AFFILIATE_MERCHANTS.has(l.merchant))) lines.push(AFFILIATE_NOTICE);
  return lines.join('\n');
}

/** 예약 링크가 어떤 날짜·인원으로 열리는지. 말하지 않은 값은 우리가 채웠다고 밝힌다. */
export function stayLine(stay: ResolvedStay): string {
  const nights = Math.round((Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86_400_000);
  const base = `숙소 링크는 ${shortDate(stay.checkIn)} 체크인 ${nights}박, 성인 ${stay.adults}명 기준으로 열려요.`;
  const filled: string[] = [];
  if (!stay.datesAsked) filled.push('날짜');
  if (stay.adultsAsked === null) filled.push('인원');
  const clamped = stay.adultsClamped ? ` 요청하신 ${stay.adultsAsked}명은 한 번에 검색할 수 없어 ${stay.adults}명으로 열어요.` : '';
  return filled.length
    ? `${base} (${withObjectParticle(filled.join('·'))} 말하지 않아 기본값이에요)${clamped}`
    : `${base}${clamped}`;
}

/** 항공권 안내 + 판매처 버튼 (최대 3개). */
export function flightCard(plan: Extract<FlightPlan, { kind: 'ok' }>, links: IssuedLink[], botName: string | null): t.Json {
  const pax = [
    `성인 ${plan.adults}명`,
    plan.children ? `소아 ${plan.children}명` : '',
    plan.infants ? `유아 ${plan.infants}명` : '',
  ].filter(Boolean).join(' ');
  // 날짜를 말하지 않았으면 날짜를 지어내 찍지 않는다. 링크는 기본값으로 열리지만
  // 카드에 박아두면 사용자가 그 날짜로 검색된 줄 안다.
  // ⚠️ 왕복·편도는 `returnDate` 가 아니라 `oneWay` 로 가른다. 날짜를 말하지 않은 왕복도
  //    `returnDate` 는 null 이라, 날짜로 가르면 "날짜 미정 편도" 가 된다.
  const trip = plan.oneWay ? '편도' : '왕복';
  const when = !plan.departDate
    ? plan.departMonth
      ? `${monthLabel(plan.departMonth)} 중 ${trip}`
      : `날짜 미정 ${trip}`
    : plan.returnDate
      ? `${shortDate(plan.departDate)} ~ ${shortDate(plan.returnDate)} ${trip}`
      : `${shortDate(plan.departDate)} ${trip}`;
  const lines = [`${when} · ${pax}`];
  if (plan.price) {
    // 기준을 같이 찍는다. 날짜별이면 바로 위 줄의 그 일정 가격이고, 월별이면 어느 날의
    // 가격이 아니라 "그 달 왕복 최저가" 다 (DESIGN.md 12장 "가격 조회").
    const won = plan.price.currency === 'KRW' ? '원' : ` ${plan.price.currency}`;
    const basis = plan.price.basis === 'date' ? '이 날짜 왕복' : `${monthLabel(plan.price.month)} 왕복`;
    lines.push(
      `${basis} 기준 1인 예상 최저가 ${Math.round(plan.price.perAdult).toLocaleString('ko-KR')}${won}`,
    );
  } else if (plan.priceHidden.length) {
    lines.push(`${plan.priceHidden.join(', ')} 조건은 판매처에서 직접 골라 주세요. 예상가는 표시하지 않았어요.`);
  } else if (plan.country) {
    lines.push(`${plan.country.name} 가는 노선 가격은 아직 찾지 못했어요. 판매처에서 확인해 주세요.`);
  } else {
    lines.push('가격은 판매처에서 확인해 주세요.');
  }
  if (links.some((l) => l.merchant && AFFILIATE_MERCHANTS.has(l.merchant))) lines.push(AFFILIATE_NOTICE);

  const buttons = links.slice(0, t.MAX_TEXT_CARD_BUTTONS).map((l) => ({
    label: t.cut(l.label ?? '보기', t.MAX_BUTTON_LABEL),
    action: 'webLink',
    webLinkUrl: l.url,
  }));
  return t.skillResponse([
    t.textCard({ title: `${plan.origin.label} → ${plan.dest.label}`, description: lines.join('\n'), buttons }),
    t.mentionCard(botName),
  ]);
}

/**
 * 도착지를 안 말했을 때 보여주는 목록 (18장 둘러보기).
 *
 * 줄을 누르면 `messageText` 가 **사용자 발화로 다시 들어온다.** 그래서 어느 줄을 눌렀는지
 * 서버가 기억할 필요가 없다 — 고른 결과가 다음 질문의 문장 자체가 되기 때문이다. 누른
 * 사람과 직접 타이핑한 사람이 같은 길을 타는 것도 이 덕이다.
 *
 * ⚠️ **`messageText` 는 봇이 실제로 알아듣는 문장이어야 한다.** 출발지는 사용자가 말한
 *    표기가 아니라 `origin.label`(시드에 있는 이름)을 쓴다. 눌렀는데 "찾지 못했어요" 가
 *    나오면 목록 자체가 쓸모없어진다.
 */
export function flightBrowseCard(
  plan: Extract<FlightPlan, { kind: 'browse' }>,
  botName: string | null,
): t.Json {
  const from = plan.origin.label;
  if (!plan.dests.length) {
    return t.simpleTextWithMention(
      `${from}에서 출발하는 노선을 아직 모으지 못했어요. 가고 싶은 도시를 말해 주세요.\n예) ${EXAMPLES.flight}`,
      botName,
    );
  }
  if (plan.suggested) {
    // 그 출발지 노선이 없어 다른 출발지에서 많이 찾는 도시를 골랐다. 그렇다고 밝힌다 —
    // 우리가 모으는 노선인 줄 알면 직항이 있는 줄 안다.
    return t.skillResponse([
      t.textCard({
        title: `${from} 출발 — 이런 곳은 어때요?`,
        description: `${from} 출발 노선은 아직 모으지 못해 많이 찾는 도시를 골랐어요. 누르면 판매처 링크를 드려요.`,
        buttons: plan.dests.map((d) => t.messageButton(d.label, `${from}에서 ${d.label} 항공권`)),
      }),
      t.mentionCard(botName),
    ]);
  }
  const pages: t.ListCardInput[] = [];
  for (let at = 0; at < plan.dests.length; at += t.MAX_LIST_ITEMS) {
    const slice = plan.dests.slice(at, at + t.MAX_LIST_ITEMS);
    pages.push({
      headerTitle: at === 0 ? `${from}에서 어디로 갈까요?` : `${from} 출발 — 이런 곳도 있어요`,
      items: slice.map((d) =>
        t.listItem({
          title: d.label,
          description: d.price
            ? `${monthLabel(d.price.month)} ${Math.round(d.price.perAdult).toLocaleString('ko-KR')}${d.price.currency === 'KRW' ? '원' : ` ${d.price.currency}`}~`
            : null,
          // 누르면 이 문장이 그대로 발화가 된다. 날짜를 비워 두면 가장 가까운 달로 답한다.
          messageText: `${from}에서 ${d.label} 항공권`,
        }),
      ),
    });
  }
  return t.listCardPages(pages, botName);
}

const wonOf = (price: { perAdult: number; currency: string }): string =>
  `${Math.round(price.perAdult).toLocaleString('ko-KR')}${price.currency === 'KRW' ? '원' : ` ${price.currency}`}`;

/**
 * "1월 비행기 가장 싼 곳" — 싼 노선 셋을 버튼으로 (DESIGN.md 12장 "최저가 노선").
 *
 * 버튼을 누르면 `messageText` 가 사용자 발화로 들어온다 — **그 노선을 그 달로** 묻는 문장이라
 * 그 달 예상가와 판매처 링크가 나온다. 연도까지 적는 것은 일부러다. "1월" 만 적으면 해가
 * 바뀌는 무렵에 다른 해로 풀릴 수 있다.
 */
/** 최저가 노선을 고른 범위 — 말한 나라, "해외", "국내". 아무것도 안 말했으면 null. */
export function cheapestScope(plan: Extract<FlightPlan, { kind: 'cheapest' }>): string | null {
  if (plan.country) return plan.country.name;
  if (plan.area === 'OVERSEAS') return '해외';
  if (plan.area === 'DOMESTIC') return '국내';
  return null;
}

export function flightCheapestCard(
  plan: Extract<FlightPlan, { kind: 'cheapest' }>,
  botName: string | null,
): t.Json {
  const from = plan.origin.label;
  const scope = cheapestScope(plan);
  const where = scope ? `${scope} ` : '';
  const when = plan.month ? `${monthLabel(plan.month)} ` : '';
  if (!plan.picks.length) {
    return t.simpleTextWithMention(
      `${from}에서 ${where}가는 노선을 아직 모으지 못했어요. 가고 싶은 도시를 말해 주세요.\n예) ${EXAMPLES.flight}`,
      botName,
    );
  }
  const lines = plan.picks.map((p, i) => {
    if (!p.price) return `${i + 1}. ${p.label}`;
    const month = plan.month ? '' : ` (${monthLabel(p.price.month)})`;
    return `${i + 1}. ${p.label} ${wonOf(p.price)}${month}`;
  });
  lines.push(
    plan.unpriced
      ? `${when}가격을 아직 모으지 못해 많이 가는 곳을 골랐어요. 누르면 판매처 링크를 드려요.`
      : '왕복 1인 기준 예상 최저가예요. 누르면 판매처 링크를 드려요.',
  );
  const buttons = plan.picks.map((p) => {
    // 예상가라 "부터" 뜻으로 ~ 를 붙인다. 14자를 넘으면 ~ 를 떼고, 그래도 넘으면 도시만.
    const priced = p.price ? `${p.label} ${wonOf(p.price)}` : p.label;
    const label = [`${priced}~`, priced].find((l) => p.price && l.length <= t.MAX_BUTTON_LABEL) ?? p.label;
    const month = p.price?.month ?? plan.month;
    return t.messageButton(
      label,
      `${from}에서 ${p.label}${month ? ` ${monthLabel(month)}` : ''} 항공권`,
    );
  });
  return t.skillResponse([
    t.textCard({ title: `${when}${from} 출발 ${where}최저가`, description: lines.join('\n'), buttons }),
    t.mentionCard(botName),
  ]);
}

export function flightProblemText(
  plan: Exclude<FlightPlan, { kind: 'ok' | 'browse' | 'cheapest' }>,
  botName: string | null,
): t.Json {
  if (plan.kind === 'bad-date') {
    return t.simpleTextWithMention(
      `출발 날짜를 다시 알려주세요. 지난 날짜이거나 없는 날짜예요.\n예) ${EXAMPLES.flight}`,
      botName,
    );
  }
  const which = plan.which === 'origin' ? '출발지' : '도착지';
  return t.simpleTextWithMention(
    `${which}(${t.cut(plan.name, 20)})에 맞는 도시나 공항을 찾지 못했어요. 도시나 공항 이름으로 다시 알려주세요.`,
    botName,
  );
}
