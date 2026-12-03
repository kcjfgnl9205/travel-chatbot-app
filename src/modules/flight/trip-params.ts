import { TripDateProblem, TripParams, seoulDate } from './search-url';

/**
 * 발화에서 날짜·인원을 뽑는다. **모델을 부르지 않는다.**
 *
 * 이 파서가 틀려도 손해가 작다는 게 설계의 전제다 — 우리가 만드는 건 **검색 폼이
 * 채워진 페이지**지 예약 확정이 아니다. 10/20 을 잘못 읽으면 사용자는 그 페이지에서
 * 날짜 칸을 고치면 되고, 그건 아무것도 안 넣어서 내일 날짜로 열리는 것보다 낫다.
 * 가격을 틀리는 것과는 성격이 다르다. 그래서 "완벽하지 않은 규칙" 으로 충분하다.
 *
 * ⚠️ **읽지 못한 칸은 null 이다. 여기서 기본값을 채우지 마라** — 기본값은
 *    [search-url.ts](./search-url.ts) `resolveTrip` 한 곳에만 있다. 두 곳에서
 *    채우면 링크가 여는 날짜와 카드에 적는 날짜가 갈린다.
 *
 * ⚠️ **결과를 캐시에 넣지 마라.** 의도 파싱 결과는 발화 해시로 7일간 캐시되는데
 *    (INTENT_CACHE_TTL_MINUTES), 거기에 절대 날짜를 구워 넣으면 오늘 "내일" 로
 *    읽은 날짜가 다음 주에 같은 말을 한 사람에게 그대로 나간다. 그래서 이 함수는
 *    **카드를 그리는 순간** 발화에서 다시 읽는다 (0004 와 같은 이유다).
 */
/**
 * 발화에서 읽어주는 최대 인원. **링크에 넣는 상한이 아니다** — 그건 도메인마다
 * 다르고([search-url.ts](./search-url.ts) `MAX_ADULTS` 9, 호텔은 6) 줄이는 것은
 * 그쪽 일이다. 여기서 끊으면 "줄였다" 는 말조차 못 한다.
 */
export const PARSED_ADULTS_MAX = 30;

export function parseTripParams(utterance: string, now: Date): TripParams {
  const today = seoulDate(now);
  const used: string[] = [];
  /** 발화에 나온 순서가 뜻을 가진다 — 앞이 출발일이다. */
  const found: { at: number; date: string; explicit: boolean; yearGiven: boolean }[] = [];
  let text = utterance ?? '';
  let nights: number | null = null;
  let adults: number | null = null;
  /** 연도까지 적었는데 이미 지난 날짜. 다음 해로 굴리지 않고 되묻는다. */
  let past: { date: string; raw: string } | null = null;

  /**
   * @param explicit 사용자가 날짜를 **콕 집어** 말했는가. "11월 23일" 은 true,
   *   "다음 주 금요일" 은 false 다. 조용히 고쳐도 되는지가 여기서 갈린다.
   */
  const keep = (at: number, raw: string, date: string | null, explicit = false): boolean => {
    if (!date) return false;
    // 연도를 적었는지는 원문에서 본다. 적은 연도는 아래 `rollBackWithDepart` 가 건드리지 않는다.
    found.push({ at, date, explicit, yearGiven: /\d{4}\s*년/.test(raw) });
    if (raw) used.push(raw.trim());
    return true;
  };

  /** 가장 앞선 과거 날짜 하나만 남긴다. 두 개를 다 보여줘도 할 일은 같다. */
  const markPast = (date: string, raw: string): void => {
    if (!past || date < past.date) past = { date, raw: raw.trim() };
  };

  // 인원. '2인천' 같은 지명 조각을 먹지 않게 '인' 뒤를 본다.
  //
  // ⚠️ **상한을 플랫폼 한계보다 넉넉히 둔다.** 예전에는 9명까지만 읽어서 "10명" 이
  //    아예 안 읽혔고, 그러면 고지가 「인원은 반영되지 않았어요」로 나간다 — 사용자는
  //    왜 안 됐는지도, 몇 명으로 열리는지도 모른다. 읽어둬야 도메인이 자기 상한으로
  //    줄이면서 **"6명으로 맞췄어요"** 라고 말할 수 있다 (호텔 6명 · 항공권 9명,
  //    [search-url.ts](./search-url.ts) `MAX_ADULTS`).
  //
  // 30 에서 끊는 것은 그 위가 대개 인원이 아니기 때문이다 ('50인분', 전화번호 조각).
  text = scan(text, /(\d{1,2})\s*(?:명|인(?!천))/g, (m) => {
    const n = Number(m[1]);
    if (n < 1 || n > PARSED_ADULTS_MAX) return false;
    adults ??= n;
    used.push(m[0].trim());
    return true;
  });

  // 박수를 먼저 먹는다. '3박 4일' 의 '4일' 을 남기면 아래 '일' 패턴이 날짜로 읽는다.
  text = scan(text, /(\d{1,2})\s*박(?:\s*\d{1,2}\s*일)?/g, (m) => {
    const n = Number(m[1]);
    if (n < 1 || n > 30) return false;
    nights ??= n;
    used.push(m[0].trim());
    return true;
  });

  // '3일간' · '3일 동안' 은 **기간**이다. 날짜로 읽지 않는 건 이미 막아뒀는데
  // (아래 '일' 패턴의 부정 전방탐색) 기간으로도 안 읽어서 그냥 버려졌다 —
  // "다음주 수요일부터 3일간" 이 기본값 +7일로 열렸다. 3일간은 2박이다.
  text = scan(text, /(\d{1,2})\s*일\s*(?:간|동안)/g, (m) => {
    const n = Number(m[1]);
    if (n < 1 || n > 30) return false;
    nights ??= n - 1;
    used.push(m[0].trim());
    return true;
  });

  // 당일치기는 '박수 0' 이다. 날짜를 안 말했어도 귀국일이 출발일과 같아진다.
  text = scan(text, /당일\s*(?:치기|여행)/g, (m) => {
    nights ??= 0;
    used.push(m[0].trim());
    return true;
  });

  // ⚠️ **연도를 가장 먼저 읽는다.** 예전에는 `2026년` 을 아무 패턴도 안 받아서
  //    그냥 버렸고, 남은 `10월 20일` 이 "지났으면 내년" 규칙을 타 **2027년**이 됐다.
  //    사용자가 연도를 적었는데 다른 연도로 바뀐 것이고, 안내에는 연도를 안 찍어서
  //    (dayText) 드러나지도 않았다.
  text = scan(text, YEAR_RANGE, (m) => keepYearRange(m, today, keep, markPast));
  text = scan(text, YEAR_MONTH_DAY, (m) => {
    const iso = isoOf(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!iso) return false;
    // ⚠️ **굴리지 않는다.** 연도를 적은 사람에게는 그 연도가 답이다.
    if (iso < today) markPast(iso, m[0]);
    return keep(at(m), m[0], iso, true);
  });

  // ⚠️ '다음 달 15일' 을 통째로 읽는다. '다음 달' 과 '15일' 을 따로 읽으면
  //    다음 달 1일(출발)과 이번 달 15일(귀국)이 되어 일정이 거꾸로 선다.
  text = scan(text, MONTH_WORD_DAY, (m) =>
    keep(at(m), m[0], monthWordDay(m[1], Number(m[2]), today)),
  );

  // '2주 뒤' · '열흘 뒤' 가 아니라 '10일 뒤'. 숫자만 받는다.
  text = scan(text, AFTER_N, (m) => keep(at(m), m[0], afterDate(Number(m[1]), m[2], today)));

  // '11월 첫째주'. 주 단위로 말하는 사람이 꽤 있다.
  text = scan(text, NTH_WEEK, (m) =>
    keep(at(m), m[0], nthWeek(Number(m[1]), m[2], today)),
  );

  // 범위를 단일 날짜보다 먼저 본다. '10/20~24' 를 단일로 읽으면 24 가 사라진다.
  text = scan(text, RANGE_KO, (m) => keepRange(m, today, keep));
  text = scan(text, RANGE_SLASH, (m) => keepRange(m, today, keep));

  // 단일 날짜. '10월 20일' · '10/20' · '20일'. **전부 직접 말한 날짜다.**
  text = scan(text, /(\d{1,2})\s*월\s*(\d{1,2})\s*일?/g, (m) =>
    keep(at(m), m[0], monthDay(Number(m[1]), Number(m[2]), today), true),
  );
  text = scan(text, /(\d{1,2})\s*\/\s*(\d{1,2})/g, (m) =>
    keep(at(m), m[0], monthDay(Number(m[1]), Number(m[2]), today), true),
  );
  // '3일간'·'3일 동안' 은 기간이지 날짜가 아니다.
  text = scan(text, /(\d{1,2})\s*일(?!\s*(?:간|동안))/g, (m) =>
    keep(at(m), m[0], dayOnly(Number(m[1]), today), true),
  );

  // 요일 범위를 단일 요일보다 먼저 본다.
  text = scan(text, WEEKDAY_RANGE, (m) => keepWeekdayRange(m, today, keep));

  // 상대 날짜. '내일'·'이번 주말'·'다음 주 금요일'.
  text = scan(text, WEEKDAY, (m) => keep(at(m), m[0], weekdayDate(m[1], m[2], today)));
  scan(text, RELATIVE, (m) => keep(at(m), m[0], relativeDate(squeeze(m[0]), today)));

  found.sort((a, b) => a.at - b.at);
  rollBackWithDepart(found, today);
  const depart = found[0] ?? null;
  const back = found[1] ?? null;
  const explicit = { depart: Boolean(depart?.explicit), return: Boolean(back?.explicit) };

  return {
    // ⚠️ 날짜가 하나면 **출발일**이다. 귀국일만 말하는 사람은 드물고, 틀려도
    //    사용자가 폼에서 고친다.
    departDate: depart?.date ?? null,
    returnDate: back?.date ?? null,
    nights,
    adults,
    used,
    explicit,
    problem: problemOf(past, depart, back, explicit),
  };
}

/**
 * **우리가 고쳐서는 안 되는 날짜 문제**를 가려낸다. 없으면 null 이다.
 *
 * 둘 다 "사용자가 직접 말한 날짜" 일 때만 문제로 삼는다. 상대 표현을 파서가
 * 잘못 읽은 것은 조용히 고치는 게 맞다 — 사용자는 그런 날짜를 말한 적이 없어서
 * 되물어봐야 무슨 소린지 모른다.
 *
 * 과거 날짜가 먼저다. 둘 다 걸리면 날짜를 다시 받아야 하는 건 마찬가지인데,
 * "지난 날짜" 쪽이 사용자가 바로 알아듣는 설명이다.
 */
function problemOf(
  past: { date: string; raw: string } | null,
  depart: { date: string; explicit: boolean } | null,
  back: { date: string; explicit: boolean } | null,
  explicit: { depart: boolean; return: boolean },
): TripDateProblem | null {
  if (past) return { kind: 'past', date: past.date, raw: past.raw };
  // 같은 날은 정상이다 — 당일치기가 그 자리다. 앞선 날짜만 문제다.
  if (depart && back && back.date < depart.date && explicit.depart && explicit.return) {
    return { kind: 'reversed', depart: depart.date, back: back.date };
  }
  return null;
}

/**
 * **출발일만 내년으로 넘어가 일정이 거꾸로 섰으면, 귀국일도 같이 넘긴다.**
 *
 * 연도 없는 날짜는 지났으면 내년이다(`monthDay`). 그런데 그 규칙을 날짜마다 따로
 * 적용하면, 12월 3일에 「12월 1일 출발 12월 5일 귀국」은 출발 **2027**-12-01,
 * 귀국 **2026**-12-05 가 되어 귀국이 1년 앞선다. 사용자는 12월 1~5일을 말했을 뿐인데
 * 「귀국일이 출발일보다 빨라요」를 받는다 — 2026-12-03 에 실제로 그랬고, **봇이 권한
 * 예문**(「12월 1일 출발 12월 5일 귀국」)을 그대로 보내도 같은 말이 나갔다.
 *
 * 그래서 출발일이 이 규칙으로 **내년에 넘어간 것**이고, 귀국일을 같이 넘기면 **짧은
 * 일정**(60일 이내)이 될 때만 넘긴다.
 *
 * ⚠️ **진짜로 거꾸로 말한 일정은 건드리지 않는다.** 「11월 23일 출발 11월 20일 귀국」은
 *    둘 다 올해라 출발일이 넘어간 게 아니고, 넘겨도 1년짜리 일정이 되므로 그대로
 *    되묻기로 간다(`problemOf`). 연도를 적은 날짜도 건드리지 않는다 — 그 연도가 답이다.
 */
function rollBackWithDepart(
  found: { date: string; yearGiven: boolean }[],
  today: string,
): void {
  const [depart, back] = found;
  if (!depart || !back || back.date >= depart.date) return;
  if (depart.yearGiven || back.yearGiven) return;

  const thisYear = Number(today.slice(0, 4));
  const departRolled =
    Number(depart.date.slice(0, 4)) === thisYear + 1 && `${thisYear}${depart.date.slice(4)}` < today;
  if (!departRolled || Number(back.date.slice(0, 4)) !== thisYear) return;

  const shifted = `${thisYear + 1}${back.date.slice(4)}`;
  const days = (Date.parse(shifted) - Date.parse(depart.date)) / 86_400_000;
  if (days >= 0 && days <= 60) back.date = shifted;
}

/**
 * '2026년 10월 20일~23일'. 뒤쪽은 연도·월을 생략할 수 있고, 그때는 **앞쪽을 따른다.**
 *
 * 연도를 적은 범위는 드물지만, 없으면 앞쪽만 YEAR_MONTH_DAY 가 먹고 뒤쪽 '23일' 이
 * `dayOnly` 로 새어 **다음 달 23일**이 된다. 조용히 틀리는 자리라 받아둔다.
 */
function keepYearRange(
  m: RegExpMatchArray,
  today: string,
  keep: (at: number, raw: string, date: string | null, explicit?: boolean) => boolean,
  markPast: (date: string, raw: string) => void,
): boolean {
  const year = Number(m[1]);
  const month = Number(m[2]);
  const start = isoOf(year, month, Number(m[3]));
  if (!start) return false;

  let end = isoOf(year, m[4] ? Number(m[4]) : month, Number(m[5]));
  // 끝이 앞서면 달을 넘는 일정이다 ('2026년 10월 30일~2일' → 11월 2일).
  if (end && end < start) end = m[4] ? isoOf(year + 1, Number(m[4]), Number(m[5])) : nextMonthDay(year, month, Number(m[5]));

  if (start < today) markPast(start, m[0]);
  if (!keep(at(m), m[0], start, true)) return false;
  if (end) keep(at(m) + 0.5, '', end, true);
  return true;
}

/**
 * 반영한 표현을 고지 목록에서 뺀다. 반영해놓고 "반영 안 됐어요" 라고 하면 안 된다.
 *
 * ⚠️ **같은 발화를 두 파서가 각자 끊는다.** 고지용 파서는 "다음 주" 까지만 보고
 *    ([intent.types.ts](../intent/intent.types.ts) ignoredConditions) 여기는
 *    "다음 주 금요일" 을 통째로 읽는다. 그래서 완전히 같은 표기만 빼면 링크에는
 *    10월 23일이 들어간 채 "날짜는 반영되지 않았어요" 가 붙는다 — 실제로 그랬다.
 *    **우리가 읽은 표현에 포함되면 뺀다.**
 */
export function withoutUsed(ignored: string[], used: string[]): string[] {
  const consumed = used.map(normalize).filter(Boolean);
  return ignored.filter((text) => {
    const key = normalize(text);
    return !consumed.some((mine) => mine === key || mine.includes(key));
  });
}

function normalize(text: string): string {
  return squeeze(text).toLowerCase();
}

// ------------------------------------------------------------------ 패턴
/**
 * '2026년 10월 20일'. **연도를 적은 날짜는 그 연도가 답이다.**
 *
 * ⚠️ 이 패턴이 없어서 `2026년` 이 버려지고 남은 '10월 20일' 이 "지났으면 내년"
 *    규칙을 타 2027년으로 나갔다 (수정 요청 7번).
 */
const YEAR_MONTH_DAY = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?/g;
/** '2026년 10월 20일~23일' · '2026년 10월 20일 ~ 11월 2일'. */
const YEAR_RANGE =
  /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?\s*[~\-–]\s*(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일?/g;
/** '10월 20일~24일' · '10월 20일 ~ 11월 2일'. 뒷쪽 월은 없을 수 있다. */
const RANGE_KO = /(\d{1,2})\s*월\s*(\d{1,2})\s*일?\s*[~\-–]\s*(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일?/g;
/** '10/20~24' · '10/20 ~ 11/2'. */
const RANGE_SLASH = /(\d{1,2})\s*\/\s*(\d{1,2})\s*[~\-–]\s*(?:(\d{1,2})\s*\/\s*)?(\d{1,2})/g;
/** '다음 달 15일' · '이번달 3일'. */
const MONTH_WORD_DAY = /(이번|다음|담)\s*달\s*(\d{1,2})\s*일?/g;
/** '2주 뒤' · '10일 후' · '3개월 뒤'. */
const AFTER_N = /(\d{1,2})\s*(주일?|일|개월|달)\s*(?:뒤|후)/g;
/** '11월 첫째주' · '12월 마지막주'. */
const NTH_WEEK = /(\d{1,2})\s*월\s*(첫|둘|셋|넷|다섯|마지막|막)\s*째?\s*주/g;
/** '다음 주 금요일' · '금요일'. */
const WEEKDAY = /(이번\s*주|다음\s*주|담주)?\s*([월화수목금토일])요일/g;
/** '다음주 수요일~금요일' · '수요일부터 금요일까지'. */
const WEEKDAY_RANGE =
  /(이번\s*주|다음\s*주|담주)?\s*([월화수목금토일])요일\s*(?:[~\-–]|부터)\s*(?:(이번\s*주|다음\s*주|담주)\s*)?([월화수목금토일])요일(?:\s*까지)?/g;
const RELATIVE =
  /오늘|내일|모레|글피|이번\s*주말|다음\s*주말|이번\s*주|다음\s*주|담주|이번\s*달|다음\s*달|주말/g;

const WEEKDAY_INDEX = '일월화수목금토';

// ------------------------------------------------------------------ 날짜 계산
/**
 * 범위 하나를 날짜 둘로. 끝이 시작보다 앞서면 **다음 달**로 넘긴다
 * ('10/30~2' 는 10월 30일부터 11월 2일이다).
 */
function keepRange(
  m: RegExpMatchArray,
  today: string,
  keep: (at: number, raw: string, date: string | null, explicit?: boolean) => boolean,
): boolean {
  const month = Number(m[1]);
  const start = monthDay(month, Number(m[2]), today);
  if (!start) return false;
  // ⚠️ **끝은 오늘이 아니라 시작일을 기준으로 센다.** 오늘로 재면 '10/30~2' 의 '2' 가
  //    이미 지난 10월 2일로 읽혀 내년으로 굴러간다.
  const day = Number(m[4]);
  const year = Number(start.slice(0, 4));
  let end = m[3] ? isoOf(year, Number(m[3]), day) : isoOf(year, month, day);
  if (end && end < start) {
    // 끝이 시작보다 앞선다 — 달을 넘는 일정이다. '10/30~2' 는 11월 2일이다.
    end = m[3] ? isoOf(year + 1, Number(m[3]), day) : nextMonthDay(year, month, day);
  }
  if (!keep(at(m), m[0], start, true)) return false;
  // 귀국일은 같은 표현에서 나왔다. 자리를 반 칸 뒤로 둬서 출발일 다음에 서게 한다
  // (표현 전체는 출발일 쪽에 한 번만 담긴다 — 고지에서 뺄 때 한 덩어리여야 한다).
  if (end) keep(at(m) + 0.5, '', end, true);
  return true;
}

/**
 * 요일 범위를 날짜 둘로.
 *
 * ⚠️ **끝 요일은 시작과 같은 주에서 센다.** 따로 세면 "다음주 수요일~금요일" 의
 *    금요일이 이번 주 금요일이 되어 **귀국일이 출발일보다 앞선다** — 실제로
 *    그렇게 나갔다 (10/21 출발 · 10/16 귀국).
 */
function keepWeekdayRange(
  m: RegExpMatchArray,
  today: string,
  keep: (at: number, raw: string, date: string | null, explicit?: boolean) => boolean,
): boolean {
  const start = weekdayDate(m[1], m[2], today);
  const endIndex = WEEKDAY_INDEX.indexOf(m[4]);
  if (!start || endIndex < 0) return false;

  // 시작일로부터 다가오는 그 요일. 같은 요일이면 한 주 뒤다.
  let end = comingWeekday(start, endIndex);
  if (end === start) end = addDays(end, 7);
  // '이번 주 금요일~다음 주 월요일' 처럼 뒤쪽에도 주를 말했으면 그만큼 민다.
  if (/다음|담/.test(m[3] ?? '')) end = addDays(end, 7);

  if (!keep(at(m), m[0], start)) return false;
  keep(at(m) + 0.5, '', end);
  return true;
}

function at(m: RegExpMatchArray): number {
  return m.index ?? 0;
}

function squeeze(text: string): string {
  return text.replace(/\s+/g, '');
}

/** 'M월 D일' → ISO. **지난 날짜면 내년이다** ("1/5" 를 10월에 말하면 내년 1월 5일). */
function monthDay(month: number, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const rolled = month > 12 ? { year: year + 1, month: month - 12 } : { year, month };
  const iso = isoOf(rolled.year, rolled.month, day);
  if (!iso) return null;
  return iso < today ? isoOf(rolled.year + 1, rolled.month, day) : iso;
}

/** 'D일' → ISO. 이번 달 그 날, 지났으면 다음 달. */
function dayOnly(day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const iso = isoOf(year, month, day);
  if (iso && iso >= today) return iso;
  return monthDay(month + 1, day, today);
}

/** '다음 달 15일' → 다음 달의 그 날. 없는 날(2월 30일)이면 null 이다. */
function monthWordDay(word: string, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (word === '이번') return isoOf(year, month, day);
  return nextMonthDay(year, month, day);
}

/** '2주 뒤' → 오늘 + 14일. 달·개월은 같은 날짜로 민다. */
function afterDate(count: number, unit: string, today: string): string | null {
  if (count < 1) return null;
  if (unit.startsWith('주')) return addDays(today, count * 7);
  if (unit === '일') return addDays(today, count);
  // '3개월 뒤' — 그 달에 같은 날이 없으면(1/31 → 2/31) 말일로 당긴다.
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1 + count;
  const day = Number(today.slice(8, 10));
  const target = year + Math.floor(month / 12);
  const m = (month % 12) + 1;
  for (let d = day; d > 27; d -= 1) {
    const iso = isoOf(target, m, d);
    if (iso) return iso;
  }
  return isoOf(target, m, day);
}

/**
 * '11월 첫째주' → 11월 1일. 둘째주 8일, 셋째주 15일, 넷째주 22일, 마지막주는 말일-6.
 *
 * 주의 시작을 월요일로 잡는 것이 더 정확하지만, 그렇게 하면 "첫째주" 가 전달 말일이
 * 되기도 한다. 어차피 폼에서 고치는 값이라 **예측 가능한 쪽**을 택했다.
 */
function nthWeek(month: number, word: string, today: string): string | null {
  const index = ['첫', '둘', '셋', '넷', '다섯'].indexOf(word);
  const first = monthDay(month, 1, today);
  if (!first) return null;
  if (index >= 0) return monthDay(month, 1 + index * 7, today) ?? first;
  // 마지막주 — 그 달 말일에서 6일 앞.
  for (let day = 31; day >= 28; day -= 1) {
    const last = isoOf(Number(first.slice(0, 4)), month, day);
    if (last) return addDays(last, -6);
  }
  return first;
}

function relativeDate(word: string, today: string): string | null {
  switch (word) {
    case '오늘':
      return today;
    case '내일':
      return addDays(today, 1);
    case '모레':
      return addDays(today, 2);
    case '글피':
      return addDays(today, 3);
    case '주말':
    case '이번주말':
      return comingWeekday(today, 6);
    case '다음주말':
      return addDays(comingWeekday(today, 6), 7);
    case '다음주':
    case '담주':
      // 다음 주 월요일. 오늘 다음 날부터 세야 수요일에 말한 '다음 주' 가
      // 다다음 주 월요일이 되지 않는다.
      return comingWeekday(addDays(today, 1), 1);
    case '이번주':
      return addDays(today, 1);
    case '이번달':
      return addDays(today, 1);
    case '다음달':
      // 다음 달 어느 날인지는 아무도 말하지 않았다. 1일로 연다 — 폼에서 고치면 된다.
      return firstOfNextMonth(today);
    default:
      return null;
  }
}

function weekdayDate(prefix: string | undefined, name: string, today: string): string | null {
  const target = WEEKDAY_INDEX.indexOf(name);
  if (target < 0) return null;
  const base = comingWeekday(today, target);
  return /다음|담/.test(prefix ?? '') ? addDays(base, 7) : base;
}

/** 오늘 포함해서 다가오는 그 요일. 오늘이 그 요일이면 오늘이다. */
function comingWeekday(from: string, target: number): string {
  const diff = (target - weekdayOf(from) + 7) % 7;
  return addDays(from, diff);
}

function firstOfNextMonth(today: string): string {
  return nextMonthDay(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1)!;
}

/** 그 달의 다음 달 며칠. 12월이면 내년 1월이다. */
function nextMonthDay(year: number, month: number, day: number): string | null {
  return month === 12 ? isoOf(year + 1, 1, day) : isoOf(year, month + 1, day);
}

/**
 * 실제로 있는 날짜만 ISO 로. 2월 30일은 null 이다.
 *
 * UTC 로 만들어 UTC 로 읽는다 — 시간대를 섞으면 하루가 밀린다. 여기 들어오는 값은
 * 이미 서울 기준으로 뽑은 `YYYY-MM-DD` 라 산술만 하면 된다.
 */
function isoOf(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/**
 * 패턴에 걸린 자리를 **공백으로 덮으면서** 훑는다.
 *
 * 덮는 게 핵심이다 — '3박 4일' 의 '4일' 을 남기면 뒤따르는 '일' 패턴이 그걸 날짜로
 * 읽는다. 도시 사전이 긴 별칭부터 자리를 잡는 것과 같은 방식이다.
 */
function scan(text: string, re: RegExp, fn: (m: RegExpMatchArray) => boolean): string {
  let out = text;
  for (const m of [...text.matchAll(re)]) {
    if (!fn(m)) continue;
    const at = m.index ?? 0;
    out = out.slice(0, at) + ' '.repeat(m[0].length) + out.slice(at + m[0].length);
  }
  return out;
}
