/**
 * 도시 사전 (237개).
 *
 * ⚠️ **이 표는 지명의 정본이 아니다.** 지역의 신원은 DB `places` 행(`place_id`)이고,
 *    캐시 키도 그걸로 갈린다. 표에서 찾은 도시도 곧바로 upsert 돼 그 행을 얻는다
 *    ([places.service.ts](./places.service.ts) register). 표는 **씨앗이자 지름길**이다.
 *
 * 그래서 성격이 데이터라기보다 **모델 호출을 줄이는 캐시**에 가깝고, DB 가 아니라
 * 코드에 있다 — 요청 경로(카카오 5초 예산)에서 0ms 로 읽혀야 하고, DB 가 흔들려도
 * 지명 인식은 살아 있어야 하며, 아래 예외 목록들은 데이터가 아니라 판단이라
 * 코드 리뷰와 git blame 이 붙어야 한다.
 *
 * 읽는 곳이 둘이다. 둘 다 요청 경로이고, 둘 다 표에 걸리면 **모델을 안 부른다.**
 *
 *   1. **문장 파서** — [intent.service](../intent/intent.service.ts) `fromKeywords` 가
 *      `findCityInText` 로 발화에서 도시를 훑는다. 걸리면 의도 파싱이 0ms·0원으로 끝난다.
 *   2. **지명 정규화** — [places.service](./places.service.ts) `resolve` 4단계 중 3단계.
 *      `lookupCity` 로 전체 일치를 본다. **공항 코드(IATA)가 여기서 딸려 온다** —
 *      항공권 프롬프트의 `인천(ICN) → 오사카(KIX)` 가 이 값이고, 모델 경로로 등록된
 *      도시에는 없을 수 있다.
 *
 * 표기를 슬러그로 모아두는 것도 중요하다. "동경"·"Tokyo"·"도쿄" 가 한 행으로 안 모이면
 * 같은 도시를 물어도 캐시가 갈려 AI 검색이 새로 돈다.
 *
 * ⚠️ 허용 목록이 아니다. 여기 없는 도시는 여전히 모델이 파싱한다.
 */

export interface CityEntry {
  /** 캐시 키·DB 식별자. 영문 소문자 슬러그. */
  slug: string;
  /** 사용자에게 보여줄 표준 한국어 도시명. */
  nameKo: string;
  /** 대표 공항 IATA 3자. 공항이 없는 도시는 null (교토·강릉·인터라켄). */
  iata: string | null;
  /** nameKo 외에 인정할 표기. 정규화(공백 제거·소문자)해서 넣는다. */
  aliases: string[];
  /**
   * ISO 3166-1 alpha-2. [country-table.ts](./country-table.ts) 의 `code` 와 같은 값이다.
   *
   * 국내 판정 때문에 한국 21곳에 먼저 달았고, 관리 화면의 나라 → 도시 고르기 때문에
   * 나머지에도 다 달았다. 사전 경로로 등록할 때 `places.country_code` 에도 들어간다
   * (0006 이 그 전에 들어간 행을 채웠다).
   *
   * ⚠️ 홍콩(HK)·마카오(MO)·싱가포르(SG)는 제 코드를 쓰고, 괌·사이판·하와이는 미국(US)으로
   *    묶었다 — 관리 화면에서 "미국 → 괌" 으로 찾게 된다.
   *
   * ⚠️ 쓰는 쪽은 여전히 `=== 'KR'` 처럼 **있는 값을 확인**해야 하고, 없을 때의 동작이
   *    안전한 기본값이어야 한다 — 사전 밖의 도시는 모델이 준 값이라 비어 있을 수 있다.
   *
   * `places.country_code` 가 아니라 여기 두는 이유는 `iata` 와 같다 — 도시에 딸린
   * 사실이고 사전이 정본이며, 요청 경로에서 DB 왕복 없이 0ms 로 읽혀야 한다.
   */
  country?: string;
}

export const CITY_TABLE: CityEntry[] = [
  // ------------------------------------------------------------- 일본 36
  { slug: 'tokyo', nameKo: '도쿄', iata: 'NRT', aliases: ['토쿄', '동경'], country: 'JP' },
  { slug: 'osaka', nameKo: '오사카', iata: 'KIX', aliases: ['오오사카'], country: 'JP' },
  { slug: 'kyoto', nameKo: '교토', iata: 'KIX', aliases: ['쿄토'], country: 'JP' },
  { slug: 'fukuoka', nameKo: '후쿠오카', iata: 'FUK', aliases: ['후쿠오까'], country: 'JP' },
  { slug: 'sapporo', nameKo: '삿포로', iata: 'CTS', aliases: ['삽포로'], country: 'JP' },
  { slug: 'okinawa', nameKo: '오키나와', iata: 'OKA', aliases: ['오끼나와', '나하'], country: 'JP' },
  { slug: 'nagoya', nameKo: '나고야', iata: 'NGO', aliases: [], country: 'JP' },
  { slug: 'tokyo-disney', nameKo: '도쿄디즈니', iata: 'NRT', aliases: ['도쿄디즈니랜드', '동경디즈니'], country: 'JP' },
  { slug: 'oita', nameKo: '오이타', iata: 'OIT', aliases: [], country: 'JP' },
  { slug: 'beppu', nameKo: '벳푸', iata: 'OIT', aliases: ['벳부'], country: 'JP' },
  { slug: 'kumamoto', nameKo: '구마모토', iata: 'KMJ', aliases: ['쿠마모토'], country: 'JP' },
  { slug: 'kagoshima', nameKo: '가고시마', iata: 'KOJ', aliases: ['카고시마'], country: 'JP' },
  { slug: 'nagasaki', nameKo: '나가사키', iata: 'NGS', aliases: [], country: 'JP' },
  { slug: 'hiroshima', nameKo: '히로시마', iata: 'HIJ', aliases: [], country: 'JP' },
  { slug: 'kobe', nameKo: '고베', iata: 'UKB', aliases: ['코베'], country: 'JP' },
  { slug: 'yokohama', nameKo: '요코하마', iata: 'HND', aliases: [], country: 'JP' },
  { slug: 'chitose', nameKo: '치토세', iata: 'CTS', aliases: ['신치토세'], country: 'JP' },
  { slug: 'yufuin', nameKo: '유후인', iata: null, aliases: [], country: 'JP' },
  { slug: 'hakone', nameKo: '하코네', iata: null, aliases: [], country: 'JP' },
  { slug: 'nikko', nameKo: '닛코', iata: null, aliases: ['닛꼬'], country: 'JP' },
  { slug: 'kanazawa', nameKo: '가나자와', iata: 'KMQ', aliases: ['카나자와'], country: 'JP' },
  { slug: 'takamatsu', nameKo: '다카마쓰', iata: 'TAK', aliases: ['다카마츠'], country: 'JP' },
  { slug: 'matsuyama', nameKo: '마쓰야마', iata: 'MYJ', aliases: ['마츠야마'], country: 'JP' },
  { slug: 'shizuoka', nameKo: '시즈오카', iata: 'FSZ', aliases: [], country: 'JP' },
  { slug: 'sendai', nameKo: '센다이', iata: 'SDJ', aliases: [], country: 'JP' },
  { slug: 'aomori', nameKo: '아오모리', iata: 'AOJ', aliases: [], country: 'JP' },
  { slug: 'hakodate', nameKo: '하코다테', iata: 'HKD', aliases: [], country: 'JP' },
  { slug: 'otaru', nameKo: '오타루', iata: null, aliases: [], country: 'JP' },
  { slug: 'furano', nameKo: '후라노', iata: null, aliases: [], country: 'JP' },
  { slug: 'biei', nameKo: '비에이', iata: null, aliases: [], country: 'JP' },
  { slug: 'nara', nameKo: '나라', iata: null, aliases: [], country: 'JP' },
  { slug: 'ishigaki', nameKo: '이시가키', iata: 'ISG', aliases: ['이시가키지마'], country: 'JP' },
  { slug: 'miyakojima', nameKo: '미야코지마', iata: 'MMY', aliases: ['미야코'], country: 'JP' },
  { slug: 'kitakyushu', nameKo: '기타큐슈', iata: 'KKJ', aliases: [], country: 'JP' },
  { slug: 'shimonoseki', nameKo: '시모노세키', iata: null, aliases: [], country: 'JP' },
  { slug: 'kawaguchiko', nameKo: '가와구치코', iata: null, aliases: ['가와구치', '후지산'], country: 'JP' },
  // ------------------------------------------------------------- 한국 21
  { slug: 'seoul', nameKo: '서울', iata: 'ICN', aliases: [], country: 'KR' },
  { slug: 'busan', nameKo: '부산', iata: 'PUS', aliases: ['pusan'], country: 'KR' },
  { slug: 'jeju', nameKo: '제주', iata: 'CJU', aliases: ['제주도'], country: 'KR' },
  { slug: 'gangneung', nameKo: '강릉', iata: null, aliases: [], country: 'KR' },
  { slug: 'yeosu', nameKo: '여수', iata: 'RSU', aliases: [], country: 'KR' },
  { slug: 'incheon', nameKo: '인천', iata: 'ICN', aliases: [], country: 'KR' },
  { slug: 'daegu', nameKo: '대구', iata: 'TAE', aliases: [], country: 'KR' },
  { slug: 'gwangju', nameKo: '광주', iata: 'KWJ', aliases: [], country: 'KR' },
  { slug: 'daejeon', nameKo: '대전', iata: null, aliases: [], country: 'KR' },
  { slug: 'ulsan', nameKo: '울산', iata: 'USN', aliases: [], country: 'KR' },
  { slug: 'gyeongju', nameKo: '경주', iata: null, aliases: [], country: 'KR' },
  { slug: 'jeonju', nameKo: '전주', iata: null, aliases: [], country: 'KR' },
  { slug: 'sokcho', nameKo: '속초', iata: null, aliases: [], country: 'KR' },
  { slug: 'gapyeong', nameKo: '가평', iata: null, aliases: [], country: 'KR' },
  { slug: 'tongyeong', nameKo: '통영', iata: null, aliases: [], country: 'KR' },
  { slug: 'geoje', nameKo: '거제', iata: null, aliases: [], country: 'KR' },
  { slug: 'pohang', nameKo: '포항', iata: 'KPO', aliases: [], country: 'KR' },
  { slug: 'namhae', nameKo: '남해', iata: null, aliases: [], country: 'KR' },
  { slug: 'andong', nameKo: '안동', iata: null, aliases: [], country: 'KR' },
  { slug: 'damyang', nameKo: '담양', iata: null, aliases: [], country: 'KR' },
  { slug: 'boryeong', nameKo: '보령', iata: null, aliases: [], country: 'KR' },
  // ------------------------------------------------------------ 동남아 37
  { slug: 'bangkok', nameKo: '방콕', iata: 'BKK', aliases: [], country: 'TH' },
  { slug: 'chiang-mai', nameKo: '치앙마이', iata: 'CNX', aliases: [], country: 'TH' },
  { slug: 'phuket', nameKo: '푸껫', iata: 'HKT', aliases: ['푸켓'], country: 'TH' },
  { slug: 'pattaya', nameKo: '파타야', iata: 'UTP', aliases: [], country: 'TH' },
  { slug: 'krabi', nameKo: '크라비', iata: 'KBV', aliases: [], country: 'TH' },
  { slug: 'koh-samui', nameKo: '코사무이', iata: 'USM', aliases: ['사무이'], country: 'TH' },
  { slug: 'hua-hin', nameKo: '후아힌', iata: 'HHQ', aliases: [], country: 'TH' },
  { slug: 'danang', nameKo: '다낭', iata: 'DAD', aliases: ['다당'], country: 'VN' },
  { slug: 'nha-trang', nameKo: '나트랑', iata: 'CXR', aliases: ['냐짱'], country: 'VN' },
  { slug: 'hanoi', nameKo: '하노이', iata: 'HAN', aliases: [], country: 'VN' },
  { slug: 'ho-chi-minh', nameKo: '호치민', iata: 'SGN', aliases: ['호찌민', '사이공'], country: 'VN' },
  { slug: 'hoi-an', nameKo: '호이안', iata: 'DAD', aliases: [], country: 'VN' },
  { slug: 'ha-long', nameKo: '하롱베이', iata: null, aliases: ['하롱'], country: 'VN' },
  { slug: 'phu-quoc', nameKo: '푸꾸옥', iata: 'PQC', aliases: ['푸꾸억'], country: 'VN' },
  { slug: 'da-lat', nameKo: '달랏', iata: 'DLI', aliases: ['다랏'], country: 'VN' },
  { slug: 'sapa', nameKo: '사파', iata: null, aliases: [], country: 'VN' },
  { slug: 'siem-reap', nameKo: '시엠립', iata: 'SAI', aliases: ['씨엠립', '앙코르와트'], country: 'KH' },
  { slug: 'phnom-penh', nameKo: '프놈펜', iata: 'PNH', aliases: ['프놈뻰'], country: 'KH' },
  { slug: 'vientiane', nameKo: '비엔티안', iata: 'VTE', aliases: [], country: 'LA' },
  { slug: 'luang-prabang', nameKo: '루앙프라방', iata: 'LPQ', aliases: [], country: 'LA' },
  { slug: 'yangon', nameKo: '양곤', iata: 'RGN', aliases: [], country: 'MM' },
  { slug: 'singapore', nameKo: '싱가포르', iata: 'SIN', aliases: ['싱가폴'], country: 'SG' },
  { slug: 'kuala-lumpur', nameKo: '쿠알라룸푸르', iata: 'KUL', aliases: ['쿠알라룸프르'], country: 'MY' },
  { slug: 'kota-kinabalu', nameKo: '코타키나발루', iata: 'BKI', aliases: ['코타키나바루'], country: 'MY' },
  { slug: 'langkawi', nameKo: '랑카위', iata: 'LGK', aliases: [], country: 'MY' },
  { slug: 'penang', nameKo: '페낭', iata: 'PEN', aliases: [], country: 'MY' },
  { slug: 'johor-bahru', nameKo: '조호르바루', iata: 'JHB', aliases: [], country: 'MY' },
  { slug: 'bali', nameKo: '발리', iata: 'DPS', aliases: ['덴파사르'], country: 'ID' },
  { slug: 'jakarta', nameKo: '자카르타', iata: 'CGK', aliases: [], country: 'ID' },
  { slug: 'yogyakarta', nameKo: '족자카르타', iata: 'YIA', aliases: ['욕야카르타'], country: 'ID' },
  { slug: 'lombok', nameKo: '롬복', iata: 'LOP', aliases: [], country: 'ID' },
  { slug: 'cebu', nameKo: '세부', iata: 'CEB', aliases: [], country: 'PH' },
  { slug: 'boracay', nameKo: '보라카이', iata: 'MPH', aliases: [], country: 'PH' },
  { slug: 'manila', nameKo: '마닐라', iata: 'MNL', aliases: [], country: 'PH' },
  { slug: 'palawan', nameKo: '팔라완', iata: 'PPS', aliases: [], country: 'PH' },
  { slug: 'bohol', nameKo: '보홀', iata: 'TAG', aliases: [], country: 'PH' },
  { slug: 'clark', nameKo: '클락', iata: 'CRK', aliases: [], country: 'PH' },
  // ------------------------------------------------------------ 중화권 18
  { slug: 'hong-kong', nameKo: '홍콩', iata: 'HKG', aliases: [], country: 'HK' },
  { slug: 'macau', nameKo: '마카오', iata: 'MFM', aliases: ['macao'], country: 'MO' },
  { slug: 'taipei', nameKo: '타이베이', iata: 'TPE', aliases: ['타이페이', '대북'], country: 'TW' },
  { slug: 'kaohsiung', nameKo: '가오슝', iata: 'KHH', aliases: ['카오슝'], country: 'TW' },
  { slug: 'taichung', nameKo: '타이중', iata: 'RMQ', aliases: [], country: 'TW' },
  { slug: 'tainan', nameKo: '타이난', iata: 'TNN', aliases: [], country: 'TW' },
  { slug: 'hualien', nameKo: '화롄', iata: 'HUN', aliases: ['화련'], country: 'TW' },
  { slug: 'shanghai', nameKo: '상하이', iata: 'PVG', aliases: ['상해'], country: 'CN' },
  { slug: 'beijing', nameKo: '베이징', iata: 'PEK', aliases: ['북경'], country: 'CN' },
  { slug: 'qingdao', nameKo: '칭다오', iata: 'TAO', aliases: ['청도'], country: 'CN' },
  { slug: 'shenzhen', nameKo: '선전', iata: 'SZX', aliases: ['심천'], country: 'CN' },
  { slug: 'guangzhou', nameKo: '광저우', iata: 'CAN', aliases: ['광주시'], country: 'CN' },
  { slug: 'xian', nameKo: '시안', iata: 'XIY', aliases: [], country: 'CN' },
  { slug: 'chengdu', nameKo: '청두', iata: 'CTU', aliases: [], country: 'CN' },
  { slug: 'hangzhou', nameKo: '항저우', iata: 'HGH', aliases: ['항주'], country: 'CN' },
  { slug: 'nanjing', nameKo: '난징', iata: 'NKG', aliases: ['남경'], country: 'CN' },
  { slug: 'chongqing', nameKo: '충칭', iata: 'CKG', aliases: [], country: 'CN' },
  { slug: 'harbin', nameKo: '하얼빈', iata: 'HRB', aliases: [], country: 'CN' },
  // ------------------------------------------------------------- 유럽 63
  { slug: 'paris', nameKo: '파리', iata: 'CDG', aliases: [], country: 'FR' },
  { slug: 'nice', nameKo: '니스', iata: 'NCE', aliases: [], country: 'FR' },
  { slug: 'lyon', nameKo: '리옹', iata: 'LYS', aliases: [], country: 'FR' },
  { slug: 'marseille', nameKo: '마르세유', iata: 'MRS', aliases: [], country: 'FR' },
  { slug: 'bordeaux', nameKo: '보르도', iata: 'BOD', aliases: [], country: 'FR' },
  { slug: 'strasbourg', nameKo: '스트라스부르', iata: 'SXB', aliases: [], country: 'FR' },
  { slug: 'london', nameKo: '런던', iata: 'LHR', aliases: [], country: 'GB' },
  { slug: 'manchester', nameKo: '맨체스터', iata: 'MAN', aliases: [], country: 'GB' },
  { slug: 'edinburgh', nameKo: '에든버러', iata: 'EDI', aliases: ['에딘버러'], country: 'GB' },
  { slug: 'dublin', nameKo: '더블린', iata: 'DUB', aliases: [], country: 'IE' },
  { slug: 'rome', nameKo: '로마', iata: 'FCO', aliases: ['roma'], country: 'IT' },
  { slug: 'naples', nameKo: '나폴리', iata: 'NAP', aliases: [], country: 'IT' },
  { slug: 'sicily', nameKo: '시칠리아', iata: 'CTA', aliases: ['시실리'], country: 'IT' },
  { slug: 'pisa', nameKo: '피사', iata: 'PSA', aliases: [], country: 'IT' },
  { slug: 'bologna', nameKo: '볼로냐', iata: 'BLQ', aliases: [], country: 'IT' },
  { slug: 'verona', nameKo: '베로나', iata: 'VRN', aliases: [], country: 'IT' },
  { slug: 'cinque-terre', nameKo: '친퀘테레', iata: null, aliases: ['친퀘테레'], country: 'IT' },
  { slug: 'venice', nameKo: '베네치아', iata: 'VCE', aliases: ['베니스'], country: 'IT' },
  { slug: 'florence', nameKo: '피렌체', iata: 'FLR', aliases: ['플로렌스'], country: 'IT' },
  { slug: 'milan', nameKo: '밀라노', iata: 'MXP', aliases: ['밀란'], country: 'IT' },
  { slug: 'barcelona', nameKo: '바르셀로나', iata: 'BCN', aliases: [], country: 'ES' },
  { slug: 'madrid', nameKo: '마드리드', iata: 'MAD', aliases: [], country: 'ES' },
  { slug: 'seville', nameKo: '세비야', iata: 'SVQ', aliases: [], country: 'ES' },
  { slug: 'granada', nameKo: '그라나다', iata: 'GRX', aliases: [], country: 'ES' },
  { slug: 'valencia', nameKo: '발렌시아', iata: 'VLC', aliases: [], country: 'ES' },
  { slug: 'lisbon', nameKo: '리스본', iata: 'LIS', aliases: ['리스보아'], country: 'PT' },
  { slug: 'porto', nameKo: '포르투', iata: 'OPO', aliases: [], country: 'PT' },
  { slug: 'munich', nameKo: '뮌헨', iata: 'MUC', aliases: [], country: 'DE' },
  { slug: 'berlin', nameKo: '베를린', iata: 'BER', aliases: [], country: 'DE' },
  { slug: 'cologne', nameKo: '쾰른', iata: 'CGN', aliases: [], country: 'DE' },
  { slug: 'frankfurt', nameKo: '프랑크푸르트', iata: 'FRA', aliases: [], country: 'DE' },
  { slug: 'hamburg', nameKo: '함부르크', iata: 'HAM', aliases: [], country: 'DE' },
  { slug: 'dresden', nameKo: '드레스덴', iata: 'DRS', aliases: [], country: 'DE' },
  { slug: 'amsterdam', nameKo: '암스테르담', iata: 'AMS', aliases: ['암스텔담'], country: 'NL' },
  { slug: 'brussels', nameKo: '브뤼셀', iata: 'BRU', aliases: [], country: 'BE' },
  { slug: 'bruges', nameKo: '브뤼헤', iata: null, aliases: ['브뤼헤'], country: 'BE' },
  { slug: 'luxembourg', nameKo: '룩셈부르크', iata: 'LUX', aliases: [], country: 'LU' },
  { slug: 'zurich', nameKo: '취리히', iata: 'ZRH', aliases: ['쮜리히'], country: 'CH' },
  { slug: 'interlaken', nameKo: '인터라켄', iata: null, aliases: [], country: 'CH' },
  { slug: 'lucerne', nameKo: '루체른', iata: null, aliases: ['루쩨른'], country: 'CH' },
  { slug: 'geneva', nameKo: '제네바', iata: 'GVA', aliases: [], country: 'CH' },
  { slug: 'zermatt', nameKo: '체르마트', iata: null, aliases: ['마터호른'], country: 'CH' },
  { slug: 'vienna', nameKo: '빈', iata: 'VIE', aliases: ['비엔나', 'wien'], country: 'AT' },
  { slug: 'salzburg', nameKo: '잘츠부르크', iata: 'SZG', aliases: ['짤츠부르크'], country: 'AT' },
  { slug: 'hallstatt', nameKo: '할슈타트', iata: null, aliases: [], country: 'AT' },
  { slug: 'innsbruck', nameKo: '인스브루크', iata: 'INN', aliases: [], country: 'AT' },
  { slug: 'prague', nameKo: '프라하', iata: 'PRG', aliases: ['praha'], country: 'CZ' },
  { slug: 'budapest', nameKo: '부다페스트', iata: 'BUD', aliases: [], country: 'HU' },
  { slug: 'warsaw', nameKo: '바르샤바', iata: 'WAW', aliases: [], country: 'PL' },
  { slug: 'krakow', nameKo: '크라쿠프', iata: 'KRK', aliases: ['크라코프'], country: 'PL' },
  { slug: 'zagreb', nameKo: '자그레브', iata: 'ZAG', aliases: [], country: 'HR' },
  { slug: 'dubrovnik', nameKo: '두브로브니크', iata: 'DBV', aliases: [], country: 'HR' },
  { slug: 'athens', nameKo: '아테네', iata: 'ATH', aliases: [], country: 'GR' },
  { slug: 'santorini', nameKo: '산토리니', iata: 'JTR', aliases: [], country: 'GR' },
  { slug: 'mykonos', nameKo: '미코노스', iata: 'JMK', aliases: [], country: 'GR' },
  { slug: 'malta', nameKo: '몰타', iata: 'MLA', aliases: [], country: 'MT' },
  { slug: 'copenhagen', nameKo: '코펜하겐', iata: 'CPH', aliases: [], country: 'DK' },
  { slug: 'stockholm', nameKo: '스톡홀름', iata: 'ARN', aliases: [], country: 'SE' },
  { slug: 'oslo', nameKo: '오슬로', iata: 'OSL', aliases: [], country: 'NO' },
  { slug: 'helsinki', nameKo: '헬싱키', iata: 'HEL', aliases: [], country: 'FI' },
  { slug: 'reykjavik', nameKo: '레이캬비크', iata: 'KEF', aliases: ['레이캬빅'], country: 'IS' },
  { slug: 'tallinn', nameKo: '탈린', iata: 'TLL', aliases: [], country: 'EE' },
  { slug: 'moscow', nameKo: '모스크바', iata: 'SVO', aliases: [], country: 'RU' },
  // ------------------------------------------------------------- 미주 34
  { slug: 'new-york', nameKo: '뉴욕', iata: 'JFK', aliases: [], country: 'US' },
  { slug: 'washington', nameKo: '워싱턴', iata: 'IAD', aliases: [], country: 'US' },
  { slug: 'boston', nameKo: '보스턴', iata: 'BOS', aliases: ['보스톤'], country: 'US' },
  { slug: 'philadelphia', nameKo: '필라델피아', iata: 'PHL', aliases: [], country: 'US' },
  { slug: 'chicago', nameKo: '시카고', iata: 'ORD', aliases: [], country: 'US' },
  { slug: 'atlanta', nameKo: '애틀랜타', iata: 'ATL', aliases: ['애틀란타'], country: 'US' },
  { slug: 'miami', nameKo: '마이애미', iata: 'MIA', aliases: [], country: 'US' },
  { slug: 'orlando', nameKo: '올랜도', iata: 'MCO', aliases: ['올란도'], country: 'US' },
  { slug: 'new-orleans', nameKo: '뉴올리언스', iata: 'MSY', aliases: [], country: 'US' },
  { slug: 'austin', nameKo: '오스틴', iata: 'AUS', aliases: [], country: 'US' },
  { slug: 'dallas', nameKo: '댈러스', iata: 'DFW', aliases: ['달라스'], country: 'US' },
  { slug: 'houston', nameKo: '휴스턴', iata: 'IAH', aliases: [], country: 'US' },
  { slug: 'denver', nameKo: '덴버', iata: 'DEN', aliases: [], country: 'US' },
  { slug: 'las-vegas', nameKo: '라스베이거스', iata: 'LAS', aliases: ['라스베가스'], country: 'US' },
  { slug: 'los-angeles', nameKo: '로스앤젤레스', iata: 'LAX', aliases: ['로스엔젤레스', '엘에이'], country: 'US' },
  { slug: 'san-diego', nameKo: '샌디에이고', iata: 'SAN', aliases: [], country: 'US' },
  { slug: 'san-francisco', nameKo: '샌프란시스코', iata: 'SFO', aliases: ['샌프란'], country: 'US' },
  { slug: 'seattle', nameKo: '시애틀', iata: 'SEA', aliases: [], country: 'US' },
  { slug: 'portland', nameKo: '포틀랜드', iata: 'PDX', aliases: [], country: 'US' },
  { slug: 'anchorage', nameKo: '앵커리지', iata: 'ANC', aliases: [], country: 'US' },
  { slug: 'vancouver', nameKo: '밴쿠버', iata: 'YVR', aliases: ['벤쿠버'], country: 'CA' },
  { slug: 'toronto', nameKo: '토론토', iata: 'YYZ', aliases: [], country: 'CA' },
  { slug: 'montreal', nameKo: '몬트리올', iata: 'YUL', aliases: [], country: 'CA' },
  { slug: 'ottawa', nameKo: '오타와', iata: 'YOW', aliases: [], country: 'CA' },
  { slug: 'calgary', nameKo: '캘거리', iata: 'YYC', aliases: ['켈거리'], country: 'CA' },
  { slug: 'quebec', nameKo: '퀘벡', iata: 'YQB', aliases: [], country: 'CA' },
  { slug: 'mexico-city', nameKo: '멕시코시티', iata: 'MEX', aliases: [], country: 'MX' },
  { slug: 'cancun', nameKo: '칸쿤', iata: 'CUN', aliases: [], country: 'MX' },
  { slug: 'lima', nameKo: '리마', iata: 'LIM', aliases: [], country: 'PE' },
  { slug: 'cusco', nameKo: '쿠스코', iata: 'CUZ', aliases: [], country: 'PE' },
  { slug: 'buenos-aires', nameKo: '부에노스아이레스', iata: 'EZE', aliases: [], country: 'AR' },
  { slug: 'sao-paulo', nameKo: '상파울루', iata: 'GRU', aliases: ['상파울로'], country: 'BR' },
  { slug: 'rio-de-janeiro', nameKo: '리우데자네이루', iata: 'GIG', aliases: ['리우'], country: 'BR' },
  { slug: 'santiago', nameKo: '산티아고', iata: 'SCL', aliases: [], country: 'CL' },
  // -------------------------------------------------------- 대양주·태평양 14
  { slug: 'guam', nameKo: '괌', iata: 'GUM', aliases: [], country: 'US' },
  { slug: 'saipan', nameKo: '사이판', iata: 'SPN', aliases: [], country: 'US' },
  { slug: 'hawaii', nameKo: '하와이', iata: 'HNL', aliases: ['호놀룰루'], country: 'US' },
  { slug: 'sydney', nameKo: '시드니', iata: 'SYD', aliases: [], country: 'AU' },
  { slug: 'melbourne', nameKo: '멜버른', iata: 'MEL', aliases: ['멜번'], country: 'AU' },
  { slug: 'brisbane', nameKo: '브리즈번', iata: 'BNE', aliases: [], country: 'AU' },
  { slug: 'perth', nameKo: '퍼스', iata: 'PER', aliases: [], country: 'AU' },
  { slug: 'cairns', nameKo: '케언스', iata: 'CNS', aliases: [], country: 'AU' },
  { slug: 'gold-coast', nameKo: '골드코스트', iata: 'OOL', aliases: [], country: 'AU' },
  { slug: 'adelaide', nameKo: '애들레이드', iata: 'ADL', aliases: [], country: 'AU' },
  { slug: 'auckland', nameKo: '오클랜드', iata: 'AKL', aliases: [], country: 'NZ' },
  { slug: 'queenstown', nameKo: '퀸스타운', iata: 'ZQN', aliases: [], country: 'NZ' },
  { slug: 'christchurch', nameKo: '크라이스트처치', iata: 'CHC', aliases: ['크라이스트쳐치'], country: 'NZ' },
  { slug: 'wellington', nameKo: '웰링턴', iata: 'WLG', aliases: [], country: 'NZ' },
  // ----------------------------------------------------- 중동·아프리카·기타 14
  { slug: 'dubai', nameKo: '두바이', iata: 'DXB', aliases: [], country: 'AE' },
  { slug: 'abu-dhabi', nameKo: '아부다비', iata: 'AUH', aliases: [], country: 'AE' },
  { slug: 'doha', nameKo: '도하', iata: 'DOH', aliases: [], country: 'QA' },
  { slug: 'tel-aviv', nameKo: '텔아비브', iata: 'TLV', aliases: [], country: 'IL' },
  { slug: 'istanbul', nameKo: '이스탄불', iata: 'IST', aliases: [], country: 'TR' },
  { slug: 'cairo', nameKo: '카이로', iata: 'CAI', aliases: [], country: 'EG' },
  { slug: 'marrakesh', nameKo: '마라케시', iata: 'RAK', aliases: ['마라케쉬'], country: 'MA' },
  { slug: 'delhi', nameKo: '델리', iata: 'DEL', aliases: ['뉴델리'], country: 'IN' },
  { slug: 'mumbai', nameKo: '뭄바이', iata: 'BOM', aliases: [], country: 'IN' },
  { slug: 'kathmandu', nameKo: '카트만두', iata: 'KTM', aliases: [], country: 'NP' },
  { slug: 'colombo', nameKo: '콜롬보', iata: 'CMB', aliases: [], country: 'LK' },
  { slug: 'maldives', nameKo: '몰디브', iata: 'MLE', aliases: [], country: 'MV' },
  { slug: 'ulaanbaatar', nameKo: '울란바토르', iata: 'UBN', aliases: ['울란바타르'], country: 'MN' },
  { slug: 'vladivostok', nameKo: '블라디보스토크', iata: 'VVO', aliases: ['블라디'], country: 'RU' },
];

/** 별칭 → 도시. 키는 공백을 지우고 소문자로 맞춘 형태다. */
export const CITY_ALIASES: ReadonlyMap<string, CityEntry> = new Map(
  CITY_TABLE.flatMap((city) =>
    [
      city.slug,
      // 'new-york' 로는 "new york" 을 못 잡는다. 정규화가 공백만 지우기 때문이다.
      city.slug.replace(/-/g, ''),
      city.nameKo,
      ...city.aliases,
    ].map((alias) => [normalizeAlias(alias), city] as const),
  ),
);

/**
 * **도시 이름을 품고 있는 흔한 말들.** 문장 파서에서만 지운다.
 *
 * 도시 이름이 다른 단어 안에 통째로 들어앉아 있으면 최장 일치로도 못 막는다 —
 * 더 긴 별칭이 아예 없기 때문이다. 그래서 훑기 전에 이 말들을 먼저 지운다.
 *
 *   "세부 사항 알려줘"   → 세부(필리핀)
 *   "사파리 투어 있어?"  → **파리**(사파리 안에 들어 있다) · 사파
 *   "테니스 코트 있는"   → 니스
 *   "포르투갈 여행지"    → 포르투 (나라 이름이지 도시가 아니다)
 *   "제주항공 타고 오사카" → 제주 (항공사 이름이지 출발지가 아니다)
 *
 * ⚠️ **항공사 이름이 특히 위험해졌다.** 항공권 발화에서 도시가 둘이면 앞을 출발지로
 *    읽기 때문에(findCitiesInText · intent.fromKeywords), "제주항공" 을 안 지우면
 *    오사카 가는 사람이 제주 출발로 검색된다.
 *
 * **문장 파서(findCitiesInText)에만 적용된다.** 전체 일치로 보는 lookupCity 는 이미
 * 뽑힌 지명 하나를 받으므로 이런 덫에 걸릴 일이 없다.
 */
const AMBIGUOUS: RegExp[] = [
  /세부\s*(사항|내용|정보|사양|항목|조건|일정)/g,
  /사파리/g,
  /테니스/g,
  /피사체/g,
  /포르투갈/g,
  // ⚠️ "제주항공권" 은 빼지 않는다 — 그건 제주로 가는 항공권이지 항공사가 아니다.
  /제주항공(?!권)/g,
  /에어\s*(부산|서울)/g,
];

/**
 * 문장에서 긁으면 안 되는 별칭.
 *
 * 전부 도시 이름이면서 흔한 한국어이기도 하다. 문장 파서가 이걸 도시로 잡으면:
 *
 *   "빈 방 있는 호텔"      → 오스트리아 빈
 *   "어느 나라 가고 싶어"  → 일본 나라
 *   "퍼스트 클래스로"      → 호주 퍼스
 *   "사파리 투어 있어?"    → 베트남 사파
 *
 * 막는 건 문장 경로뿐이다 — lookupCity 로 "빈" 이 통째로 들어오면 그건 도시가 맞다.
 * 대체 표기(비엔나 · vienna · nara · perth · sapa)는 그대로 인정한다.
 */
const UTTERANCE_UNSAFE = new Set(['빈', '나라', '퍼스', '사파']);

/** 조사·어미. 토큰 단위 매칭에서만 떼어낸다 ("괌에서" → "괌"). */
const PARTICLES = /(에서|으로|에게|까지|부터|이랑|랑|은|는|이|가|을|를|의|도|로|에|와|과|만)$/;

/**
 * **출발을 뜻하는 꼬리.** "인천에서" · "인천공항에서" · "인천 출발".
 *
 * 공백을 지운 뒤에 보므로 도시 이름 바로 뒤에 붙는다. "공항" 을 끼워주는 이유는
 * 사전이 도시만 들고 있기 때문이다 — "인천공항에서" 의 인천은 도시가 맞다.
 */
const ORIGIN_PARTICLE = /^(?:국제공항|공항)?(?:에서|출발)/;

export function normalizeAlias(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase();
}

/**
 * 문자열 전체가 도시인가. **이미 뽑힌 지명 하나**를 표준화할 때 쓴다
 * ([places.service.ts](./places.service.ts) `resolve` · `resolveParent`).
 *
 * 부분 일치가 아니다 — "오사카 호텔" 은 여기서 null 이다. 여기 들어오는 값은 모델이나
 * 문장 파서가 이미 지명으로 골라낸 것이라 전체 일치로 보는 게 맞고, 발화에서 훑어내는
 * 일은 findCityInText 가 맡는다.
 */
export function lookupCity(text: string | null | undefined): CityEntry | null {
  if (!text) return null;
  return CITY_ALIASES.get(normalizeAlias(text)) ?? null;
}

/**
 * 국내인가. **모르면 false** — 쓰는 쪽은 모를 때 안전한 기본값을 가져야 한다
 * (지도 링크는 구글맵, 항공권 출발 공항은 인천이 그 자리다).
 *
 * **재료가 둘인데 커버리지가 엇갈려서 둘 다 본다.** 지역 등록 경로가 둘이기 때문이다 —
 * 사전 경로는 사전의 나라를, 모델 경로는 모델이 준 값을 채운다
 * ([places.service.ts](./places.service.ts)). 둘 다 비어 있을 수 있다.
 *
 *   사전(city-table)   서울·부산 등 21곳     DB 왕복 0, 판정이 매번 같다
 *   DB(country_code)   춘천·목포 등 새 도시   사전에 없는 도시를 여기가 받는다
 *
 * 사전만 보면 새로 등록된 국내 도시가 해외로 잡히고, DB 만 보면 값이 빈 옛 행이
 * 그렇게 된다. ⚠️ **둘 중 하나를 지우지 마라** — 0006 전에는 씨앗(사전)으로 들어온
 * 116행이 전부 country_code null 이었다. 0006 이 채웠지만 DB 쪽은 모델이 준 값이라
 * 비거나 틀릴 수 있다.
 *
 * DB 값은 **모델이 준 것이라 틀릴 수 있다.**
 *
 * 세부 지역("해운대 부산")은 `lookupCity` 가 전체 일치만 봐서 null 이지만,
 * 관광지 경로는 RPC 가 부모의 country_code 를 폴백으로 준다(0014).
 */
export function isKorea(
  cityName: string | null | undefined,
  countryCode: string | null | undefined,
): boolean {
  return countryCode === 'KR' || lookupCity(cityName)?.country === 'KR';
}

/**
 * 문장에 나온 도시를 **나온 순서대로 전부** 돌려준다. **가장 긴 별칭이 이긴다.**
 *
 * 짧은 별칭부터 훑으면 "도쿄디즈니" 가 "도쿄" 로 잡히고, 그러면 디즈니랜드
 * 근처를 물은 사람에게 신주쿠 호텔이 나간다. 그래서 긴 별칭부터 자리를 잡고,
 * 그 자리에 겹치는 짧은 별칭은 버린다.
 *
 * 한 글자 별칭(괌·빈)은 substring 으로 보지 않는다. "빈 방 있어?" 가 오스트리아
 * 빈이 되기 때문이다. 대신 띄어쓰기로 끊은 토큰이 정확히 그 도시일 때만 인정한다.
 *
 * ⚠️ **순서가 뜻을 가진다.** "부산 하노이 항공권" 의 앞은 출발지다
 *    ([intent.service.ts](../intent/intent.service.ts) fromKeywords). 하나만
 *    돌려주던 시절엔 더 긴 "하노이" 가 이겨 부산이 조용히 사라졌고, 부산 사람이
 *    서울 출발 항공권을 받았다.
 */
export function findCitiesInText(utterance: string): CityEntry[] {
  if (!utterance.trim()) return [];

  const cleaned = AMBIGUOUS.reduce((text, trap) => text.replace(trap, ' '), utterance);
  const compact = normalizeAlias(cleaned);
  const tokens = new Set(
    cleaned
      .split(/[\s,./]+/)
      .map((token) => normalizeAlias(token).replace(PARTICLES, ''))
      .filter(Boolean),
  );

  const hits: { at: number; alias: string; city: CityEntry }[] = [];
  for (const [alias, city] of CITY_ALIASES) {
    if (UTTERANCE_UNSAFE.has(alias)) continue;
    const at = alias.length >= 2 ? compact.indexOf(alias) : tokens.has(alias) ? compact.indexOf(alias) : -1;
    if (at < 0) continue;
    hits.push({ at, alias, city });
  }

  // 긴 별칭이 먼저 자리를 잡고, 그 자리에 겹치는 짧은 별칭은 버린다.
  hits.sort((a, b) => b.alias.length - a.alias.length || a.at - b.at);
  const taken: { from: number; to: number }[] = [];
  const found: { at: number; city: CityEntry }[] = [];
  for (const hit of hits) {
    const span = { from: hit.at, to: hit.at + hit.alias.length };
    if (taken.some((t) => span.from < t.to && t.from < span.to)) continue;
    taken.push(span);
    // 같은 도시를 두 표기로 말했으면(제주·제주도) 한 번만 센다. 자리는 앞선 쪽이다.
    const already = found.find((f) => f.city.slug === hit.city.slug);
    if (already) already.at = Math.min(already.at, hit.at);
    else found.push({ at: hit.at, city: hit.city });
  }

  return found.sort((a, b) => a.at - b.at).map((f) => f.city);
}

/**
 * 문장에 도시가 **하나뿐일 때** 그 도시. 둘 이상이면 null 이다.
 *
 * 어느 쪽이 목적지인지 사전으로는 못 가린다("서울에서 세부 가는") — 모델에 넘기는
 * 게 틀린 도시로 검색하는 것보다 낫다. 방향을 아는 자리(항공권)는 순서를 읽을 수
 * 있으므로 findCitiesInText 를 직접 쓴다.
 */
export function findCityInText(utterance: string): CityEntry | null {
  const cities = findCitiesInText(utterance);
  return cities.length === 1 ? cities[0] : null;
}

/**
 * **아는 도시 바로 뒤에 붙은 말.** "도쿄 신주쿠 호텔" 의 `신주쿠` 다. 없으면 null.
 *
 * 사전은 도시까지만 안다. 세부 지역("신주쿠"·"도톤보리"·"해운대")은 모델이
 * 등록하는데, 도시를 같이 말하면 사전이 도시를 먼저 찾아버려 **모델에 갈 기회가
 * 없었다** — 신주쿠를 물은 사람이 도쿄 호텔을 받았고, 본인은 그 사실을 모른다.
 *
 * 그래서 도시 **바로 다음 토큰**만 본다. 세부 지역을 말하는 자리가 거기이고
 * ("도쿄 신주쿠"), 그 한 칸만 보면 "도쿄 호텔 싼 곳" 같은 평범한 문장이 모델로
 * 새지 않는다. 그 토큰이 지명인지 아닌지는 부르는 쪽이 가린다
 * ([intent.service.ts](../intent/intent.service.ts) `looksLikeSubArea`).
 *
 * ⚠️ **도시가 제 토큰이어야 한다.** "도쿄신주쿠호텔" 처럼 붙여 쓰면 null 이고,
 *    그때는 예전처럼 도시로 검색한다 — 덜 찾아주는 쪽이 틀리게 찾는 것보다 낫다.
 */
export function tokenAfterCity(utterance: string, city: CityEntry): string | null {
  const cleaned = AMBIGUOUS.reduce((text, trap) => text.replace(trap, ' '), utterance);
  const tokens = cleaned.split(/[\s,./]+/).filter(Boolean);
  const aliases = new Set(
    [city.slug, city.slug.replace(/-/g, ''), city.nameKo, ...city.aliases].map(normalizeAlias),
  );

  for (let i = 0; i < tokens.length; i += 1) {
    const here = normalizeAlias(tokens[i]).replace(PARTICLES, '');
    if (!aliases.has(here)) continue;
    const next = tokens[i + 1];
    return next ? normalizeAlias(next).replace(PARTICLES, '') || null : null;
  }
  return null;
}

/**
 * **출발지로 말해진 도시.** "인천에서 오사카" 의 인천이다. 없으면 null.
 *
 * `findCitiesInText` 와 가리는 방식이 다르다. 거기서는 **순서**가 단서지만
 * ("부산 하노이 항공권"), 조사가 붙어 있으면 그게 순서보다 강하다 —
 * "오사카 갈건데 인천에서 출발" 은 앞이 목적지다. 순서로만 읽으면 이 사람은
 * 오사카에서 인천 가는 항공권을 받는다.
 *
 * 덫·한 글자 별칭 처리는 findCitiesInText 와 같은 규칙을 쓴다. 둘이 갈리면
 * "도시로는 잡히는데 출발지로는 안 잡히는" 지명이 생긴다.
 */
export function findOriginInText(utterance: string): CityEntry | null {
  if (!utterance.trim()) return null;

  const cleaned = AMBIGUOUS.reduce((text, trap) => text.replace(trap, ' '), utterance);
  const compact = normalizeAlias(cleaned);
  const tokens = new Set(
    cleaned
      .split(/[\s,./]+/)
      .map((token) => normalizeAlias(token).replace(PARTICLES, ''))
      .filter(Boolean),
  );

  let best: { at: number; alias: string; city: CityEntry } | null = null;
  for (const [alias, city] of CITY_ALIASES) {
    if (UTTERANCE_UNSAFE.has(alias)) continue;
    if (alias.length < 2 && !tokens.has(alias)) continue;

    for (let at = compact.indexOf(alias); at >= 0; at = compact.indexOf(alias, at + 1)) {
      if (!ORIGIN_PARTICLE.test(compact.slice(at + alias.length))) continue;
      // 앞선 자리가 이기고, 같은 자리면 긴 별칭이 이긴다 ("도쿄디즈니에서" → 도쿄가 아니다).
      if (!best || at < best.at || (at === best.at && alias.length > best.alias.length)) {
        best = { at, alias, city };
      }
      break;
    }
  }
  return best?.city ?? null;
}
