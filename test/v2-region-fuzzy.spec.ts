import { RegionRow, jamo, jamoLimit, nearest, norm, resolveRegion } from '../src/modules/v2/recommend/meta.service';

/**
 * 지역·항공 도시 이름의 **자모 단위 오타 교정** (meta.service `closest`).
 *
 * 여기 적힌 표기는 전부 오타 사전(`aliases`)에 **없는** 것들이다. 사전에 적지 않고도
 * 받아주는지, 그리고 받아주면 안 되는 것을 제대로 거르는지를 본다.
 */

const region = (
  id: number,
  name: string,
  level: RegionRow['level'],
  parent: number | null,
  aliases: string[] = [],
): RegionRow => ({ id, parent_id: parent, level, name, aliases, country_code: 'KR', timezone: 'Asia/Seoul' });

/**
 * 교정이 보는 것은 이름과 별칭뿐이다 — `nearest` 는 그 둘만 받는 제네릭이다.
 * 항공 도시 행을 통째로 쓰지 않는 것은 일부러다. 이 규칙은 그 행의 모양이
 * 바뀌어도 그대로여야 한다.
 */
interface Named {
  code: string;
  name: string;
  aliases: string[] | null;
}

const city = (code: string, name: string, aliases: string[] | null = null): Named => ({ code, name, aliases });

const spoken = (row: { name: string; aliases: string[] | null }): string[] =>
  [row.name, ...(row.aliases ?? [])].map(norm);

const find = (wanted: string, cities: Named[]): string | null =>
  nearest(norm(wanted), cities, spoken)?.code ?? null;

describe('v2 자모 분리', () => {
  it('음절을 초성·중성·종성으로 푼다', () => {
    expect(jamo('서울')).toBe('ㅅㅓㅇㅜㄹ');
    expect(jamo('강릉')).toBe('ㄱㅏㅇㄹㅡㅇ');
    // 한글이 아니면 그대로 둔다 — 영문 표기도 같은 자로 잰다.
    expect(jamo('gangneung')).toBe('gangneung');
    expect(jamo('제주2공항')).toBe('ㅈㅔㅈㅜ2ㄱㅗㅇㅎㅏㅇ');
  });

  it('겹자모는 더 풀지 않는다 — 된소리 흔들림이 한 자여야 한다', () => {
    expect(jamo('까')).toBe('ㄲㅏ');
    expect(jamo('과')).toBe('ㄱㅘ');
  });

  it('한계는 길이에 비례하되 비율은 조인다', () => {
    expect(jamoLimit(5)).toBe(1);
    expect(jamoLimit(6)).toBe(1);
    expect(jamoLimit(7)).toBe(2);
    expect(jamoLimit(11)).toBe(3);
  });
});

describe('v2 항공 도시 오타 — 사전 없이', () => {
  const CITIES: Named[] = [
    city('OSA', '오사카'),
    city('FUK', '후쿠오카'),
    city('SIN', '싱가포르'),
    city('VVO', '블라디보스토크'),
    city('BKI', '코타키나발루'),
    city('SEL', '서울'),
    city('GUM', '괌'),
  ];

  it('받침·모음 하나가 어긋난 표기를 받는다', () => {
    expect(find('오사까', CITIES)).toBe('OSA');
    expect(find('후쿠오까', CITIES)).toBe('FUK');
    // 음절로 재면 2 라 못 받던 것들이다. 자모로는 1 이다.
    expect(find('싱가폴', CITIES)).toBe('SIN');
    expect(find('코타키나바루', CITIES)).toBe('BKI');
    expect(find('블라디보스톡', CITIES)).toBe('VVO');
    expect(find('서올', CITIES)).toBe('SEL');
  });

  it('한 음절 이름은 교정하지 않는다', () => {
    // '괌' 은 자모 셋이라 거리 1 이면 아무 말이나 맞는다. 그래서 찾는 말로도,
    // 후보로도 보지 않는다 — 제대로 쓴 '괌' 은 교정 앞의 완전 일치가 받는다.
    expect(find('감', CITIES)).toBeNull();
    expect(find('괌', CITIES)).toBeNull();
  });

  it('멀면 받지 않는다 — 모르는 도시는 모른다고 한다', () => {
    expect(find('파리', CITIES)).toBeNull();
    expect(find('오키나와', CITIES)).toBeNull();
  });

  it('두 이름이 똑같이 가까우면 포기한다', () => {
    const pair = [city('HAN', '하노이'), city('HNL', '하와이')];
    // '하오이' 는 둘 다에서 자모 1 이다 — 찍지 않는다.
    expect(find('하오이', pair)).toBeNull();
    // '하누이' 는 하노이 쪽이 1, 하와이 쪽이 2 다. 음절로 재면 둘 다 1 이라 포기했다.
    expect(find('하누이', pair)).toBe('HAN');
    expect(find('하노이', pair)).toBe('HAN');
  });
});

describe('v2 지역 오타 — 사전 없이', () => {
  const REGIONS = [
    region(1, '대한민국', 'COUNTRY', null),
    region(2, '강원', 'STATE', 1, ['강원도']),
    region(3, '강릉', 'CITY', 2, ['강능', 'gangneung']),
    region(4, '속초', 'CITY', 2),
    region(5, '경포', 'DISTRICT', 3),
    region(6, '서귀포', 'CITY', 1),
  ];

  it('등록된 이름이 먼저다 — 교정은 그 다음', () => {
    expect(resolveRegion('강능', REGIONS)?.id).toBe(3);
    expect(resolveRegion('Gang neung', REGIONS)?.id).toBe(3);
    expect(resolveRegion('강원도', REGIONS)?.id).toBe(2);
  });

  it('행정 접미사와 한 자 오타를 받는다', () => {
    expect(resolveRegion('속초시', REGIONS)?.id).toBe(4);
    expect(resolveRegion('서귀포시', REGIONS)?.id).toBe(6);
    expect(resolveRegion('강능시', REGIONS)?.id).toBe(3);
    expect(resolveRegion('경포대', REGIONS)?.id).toBe(5);
  });

  it('다른 지명은 끌어오지 않는다', () => {
    expect(resolveRegion('부산', REGIONS)).toBeNull();
    expect(resolveRegion('', REGIONS)).toBeNull();
    expect(resolveRegion(null, REGIONS)).toBeNull();
  });

  it('같은 이름이 여러 지역에 있어도 비긴 것이 아니다 — 도시를 먼저 고른다', () => {
    const many = [
      region(10, '강남', 'DISTRICT', 1),
      region(11, '강남', 'DISTRICT', 2),
      region(12, '강남', 'CITY', 1),
    ];
    expect(resolveRegion('강남구', many)?.id).toBe(12);
  });
});
