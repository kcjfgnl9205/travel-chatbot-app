/**
 * 환경변수.
 *
 * 파이썬판(app/core/config.py)과 **변수 이름을 그대로 맞췄다.**
 * 같은 .env 파일로 양쪽 다 돌아가야 전환 중에 헷갈리지 않는다.
 */

export interface AppConfig {
  appEnv: string;
  /**
   * 리다이렉트 링크의 뿌리. 카드 줄 링크가 전부 이걸로 만들어진다
   * (`redirectUrl`). 로컬 값을 운영에 넣으면 모든 링크가 죽는다.
   *
   * ⚠️ LOG_LEVEL 과 PORT 는 여기 없다 — 둘 다 Nest 앱을 만들기 **전에** 필요해서
   *    main.ts 가 process.env 로 직접 읽는다. 설정에 중복으로 두면 둘 중 어느 쪽이
   *    이기는지 헷갈린다.
   */
  publicBaseUrl: string;

  mysqlHost: string;
  mysqlPort: number;
  mysqlUser: string;
  mysqlPassword: string;
  mysqlDatabase: string;
  mysqlPoolSize: number;

  adpickApiBase: string;
  adpickApiKey: string;
  adpickTimeoutMs: number;
  adpickClickTimeoutMs: number;
  adpickLinkonly: boolean;
  adpickMaxConcurrency: number;
  adpickLinkTemplate: string;
  adpickLinkTtlDays: number;
  adpickSubidParam: string;

  kakaoSkillToken: string;
  kakaoCallbackTimeoutMs: number;
  kakaoBudgetMs: number;
  /** 검색 하나가 끌 수 있는 최대 시간. 넘기면 실패 카드를 보낸다. */
  searchTimeoutMs: number;
  debugToken: string;
  /**
   * 항공권 가격 수집 API(`/api/v2/flight-prices`)의 토큰. **DEBUG_TOKEN 과 따로 둔다** —
   * 이 토큰은 외부 수집 업체에 건네는 값이고, DEBUG_TOKEN 은 관리 API 전체를 여는 열쇠다.
   * 비우면 그 경로는 404 다.
   */
  flightIngestToken: string;
  /** 관리자 로그인 토큰(JWT) 서명 키. 비우면 DEBUG_TOKEN 에서 파생한다 (auth/token.ts). */
  authSecret: string;
  /** 로그인 토큰 수명 (ms). */
  authTokenTtlMs: number;

  /** 관리 화면 사진 업로드 (Cloudflare R2). 다섯 값이 다 있어야 켜진다 (common/storage/r2-storage.ts). */
  r2AccountId: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2Bucket: string;
  /** 카드에 나갈 공개 주소의 앞부분 (버킷에 붙인 도메인). */
  r2PublicBaseUrl: string;
  /** 업로드 엔드포인트. 비우면 계정 ID 로 만든다. 테스트·다른 S3 호환 저장소용. */
  r2Endpoint: string;

  openaiApiKey: string;
  openaiApiBase: string;
  openaiProject: string;
  openaiOrganization: string;
  openaiModel: string;
  openaiTimeoutMs: number;
  openaiSearchEffort: string;
  openaiRankEffort: string;
  openaiCandidateCount: number;
  openaiParseModel: string;
  openaiParseEffort: string;
  openaiParseTimeoutMs: number;

  intentCacheTtlMinutes: number;

  /** 한 번의 검색으로 저장하는 최대 건수. 5건씩 잘라 페이지로 낸다. */
  resultMaxItems: number;
  /** 실패한 검색을 기억해두는 시간. 짧게 둬야 재시도가 막히지 않는다. */
  failedTtlMinutes: number;
  /** pending 을 꽂아둔 채 죽은 검색을 다른 요청이 되찾아가기까지의 시간. */
  pendingTimeoutSeconds: number;

  hotelCacheTtlMinutes: number;

  flightCacheTtlMinutes: number;
  flightDefaultOriginName: string;
  flightDefaultOriginCode: string;

  attractionCacheTtlMinutes: number;
  attractionImages: boolean;
  attractionImageTimeoutMs: number;
  attractionBackfill: boolean;
  attractionBackfillCount: number;

  moreButtonStyle: 'block' | 'message';
  fallbackBlockId: string;

  /**
   * 예약 링크가 살아 있는지 확인하고 **죽은 줄을 버릴지.**
   *
   * 끄면 모델이 준 주소를 그대로 내보낸다 — 호스트만 맞으면 통과하므로 지어낸
   * 경로가 그대로 나간다. 켜두는 것이 기본이고, 사이트가 전부 봇을 막아
   * 멀쩡한 줄까지 사라지는 일이 생기면 그때 끈다.
   */
  hotelVerifyLinks: boolean;
  hotelLinkCheckTimeoutMs: number;
  hotelThumbnails: boolean;
  hotelThumbnailTimeoutMs: number;
  hotelThumbnailMaxBytes: number;

  /** v2 질의 재작성·분석 (docs/v2/DESIGN.md 7장). */
  v2AnalyzeModel: string;
  v2AnalyzeEffort: string;
  v2AnalyzeTimeoutMs: number;
  /** v2 관리 화면의 "태그 생성" 버튼이 쓰는 모델. */
  v2TagModel: string;
  /** v2 장소·발화 임베딩 모델. 바꾸면 모든 장소의 임베딩을 다시 만들어야 한다. */
  v2EmbeddingModel: string;
  v2EmbeddingTimeoutMs: number;
  /** 같은 사용자의 마지막 메시지에서 이만큼 지나면 새 대화(세션)로 본다. */
  v2SessionIdleMinutes: number;

  /** v2 장소 채우기 (DESIGN.md 11장). 모델이 후보를 내고 카카오 로컬이 국내를 확인한다. */
  v2FillModel: string;
  v2FillEffort: string;
  v2FillTimeoutMs: number;
  /** 지역 하나에 받을 후보 수. 모델은 확실한 곳이 적으면 이보다 적게 낸다. */
  v2FillCount: number;
  /**
   * 발화가 들어왔는데 결과가 모자라면 백그라운드로 채울지 (11장).
   *
   * ⚠️ 끄면 비어 있는 지역은 **관리 화면에서 일괄로 채울 때까지** 빈 채로 남는다.
   */
  v2FillOnDemand: boolean;
  /** 이 수보다 적게 나오면 모자란 것으로 본다. */
  v2FillMinResults: number;
  /** 이미 채운 지역을 다시 채우기까지의 날 수. */
  v2FillRedoDays: number;
  /**
   * 지역 중심에서 이보다 먼 후보는 버린다(km). **해외에서만 쓴다** — 국내는 카카오
   * 로컬의 주소로 거르므로 거리까지 볼 필요가 없다.
   */
  v2FillMaxKm: number;

  /** 카카오 로컬 REST 키. 국내 장소의 실존·주소·좌표를 여기서 확인한다. */
  kakaoLocalRestKey: string;
  kakaoLocalTimeoutMs: number;
}

function str(name: string, fallback = ''): string {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

/**
 * ⚠️ **빈 값은 "안 적은 것" 으로 본다.** `Number('')` 는 0 이고 0 은 유한한 수라,
 *    그냥 두면 `FAILED_TTL_MINUTES=` 한 줄이 기본값이 아니라 **0** 이 된다 —
 *    빈손을 아예 안 굳히거나 타임아웃을 0 으로 만드는 식으로 조용히 망가진다.
 *    .env 에서 값을 지울 때 키까지 지우는 사람은 드물다.
 */
function num(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim();
  if (!raw) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

function bool(name: string, fallback: boolean): boolean {
  const v = str(name).toLowerCase();
  if (v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v);
}

export function loadConfig(): AppConfig {
  return {
    appEnv: str('APP_ENV', 'local'),
    publicBaseUrl: str('PUBLIC_BASE_URL', 'http://localhost:8000'),

    mysqlHost: str('MYSQL_HOST'),
    mysqlPort: num('MYSQL_PORT', 3306),
    mysqlUser: str('MYSQL_USER'),
    mysqlPassword: str('MYSQL_PASSWORD'),
    mysqlDatabase: str('MYSQL_DATABASE', 'travel'),
    mysqlPoolSize: num('MYSQL_POOL_SIZE', 10),

    adpickApiBase: str('ADPICK_API_BASE', 'https://biz.adpick.co.kr'),
    adpickApiKey: str('ADPICK_API_KEY'),
    // 파이썬은 초 단위(ADPICK_TIMEOUT_SECONDS). 같은 값을 ms 로 환산해서 쓴다.
    adpickTimeoutMs: Math.round(num('ADPICK_TIMEOUT_SECONDS', 2) * 1000),
    // 클릭 경로는 사용자가 302 를 기다린다. 변환이 늦으면 원본으로 보내고,
    // 변환은 뒤에서 계속 돌아 캐시에 남는다 — 다음 클릭은 커미션 링크로 간다.
    adpickClickTimeoutMs: Math.round(num('ADPICK_CLICK_TIMEOUT_SECONDS', 1.5) * 1000),
    adpickLinkonly: bool('ADPICK_LINKONLY', true),
    adpickMaxConcurrency: num('ADPICK_MAX_CONCURRENCY', 5),
    adpickLinkTemplate: str('ADPICK_LINK_TEMPLATE'),
    adpickLinkTtlDays: num('ADPICK_LINK_TTL_DAYS', 30),
    // 애드픽 커미션 링크는 임의 파라미터를 해석하지 않는다(p_data 가 그 역할). 기본 비활성.
    adpickSubidParam: str('ADPICK_SUBID_PARAM'),

    kakaoSkillToken: str('KAKAO_SKILL_TOKEN'),
    // 카카오는 콜백을 1분 안에 받는다. 그 안에 못 보내면 사용자는 아무것도 못 받는다.
    kakaoCallbackTimeoutMs: Math.round(num('KAKAO_CALLBACK_TIMEOUT_SECONDS', 10) * 1000),
    // ⚠️ 카카오가 5초에 응답을 버리면 **말풍선 자체가 안 나간다.** 그 전에 끊고
    //    도움말 카드라도 보낸다. 0 이면 가드를 끈다 (진단용).
    kakaoBudgetMs: Math.round(num('KAKAO_RESPONSE_BUDGET_SECONDS', 3.5) * 1000),
    // ⚠️ **콜백 URL 은 발급 후 5분·1회만 유효하다.** 모델 호출마다 걸린 60초로는
    //    전체를 못 막는다 — 2단 호출 + 썸네일이면 합이 5분을 넘고, 그러면 URL 이
    //    만료돼 사용자는 "찾고 있어요" 만 보고 끝난다. 기본 4분은 그 앞에 둔 선이다.
    searchTimeoutMs: Math.round(num('SEARCH_TIMEOUT_SECONDS', 240) * 1000),
    // 진단 엔드포인트(/api/v1/debug/*) 보호. 운영에서 비워두면 그 경로는 404 다.
    debugToken: str('DEBUG_TOKEN'),
    // 외부 수집 배치에 건네는 토큰. DEBUG_TOKEN 을 주면 관리 API 가 통째로 열린다.
    flightIngestToken: str('FLIGHT_INGEST_TOKEN'),
    authSecret: str('AUTH_SECRET'),
    authTokenTtlMs: Math.round(num('AUTH_TOKEN_TTL_HOURS', 12) * 3600 * 1000),

    r2AccountId: str('R2_ACCOUNT_ID'),
    r2AccessKeyId: str('R2_ACCESS_KEY_ID'),
    r2SecretAccessKey: str('R2_SECRET_ACCESS_KEY'),
    r2Bucket: str('R2_BUCKET'),
    r2PublicBaseUrl: str('R2_PUBLIC_BASE_URL'),
    r2Endpoint: str('R2_ENDPOINT'),

    openaiApiKey: str('OPENAI_API_KEY'),
    openaiApiBase: str('OPENAI_API_BASE', 'https://api.openai.com/v1'),
    // 레거시 sk- 키는 조직의 **기본 프로젝트**로 붙는다. 다른 프로젝트에서 모델을
    // 허용해뒀다면 그 설정이 안 먹는다. 이 값을 채우면 그 프로젝트로 붙는다.
    // sk-proj- 키는 프로젝트가 키에 박혀 있으므로 비워두면 된다.
    openaiProject: str('OPENAI_PROJECT'),
    openaiOrganization: str('OPENAI_ORGANIZATION'),
    // ⚠️ **gpt-5-mini · gpt-5-nano 는 2026-12-11 에 내려간다.** 공식 후속은 각각
    //    gpt-5.6-terra · gpt-5.6-luna 다.
    //
    // 검색에도 terra 가 아니라 luna 를 기본값으로 둔 것은 실측 때문이다 (오사카 호텔,
    // 2026-11-04). gpt-5-mini 는 "예약 링크는 네 곳 중 하나" 를 못 지켜 **후보 30개가
    // 전부 걸러졌고**(usable=0 → 카드 0줄), luna 는 32개 중 32개가 통과했다.
    // terra 보다 입력 10배·출력 10배 싸다.
    openaiModel: str('OPENAI_MODEL', 'gpt-5.6-luna'),
    // 웹 검색이 붙은 호출은 느리다. 5초 예산은 캐시가 지키고, 여긴 넉넉히 준다.
    openaiTimeoutMs: Math.round(num('OPENAI_TIMEOUT_SECONDS', 60) * 1000),
    // GPT-5.6 계열의 reasoning.effort: none | low | medium | high | xhigh | max (기본 medium).
    // ⚠️ **gpt-5 계열의 `minimal` 은 5.6 에 없는 값이다.** 모델 이름만 바꾸고 이 값을
    //    두면 매 호출이 400 으로 떨어지는데, 발화 해석은 사전이 흔한 문장을 0ms 로
    //    처리해서 **평범한 질문은 멀쩡해 보인다** — 모르는 도시에서만 되묻기가 된다.
    // 올릴수록 결과가 좋아지지만 콜백 1분 예산을 잡아먹는다.
    openaiSearchEffort: str('OPENAI_SEARCH_EFFORT', 'low'),
    openaiRankEffort: str('OPENAI_RANK_EFFORT', 'low'),
    // ⚠️ RESULT_MAX_ITEMS(20)보다 넉넉히 커야 2차 호출이 "고르는" 일을 한다.
    //    같거나 작으면 후보를 전부 쓰게 되어 선별이 사실상 안 돈다 (부팅 때 경고).
    openaiCandidateCount: num('OPENAI_CANDIDATE_COUNT', 30),
    // 발화 파싱은 카카오 5초 예산 안에서 돈다. 생각을 시키면 안 된다.
    //
    // 검색용 모델과 분리한 이유: 검색은 품질이 중요하고 콜백 예산(1분)을 쓰지만,
    // 파싱은 "도시 이름 하나 뽑기"라 작은 모델로 충분하고 **속도가 곧 품질**이다.
    openaiParseModel: str('OPENAI_PARSE_MODEL', 'gpt-5.6-luna'),
    openaiParseEffort: str('OPENAI_PARSE_EFFORT', 'none'),
    // 2.5초는 너무 빡빡했다 — 실제 gpt-5 계열은 이 정도로는 못 끝낸다.
    // 넘기면 되묻기로 떨어지므로, 5초 예산이 허락하는 만큼은 기다려준다.
    openaiParseTimeoutMs: Math.round(num('OPENAI_PARSE_TIMEOUT_SECONDS', 4) * 1000),
    // ⚠️ NLU_ALIAS_TTL_MINUTES 는 없앴다. 지역 별칭("동경"→도쿄)은 시간이 지나도
    //    변하지 않는 사실이라 만료시킬 이유가 없고(PlacesService 참고), 문장 해석
    //    캐시는 INTENT_CACHE_TTL_MINUTES 가 맡는다. 읽지 않는 knob 을 남겨두면
    //    사람이 그걸 돌려보며 원인을 찾는다.
    // 단톡방은 같은 문장이 반복된다. 일주일이면 유행하는 질문 하나를 한 번만 산다.
    intentCacheTtlMinutes: num('INTENT_CACHE_TTL_MINUTES', 10080),

    // 20건을 한 행에 저장하고 5건씩 4페이지로 낸다.
    // ⚠️ 올릴수록 AI 가 뒤쪽 항목을 지어낼 여지가 커진다. 품질이 떨어지면 내려라.
    resultMaxItems: num('RESULT_MAX_ITEMS', 20),
    // 실패를 오래 기억하면 일시적 장애가 그 시간만큼 굳는다.
    failedTtlMinutes: num('FAILED_TTL_MINUTES', 3),
    // 검색은 보통 7~30초다. 그보다 넉넉히 잡되, 프로세스가 죽어 pending 이 남았을 때
    // 다음 사람이 영영 못 물어보는 일은 없어야 한다.
    pendingTimeoutSeconds: num('PENDING_TIMEOUT_SECONDS', 120),

    // 예약 페이지에서 대표 이미지를 긁어온다. 모델은 이미지 주소를 모른다(웹 검색은
    // 텍스트만 준다) — 그래서 시키면 지어낸다. 페이지에서 직접 읽는 게 유일한 정답이다.
    hotelVerifyLinks: bool('HOTEL_VERIFY_LINKS', true),
    // 백그라운드 검색에서만 돈다(카카오 5초 예산 밖). 줄마다 한 번씩이라 짧게 끊는다.
    hotelLinkCheckTimeoutMs: Math.round(num('HOTEL_LINK_CHECK_TIMEOUT_SECONDS', 3) * 1000),
    hotelThumbnails: bool('HOTEL_THUMBNAILS', true),
    hotelThumbnailTimeoutMs: Math.round(num('HOTEL_THUMBNAIL_TIMEOUT_SECONDS', 4) * 1000),
    // 예약 페이지는 200~400KB 다. 이미지 주소는 앞쪽에 있으므로 다 읽을 이유가 없다.
    hotelThumbnailMaxBytes: num('HOTEL_THUMBNAIL_MAX_KB', 512) * 1024,

    // ⚠️ HOTEL_PROVIDER / FLIGHT_PROVIDER / ATTRACTION_PROVIDER 는 없앴다.
    //    provider 는 모듈이 DI 로 꽂는다(지금은 openai 하나뿐). 설정으로 읽는 척만
    //    하고 있어서 .env 에 static 이라고 적어두면 OpenAI 를 부르면서 static 이라고
    //    보고했다. 소스를 바꾸려면 모듈을 고쳐야 하고, 실제 값은 /health 가 찍는다.
    // 호텔 요금은 하루 사이에도 바뀐다. 하루가 그 변동과 AI 호출 비용의 타협점이다.
    hotelCacheTtlMinutes: num('HOTEL_CACHE_TTL_MINUTES', 1440),

    // 운임은 하루에도 몇 번 바뀐다. 그래도 캐시를 끄지는 않는다 —
    // 그러면 같은 노선을 물을 때마다 웹 검색 요금이 그대로 나간다.
    flightCacheTtlMinutes: num('FLIGHT_CACHE_TTL_MINUTES', 360),
    // "오사카 항공권" 처럼 출발지를 안 말하는 게 보통이다. 되묻는 대신 여기서 출발한다고
    // 보고, 카드 아래 안내에 '서울 출발' 을 적어 사용자가 바로 고쳐 말할 수 있게 한다.
    flightDefaultOriginName: str('FLIGHT_DEFAULT_ORIGIN_NAME', '서울'),
    flightDefaultOriginCode: str('FLIGHT_DEFAULT_ORIGIN_CODE', 'ICN'),

    // ⚠️ **관광지는 캐시를 읽지 않는다** (0009). 질문마다 DB 를 보고, 이 값은
    //    저장된 행의 수명일 뿐이다 — "더 보기" 가 그 행에서 다음 페이지를 자르므로
    //    한 사람이 카드를 보고 페이지를 넘기는 동안만 살아 있으면 된다.
    attractionCacheTtlMinutes: num('ATTRACTION_CACHE_TTL_MINUTES', 60),
    // 아무도 안 넣은 도시를 모델이 채울지. 끄면 그 도시는 빈손으로 남는다.
    // ⚠️ 모델은 폐관한 곳을 그럴듯하게 섞는다. 채워진 행은 source='ai' 로 표시되니
    //    가끔 훑어보는 것을 전제로 켠다.
    // 사진을 위키미디어에서 자동으로 찾을지. 끄면 사진은 관리 화면에서만 들어간다.
    // ⚠️ 모델에게는 사진 주소를 묻지 않는다 — 지어내기 때문이다.
    attractionImages: bool('ATTRACTION_IMAGES', true),
    // 한 도시의 여러 곳을 동시에 찾는다. 하나가 늘어지면 전체가 그만큼 늦는다.
    attractionImageTimeoutMs: Math.round(num('ATTRACTION_IMAGE_TIMEOUT_SECONDS', 3) * 1000),
    attractionBackfill: bool('ATTRACTION_BACKFILL', true),
    // 한 도시에 몇 곳을 채울지. RESULT_MAX_ITEMS(20)에 맞춘다 — 더 받아봐야
    // 저장은 되지만 카드로는 안 나가고, 모델이 억지로 채우면서 품질만 떨어진다.
    attractionBackfillCount: num('ATTRACTION_BACKFILL_COUNT', 20),

    // "더 보기" 버튼 방식. block 이면 clientExtra 로 cache_key·offset 을 실어 보낼 수
    // 있어 서버가 상태를 안 들고도 4페이지까지 간다.
    // ⚠️ 그룹챗방에서 action:'block' 이 되는지 확인되지 않았다. itemCard 처럼 안 되면
    //    message 로 내리면 된다 — 그 경우 발화자별 커서를 서버가 짧게 기억한다.
    moreButtonStyle: str('MORE_BUTTON_STYLE', 'block') === 'message' ? 'message' : 'block',
    // 폴백 블록 ID. 시나리오 블록을 전부 지웠으므로 더보기 버튼이 부를 블록은
    // 폴백 하나뿐이다.
    //
    // ⚠️ 비워두면 **요청이 알려준 블록 ID**를 쓴다 (userRequest.block.id). 라우터로
    //    들어온 요청은 곧 폴백 블록이 부른 요청이므로 그게 정답이고, 블록을 다시
    //    만들어 ID 가 바뀌어도 저절로 따라간다. 설정은 그걸 덮어쓰고 싶을 때만 쓴다.
    fallbackBlockId: str('KAKAO_BLOCK_ID_FALLBACK'),

    // ---------------------------------------------------------------- v2
    // 질의 분석은 콜백(1분) 안에서 돈다. 콜백이 꺼진 블록이면 5초 안에서 돌아야 해서
    // 기본값을 짧게 둔다 — 넘기면 한 번 더 시도하고, 그래도 안 되면 되묻기로 떨어진다.
    v2AnalyzeModel: str('V2_ANALYZE_MODEL', 'gpt-5.6-luna'),
    v2AnalyzeEffort: str('V2_ANALYZE_EFFORT', 'none'),
    v2AnalyzeTimeoutMs: Math.round(num('V2_ANALYZE_TIMEOUT_SECONDS', 8) * 1000),
    // 관리 화면 버튼으로만 돈다. 사용자를 기다리게 하지 않으므로 품질 쪽 모델을 쓴다.
    v2TagModel: str('V2_TAG_MODEL', 'gpt-5.6-terra'),
    // ⚠️ 발화와 장소가 **같은 모델**이어야 비교가 된다. 바꾸는 순서는 DESIGN.md 15장.
    v2EmbeddingModel: str('V2_EMBEDDING_MODEL', 'text-embedding-3-small'),
    v2EmbeddingTimeoutMs: Math.round(num('V2_EMBEDDING_TIMEOUT_SECONDS', 3) * 1000),
    v2SessionIdleMinutes: num('V2_SESSION_IDLE_MINUTES', 30),

    // 장소 채우기. 사용자를 기다리게 하지 않으므로(관리 버튼·백그라운드) 품질 쪽 모델을 쓴다.
    v2FillModel: str('V2_FILL_MODEL', 'gpt-5.6-terra'),
    v2FillEffort: str('V2_FILL_EFFORT', 'low'),
    v2FillTimeoutMs: Math.round(num('V2_FILL_TIMEOUT_SECONDS', 90) * 1000),
    v2FillCount: num('V2_FILL_COUNT', 12),
    v2FillOnDemand: bool('V2_FILL_ON_DEMAND', true),
    v2FillMinResults: num('V2_FILL_MIN_RESULTS', 5),
    v2FillRedoDays: num('V2_FILL_REDO_DAYS', 7),
    v2FillMaxKm: num('V2_FILL_MAX_KM', 80),

    kakaoLocalRestKey: str('KAKAO_LOCAL_REST_KEY'),
    kakaoLocalTimeoutMs: Math.round(num('KAKAO_LOCAL_TIMEOUT_SECONDS', 4) * 1000),
  };
}

/** @deprecated database.config 의 isDatabaseEnabled 와 같다. 호출부 호환용. */
export { isDatabaseEnabled as dbEnabled } from './database.config';

export const adpickApiEnabled = (c: AppConfig): boolean =>
  Boolean(c.adpickApiKey && c.adpickApiBase);

/** 키가 없으면 AI provider 는 검색을 시도하지 않고 빈 결과를 준다. */
export const openaiEnabled = (c: AppConfig): boolean =>
  Boolean(c.openaiApiKey && c.openaiApiBase && c.openaiModel);

/**
 * 카카오 로컬(국내 장소 검색)을 쓸 수 있는가.
 *
 * 없으면 **국내 지역은 채우지 않는다.** 모델이 준 좌표로 국내 장소를 넣으면 카카오맵
 * 링크가 엉뚱한 곳에 핀을 꽂는데(좌표로 여는 링크다), 사용자는 현장에서야 그걸 안다.
 */
export const kakaoLocalEnabled = (c: AppConfig): boolean => Boolean(c.kakaoLocalRestKey);

export const redirectUrl = (c: AppConfig, clickId: string): string =>
  `${c.publicBaseUrl.replace(/\/+$/, '')}/r/${clickId}`;

/**
 * 관광지 줄 링크. **노출마다 발급하는 clickId 가 아니라 관광지 자체의 id 다.**
 *
 * 호텔·항공권의 `/r/{clickId}` 는 그 한 번의 노출을 가리킨다 — clickId 가 애드픽
 * subid 로 링크에 박혀서 노출마다 달라야 성과 조인이 되기 때문이다. 관광지는 변환이
 * 없어서 subid 를 안 붙이고, 목적지도 이름+도시로 정해지는 값이라 노출을 구별할
 * 이유가 없다. 그래서 **주소가 고정이고, 단톡방에 오래 남은 카드의 링크도 안 죽는다.**
 */
export const attractionRedirectUrl = (c: AppConfig, attractionId: number): string =>
  `${c.publicBaseUrl.replace(/\/+$/, '')}/a/${attractionId}`;

/** v2 링크. `/r/{clickId}`(v1)와 테이블이 달라서 경로도 따로 둔다. */
export const v2RedirectUrl = (c: AppConfig, clickId: string): string =>
  `${c.publicBaseUrl.replace(/\/+$/, '')}/v2/r/${clickId}`;

export const CONFIG = 'APP_CONFIG';
