import { resolveTrip } from '../src/modules/flight/search-url';
import { parseTripParams, withoutUsed } from '../src/modules/flight/trip-params';

/**
 * 발화에서 날짜·인원을 읽는다. **모델을 부르지 않는다.**
 *
 * 틀려도 손해가 작다는 게 전제다 — 우리가 여는 건 검색 폼이 채워진 페이지지 예약
 * 확정이 아니라서, 잘못 읽으면 사용자가 그 페이지에서 고친다. 아무것도 안 넣어
 * 내일 날짜로 여는 것보다는 낫다.
 */

/** 2026-10-14(수) 12:00 KST. 서버가 UTC 로 돌아도 서울의 '오늘' 이어야 한다. */
const NOW = new Date('2026-10-14T03:00:00Z');

const parse = (utterance: string) => parseTripParams(utterance, NOW);

describe('발화에서 날짜·인원 읽기', () => {
  it('범위를 출발일과 귀국일로 읽는다', () => {
    expect(parse('오사카 항공권 10/20~24 4명')).toMatchObject({
      departDate: '2026-10-20',
      returnDate: '2026-10-24',
      adults: 4,
    });
    expect(parse('오사카 항공권 10월 20일~24일')).toMatchObject({
      departDate: '2026-10-20',
      returnDate: '2026-10-24',
    });
  });

  it('달을 넘는 범위도 읽는다', () => {
    expect(parse('제주 10/30~2')).toMatchObject({
      departDate: '2026-10-30',
      returnDate: '2026-11-02',
    });
    expect(parse('제주 10월 30일~11월 2일')).toMatchObject({
      departDate: '2026-10-30',
      returnDate: '2026-11-02',
    });
  });

  // ⚠️ 날짜가 하나면 **출발일**이다. 귀국일만 말하는 사람은 드물다.
  it('날짜가 하나면 출발일이다', () => {
    expect(parse('제주 항공권 11월 3일')).toMatchObject({
      departDate: '2026-11-03',
      returnDate: null,
    });
  });

  it('나온 순서가 뜻을 가진다 — 앞이 출발일', () => {
    expect(parse('제주 11월 3일 가서 7일에 와')).toMatchObject({
      departDate: '2026-11-03',
      returnDate: '2026-11-07',
    });
  });

  it('지난 날짜는 내년으로 본다', () => {
    expect(parse('오사카 1/5 항공권')).toMatchObject({ departDate: '2027-01-05' });
  });

  it('일만 말하면 이번 달, 지났으면 다음 달', () => {
    expect(parse('제주 20일에 출발')).toMatchObject({ departDate: '2026-10-20' });
    expect(parse('제주 3일에 출발')).toMatchObject({ departDate: '2026-11-03' });
  });

  it('상대 날짜를 서울 기준으로 센다', () => {
    expect(parse('오사카 항공권 내일')).toMatchObject({ departDate: '2026-10-15' });
    expect(parse('오사카 항공권 모레')).toMatchObject({ departDate: '2026-10-16' });
    // 2026-10-14 는 수요일. 다가오는 토요일은 17일이다.
    expect(parse('오사카 이번 주말')).toMatchObject({ departDate: '2026-10-17' });
    expect(parse('오사카 다음 주말')).toMatchObject({ departDate: '2026-10-24' });
    // 다음 주 월요일.
    expect(parse('오사카 다음 주')).toMatchObject({ departDate: '2026-10-19' });
    expect(parse('오사카 다음 달')).toMatchObject({ departDate: '2026-11-01' });
  });

  it('요일도 읽는다', () => {
    expect(parse('오사카 금요일 출발')).toMatchObject({ departDate: '2026-10-16' });
    expect(parse('오사카 다음 주 금요일 출발')).toMatchObject({ departDate: '2026-10-23' });
  });

  /**
   * ⚠️ **끝 요일은 시작과 같은 주에서 센다.** 따로 세면 금요일이 이번 주가 되어
   *    귀국일이 출발일보다 앞선다 — 실제로 10/21 출발 · 10/16 귀국으로 나갔다.
   */
  it('요일 범위는 뒤쪽이 앞쪽 주를 물려받는다', () => {
    expect(parse('부산 오사카 4명 다음주 수요일~금요일 항공권')).toMatchObject({
      departDate: '2026-10-21',
      returnDate: '2026-10-23',
      adults: 4,
    });
    expect(parse('오사카 다음주 수요일부터 금요일까지')).toMatchObject({
      departDate: '2026-10-21',
      returnDate: '2026-10-23',
    });
    // 뒤쪽에도 주를 말하면 그만큼 민다.
    expect(parse('오사카 이번 주 금요일~다음 주 월요일')).toMatchObject({
      departDate: '2026-10-16',
      returnDate: '2026-10-26',
    });
  });

  // ⚠️ '3박 4일' 의 '4일' 을 날짜로 읽으면 11월 4일에 떠나는 항공권이 열린다.
  it('박수는 기간이지 날짜가 아니다', () => {
    expect(parse('다낭 3박 4일 3명')).toMatchObject({
      departDate: null,
      nights: 3,
      adults: 3,
    });
    expect(parse('다낭 11월 3일 3박 4일')).toMatchObject({
      departDate: '2026-11-03',
      nights: 3,
    });
  });

  /**
   * ⚠️ '다음 달' 과 '15일' 을 따로 읽으면 다음 달 1일(출발)과 이번 달 15일(귀국)이
   *    되어 일정이 거꾸로 선다. 한 덩어리로 읽어야 한다.
   */
  it("'다음 달 15일' 은 한 덩어리다", () => {
    expect(parse('오사카 항공권 다음달 15일')).toMatchObject({
      departDate: '2026-11-15',
      returnDate: null,
    });
    expect(parse('오사카 이번 달 20일')).toMatchObject({ departDate: '2026-10-20' });
  });

  it("'2주 뒤' 처럼 셈하는 말도 읽는다", () => {
    expect(parse('오사카 2주 뒤')).toMatchObject({ departDate: '2026-10-28' });
    expect(parse('오사카 10일 후')).toMatchObject({ departDate: '2026-10-24' });
    expect(parse('오사카 3개월 뒤')).toMatchObject({ departDate: '2027-01-14' });
  });

  it('주 단위로 말해도 읽는다', () => {
    expect(parse('후쿠오카 11월 첫째주')).toMatchObject({ departDate: '2026-11-01' });
    expect(parse('후쿠오카 11월 셋째주')).toMatchObject({ departDate: '2026-11-15' });
    expect(parse('후쿠오카 11월 마지막주')).toMatchObject({ departDate: '2026-11-24' });
  });

  it('당일치기는 박수 0 이다', () => {
    const trip = parse('제주 이번주 토요일 당일치기');

    expect(trip).toMatchObject({ departDate: '2026-10-17', nights: 0 });
    // 같은 날 돌아오는 건 정상이다 — 역전 방지에 걸리면 안 된다.
    expect(resolveTrip('round', trip, NOW)).toMatchObject({
      depart: '2026-10-17',
      back: '2026-10-17',
    });
  });

  /**
   * ⚠️ 날짜로 읽지 않는 건 막아뒀는데 **기간으로도 안 읽어서 그냥 버려졌다** —
   *    "다음주 수요일부터 3일간" 이 기본값 +7일(10/28)로 열렸다. 3일간은 2박이다.
   */
  it("'3일간' 은 날짜가 아니라 기간이다", () => {
    expect(parse('오사카 3일간 여행')).toMatchObject({ departDate: null, nights: 2 });
    expect(parse('부산 하노이 4명 다음주 수요일부터 3일간')).toMatchObject({
      departDate: '2026-10-21',
      nights: 2,
      adults: 4,
    });
    expect(resolveTrip('round', parse('부산 하노이 다음주 수요일부터 3일간'), NOW)).toMatchObject({
      depart: '2026-10-21',
      back: '2026-10-23',
    });
  });

  it("'2인천' 같은 지명 조각을 인원으로 읽지 않는다", () => {
    expect(parse('인천에서 오사카 항공권')).toMatchObject({ adults: null });
    expect(parse('오사카 2인')).toMatchObject({ adults: 2 });
  });

  it('아무것도 없으면 전부 null 이다 — 기본값은 여기서 채우지 않는다', () => {
    expect(parse('오사카 항공권 찾아줘')).toEqual({
      departDate: null,
      returnDate: null,
      nights: null,
      adults: null,
      used: [],
      explicit: { depart: false, return: false },
      problem: null,
    });
  });
});

/**
 * **우리가 고쳐서는 안 되는 날짜.**
 *
 * 둘 다 운영에서 실제로 나왔다 — 11월 20일 귀국이라고 적었는데 11월 30일로 검색된다고
 * 안내했고(출발일 + 7일), 2026년이라고 적었는데 2027년으로 나갔다. 둘 다 사용자에게는
 * **말한 적 없는 날짜의 링크**이고, 안내에 연도를 안 찍어서 7번은 드러나지도 않았다.
 */
describe('되물어야 하는 날짜', () => {
  it('연도를 적었으면 그 연도로 읽는다 — 다음 해로 굴리지 않는다', () => {
    // NOW 가 2026-10-14 라 10월 20일은 아직 안 지났다. 연도만 확인한다.
    expect(parse('도쿄 항공권 2026년 10월 20일 출발')).toMatchObject({
      departDate: '2026-10-20',
    });
    // ⚠️ 예전에는 `2026년` 을 아무 패턴도 안 받아 버렸고, 남은 '10월 20일' 이
    //    "지났으면 내년" 규칙을 타 2027년이 됐다.
    expect(parse('도쿄 항공권 2026년 9월 20일 출발')).toMatchObject({
      departDate: '2026-09-20',
    });
  });

  it('연도까지 적은 지난 날짜는 problem 으로 표시한다', () => {
    const trip = parse('서울에서 도쿄 항공권 2026년 9월 20일 출발 2026년 9월 23일 귀국');

    expect(trip.departDate).toBe('2026-09-20');
    expect(trip.problem).toMatchObject({ kind: 'past', date: '2026-09-20' });
  });

  it('귀국일이 출발일보다 빠르면 problem 으로 표시한다', () => {
    const trip = parse('서울에서 도쿄 항공권 11월 23일 출발 11월 20일 귀국');

    // ⚠️ **값을 고치지 않는다.** 읽은 그대로 두고 문제만 표시한다 —
    //    고치는 건 사용자가 버튼을 누른 뒤다.
    expect(trip).toMatchObject({ departDate: '2026-11-23', returnDate: '2026-11-20' });
    expect(trip.problem).toMatchObject({ kind: 'reversed' });
  });

  /**
   * ⚠️ **상대 표현은 되묻지 않는다.** "다음주 수요일~금요일" 을 파서가 거꾸로 읽은
   *    적이 있는데(10/21 출발 10/16 귀국), 그건 사용자가 말한 적 없는 날짜라
   *    되물어봐야 무슨 소린지 모른다. 조용히 고치는 게 맞다.
   */
  it('직접 말하지 않은 날짜는 되묻지 않는다 — 조용히 고친다', () => {
    const trip = parse('도쿄 항공권 다음주 수요일~금요일');

    expect(trip.explicit).toEqual({ depart: false, return: false });
    expect(trip.problem).toBeNull();
  });

  it('멀쩡한 날짜에는 problem 이 없다', () => {
    expect(parse('도쿄 항공권 11월 20일 출발 11월 23일 귀국').problem).toBeNull();
    // 당일치기는 같은 날이다 — 거꾸로가 아니다.
    expect(parse('도쿄 항공권 11월 20일 당일치기').problem).toBeNull();
  });
});

describe('기본값 채우기', () => {
  it('아무것도 못 읽으면 내일 출발·7일 뒤 귀국·1인', () => {
    expect(resolveTrip('round', parse('오사카 항공권'), NOW)).toEqual({
      depart: '2026-10-15',
      back: '2026-10-22',
      adults: 1,
      adultsClamped: false,
      adultsAsked: null,
      datesAsked: false,
    });
  });

  /**
   * ⚠️ **상한을 넘은 인원은 "못 읽은 것" 이 아니라 "줄인 것" 이다.**
   *
   * 예전에는 파서가 9명까지만 읽어서 "10명" 이 통째로 버려졌고, 고지는
   * 「인원은 반영되지 않았어요」로 나갔다 — 사용자는 왜 안 됐는지도, 몇 명으로
   * 열리는지도 알 수 없었다. 이제 읽어서 9명으로 맞추고 **맞췄다고 말한다.**
   */
  it('플랫폼 상한을 넘으면 9인으로 맞추고 맞췄다고 표시한다', () => {
    expect(resolveTrip('round', parse('오사카 항공권 12명'), NOW)).toMatchObject({
      adults: 9,
      adultsClamped: true,
    });
    expect(resolveTrip('round', parse('오사카 항공권 4명'), NOW)).toMatchObject({
      adults: 4,
      adultsClamped: false,
    });
  });

  it('편도는 귀국일이 없다', () => {
    expect(resolveTrip('oneway', parse('오사카 편도'), NOW).back).toBeNull();
  });

  // ⚠️ 귀국일은 **출발일로부터** 센다. 오늘로부터 세면 "다음 달 10일 출발" 이
  //    이미 지난 날짜로 돌아오는 일정이 된다.
  it('귀국일을 안 말했으면 출발일로부터 7일 뒤다', () => {
    expect(resolveTrip('round', parse('오사카 11월 20일'), NOW)).toMatchObject({
      depart: '2026-11-20',
      back: '2026-11-27',
    });
  });

  // ⚠️ 거꾸로 된 일정은 플랫폼 폼이 거부하거나 빈 결과를 띄운다. 기본값이 낫다.
  it('귀국일이 출발일보다 앞서면 기본값으로 되돌린다', () => {
    const broken = { departDate: '2026-11-20', returnDate: '2026-11-02', nights: null, adults: null, used: [] };

    expect(resolveTrip('round', broken, NOW)).toMatchObject({
      depart: '2026-11-20',
      back: '2026-11-27',
    });
  });

  it('박수를 말했으면 그만큼 뒤다', () => {
    expect(resolveTrip('round', parse('다낭 11월 3일 3박 4일'), NOW)).toMatchObject({
      depart: '2026-11-03',
      back: '2026-11-06',
    });
  });
});

/**
 * ⚠️ **반영해놓고 "반영 안 됐어요" 라고 하면 안 된다.** 맞는 링크를 받고도 틀렸다고
 *    읽는다. 반대로 못 읽은 조건은 반드시 남아야 한다 — 고지 누락이 가장 나쁜 실패다.
 */
describe('고지에서 빼기', () => {
  it('반영한 표현만 뺀다', () => {
    const trip = parse('오사카 항공권 10/20~24 4명 아이랑');

    expect(withoutUsed(['10/20~24', '4명', '아이랑'], trip.used)).toEqual(['아이랑']);
  });

  /**
   * ⚠️ 두 파서가 같은 발화를 다르게 끊는다 — 고지용은 '다음 주' 까지만 보고 우리는
   *    '다음 주 금요일' 을 통째로 읽는다. 표기가 같을 때만 빼면 링크에는 금요일이
   *    들어간 채 "날짜는 반영되지 않았어요" 가 붙는다.
   */
  it('우리가 읽은 표현에 포함되면 뺀다', () => {
    const trip = parse('후쿠오카 항공권 다음 주 금요일');

    expect(withoutUsed(['다음 주'], trip.used)).toEqual([]);
  });

  it('못 읽은 조건은 남긴다', () => {
    const trip = parse('오사카 항공권 50만원대로');

    expect(withoutUsed(['50만원대'], trip.used)).toEqual(['50만원대']);
  });
});

/**
 * **출발일만 지나 내년으로 넘어가면 귀국일도 같이 넘긴다.**
 *
 * 2026-12-03 에 「12월 1일 출발 12월 5일 귀국」이 출발 2027-12-01 · 귀국 2026-12-05 로
 * 읽혀 「귀국일이 출발일보다 빨라요」가 나갔다. 봇이 권한 예문을 그대로 보내도 그랬다.
 */
describe('지난 출발일과 함께 넘어가는 귀국일', () => {
  /** 2026-12-03(목) 12:00 KST. */
  const DEC3 = new Date('2026-12-03T03:00:00Z');
  const at = (utterance: string) => parseTripParams(utterance, DEC3);

  it('출발일이 지나 내년이 되면 귀국일도 내년이다', () => {
    const trip = at('서울에서 도쿄 항공권 12월 1일 출발 12월 5일 귀국');
    expect(trip).toMatchObject({ departDate: '2027-12-01', returnDate: '2027-12-05' });
    expect(trip.problem).toBeNull();
  });

  it('호텔 체크인·체크아웃도 같은 파서라 같이 넘어간다', () => {
    const trip = at('오사카 호텔 12월 1일 체크인 12월 4일 체크아웃');
    expect(trip).toMatchObject({ departDate: '2027-12-01', returnDate: '2027-12-04' });
    expect(trip.problem).toBeNull();
  });

  it('둘 다 올해인데 거꾸로 말했으면 그대로 되묻는다', () => {
    const trip = at('도쿄 항공권 12월 23일 출발 12월 20일 귀국');
    expect(trip.problem).toMatchObject({ kind: 'reversed' });
  });

  it('넘기면 긴 일정이 되는 경우는 건드리지 않는다', () => {
    // 출발 2027-01-05(지났으니 내년) · 귀국 2026-12-20 — 넘기면 1년 가까운 일정이다.
    const trip = at('도쿄 항공권 1월 5일 출발 12월 20일 귀국');
    expect(trip.returnDate).toBe('2026-12-20');
    expect(trip.problem).toMatchObject({ kind: 'reversed' });
  });

  it('연도를 적은 귀국일은 건드리지 않는다', () => {
    const trip = at('도쿄 항공권 12월 1일 출발 2026년 12월 5일 귀국');
    expect(trip.returnDate).toBe('2026-12-05');
  });
});
