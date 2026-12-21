# DB 테이블 정리

지금 운영 DB(OCI MySQL HeatWave)에 있는 테이블 **14개**가 각각 무엇을 담는지 정리한 문서다.
스키마 원본은 [`db/mysql/`](../db/mysql/)의 마이그레이션 파일이고, 배포 때 자동으로 적용된다.

> [DB.md](DB.md)는 노출·클릭 추적의 설계 이유를 길게 설명한 문서다. Supabase 시절에 쓰여서
> 경로·함수 이름이 지금과 다른 곳이 있다. **지금 어떤 테이블이 있고 무엇이 들었는지는 이 문서가 기준이다.**

## 모든 테이블에 공통인 규칙

- **시간은 전부 UTC**이고 `DATETIME(3)`(밀리초까지)이다. 서울 시간으로 보려면 +9시간.
  예외는 `attraction_daily.day`로, 이 칸만 **서울 날짜**다.
- **글자를 그대로 비교한다**(콜레이션 `utf8mb4_0900_bin`). `OSAKA`와 `osaka`는 다른 값이다.
- **UUID는 앱이 만든다**(`char(36)`). 지역·관광지만 숫자 id(`bigint` 자동 증가)다.
- `rank`는 MySQL 예약어라 쿼리에서 `` `rank` ``처럼 백틱으로 감싼다.

---

## 1. 한눈에

| 묶음 | 테이블 | 무엇 | 언제 쌓이나 | 초기화(`POST /admin/reset`) |
|---|---|---|---|---|
| **사용자·발화** | `users` | 카카오 사용자 | 처음 말을 건 사람마다 1행 | 비움 |
| | `messages` | 사용자가 한 말 | 발화마다 1행 | 비움 |
| **추천·클릭** | `recommendations` | 나간 추천 카드 | 카드 1장마다 1행 | 비움 |
| | `recommendation_items` | 카드의 줄 (호텔·항공권) | 카드 줄마다 1행 | 비움 |
| | `affiliate_links` | 애드픽 커미션 링크 | 처음 보는 원본 주소마다 1행 | 비움 |
| **지역** | `places` | 나라·도시·세부 지역 | 처음 나온 지역마다 1행 | **남김** |
| | `place_aliases` | 지역 별칭 → 지역 | 처음 나온 표기마다 1행 | **남김** |
| **캐시** | `search_results` | 검색 결과 저장 | 검색 종류·지역마다 1행 | 비움 |
| | `intent_cache` | 발화 해석 결과 | 처음 보는 문장마다 1행 | 비움 |
| **관광지** | `attractions` | 관광지 목록 + 누적 노출·클릭 | 관리 화면·AI 자동 채우기 | **남김** |
| | `attraction_daily` | 관광지 하루 단위 노출·클릭 | 관광지·날짜마다 1행 | 비움 |
| **관리** | `accounts` | 관리 화면 로그인 계정 | 가입마다 1행 | **남김** |
| | `bot_messages` | 관리 화면에서 고친 봇 문구 | 문구를 고칠 때마다 (문구당 1행) | **남김** |
| | `schema_migrations` | 적용된 마이그레이션 기록 | 마이그레이션 파일마다 1행 | **남김** |

"남김"으로 표시한 테이블은 사람이 넣은 데이터이거나 다시 만들기 비싼 데이터라 초기화 API가 건드리지 않는다.

## 2. 관계

```mermaid
erDiagram
    users ||--o{ messages : "말했다"
    users ||--o{ recommendations : "받았다"
    messages ||--o{ recommendations : "에 대한 응답"
    recommendations ||--o{ recommendation_items : "카드의 줄"
    affiliate_links ||--o{ recommendation_items : "커미션 링크"
    places ||--o{ places : "부모 (도톤보리 → 오사카)"
    places ||--o{ place_aliases : "별칭"
    places ||--o{ search_results : "검색 대상"
    places ||--o{ attractions : "도시의 관광지"
    attractions ||--o{ attraction_daily : "날짜별 합계"
```

**한 번의 검색이 남기는 흔적:** 발화 1건 → `messages` 1행 → `recommendations` 1행 →
(호텔·항공권이면) `recommendation_items` N행. 클릭하면 그 줄의 `click_count`가 1 오른다.
관광지는 줄을 남기지 않고 `attractions`의 카운터와 `attraction_daily`가 오른다.

`accounts`·`bot_messages`·`intent_cache`·`schema_migrations`는 다른 테이블과 연결되지 않는다.

---

## 3. 테이블별

### `users` — 카카오 사용자

카카오 채널에 말을 건 사람 한 명이 1행이다. 이름·전화번호 같은 개인정보는 없고, 카카오가 주는
**채널별 익명 키**만 있다.

| 칸 | 뜻 |
|---|---|
| `id` | UUID. 다른 테이블이 이 값으로 사람을 가리킨다 |
| `kakao_user_key` | 카카오 `botUserKey`. 유일하다 |
| `first_seen_at` | 처음 본 시각 |
| `last_seen_at` | 마지막으로 말을 건 시각. 메시지가 기록될 때마다 갱신한다 |
| `message_count` | 보낸 메시지 수 = 그 사람의 `messages` 줄 수. 메시지가 기록될 때마다 1 오른다. 0007 이전 값은 그때 남아 있던 `messages`로 다시 셌다 — 그 전에 비운 발화는 빠져 있다 |

### `messages` — 사용자가 한 말

카톡 발화 하나가 1행이다. 관리 화면의 "언제 누가 무슨 말을 했나"가 여기서 나온다.

| 칸 | 뜻 |
|---|---|
| `user_id` | 누가 → `users.id` |
| `domain` | `hotel` · `flight` · `attraction` · `none`(검색이 아닌 응답) |
| `utterance` | 사용자가 친 문장 그대로 |
| `parsed_city` | 알아낸 지역의 슬러그 (`osaka`) |
| `outcome` | 어떤 응답을 했나: `search` 검색 · `more` 더보기 · `fix_dates` 날짜 되묻기 · `route_problem` 노선 없음 · `ask_place` 지역 되묻기 · `ask_city` 도시 되묻기 · `usage_guide` 사용 안내 · `not_understood` 못 알아들음. **NULL은 0002 이전 행이고 `search`로 센다** |
| `params` · `raw_payload` | 해석 결과 · 카카오가 보낸 요청 원문(JSON) |
| `block_name` | 오픈빌더 블록 이름 |

### `recommendations` — 나간 추천 카드

사용자에게 나간 카드(검색 결과 한 묶음) 1장이 1행이다.

| 칸 | 뜻 |
|---|---|
| `user_id` · `message_id` | 누구에게, 어느 발화에 대한 응답인가 |
| `domain` · `city_slug` | 무엇을, 어느 지역으로 |
| `provider` | 결과를 만든 쪽 (`openai` · `db` · `link` …) |
| `item_count` | 카드의 줄 수. 0이면 빈손이었다 |
| `cache_hit` | 저장된 결과로 바로 나갔나 |
| `latency_ms` | 걸린 시간 |

### `recommendation_items` — 카드의 줄 (호텔·항공권)

카드에 나간 **줄 하나가 1행**이다. 노출과 클릭이 같은 행에 있어서 클릭률이 조인 없이 나온다.
**관광지는 여기 쌓지 않는다**(아래 `attractions` 참고).

| 칸 | 뜻 |
|---|---|
| `recommendation_id` | 어느 카드의 줄인가. 카드가 지워지면 같이 지워진다 |
| `position` | 카드에서 몇 번째 줄인가 (0부터) |
| `click_id` | 링크에 박힌 키. 사용자가 누르면 `/r/{click_id}`로 들어온다 |
| `item_name` · `price` · `image_url` | 그때 사용자가 본 이름·가격·사진 |
| `source_url` · `target_url` | 원본 주소(아고다 등) · 실제로 보낸 주소 |
| `affiliate_link_id` | 커미션 링크 → `affiliate_links.id` |
| `click_count` · `first_clicked_at` · `last_clicked_at` | 클릭 수와 처음·마지막 클릭 시각 |

클릭 하나하나의 시각은 남지 않는다. 처음과 마지막 시각만 있다.

### `affiliate_links` — 애드픽 커미션 링크

원본 주소(아고다 호텔 페이지 등)를 애드픽이 바꿔 준 **커미션 링크의 캐시**다. 애드픽 API가 분당
60회로 제한돼서 한 번 바꾼 링크는 다시 쓴다.

| 칸 | 뜻 |
|---|---|
| `partner` · `source_url` | 어느 제휴사의, 어떤 원본 주소. 둘이 합쳐 유일하다 |
| `affiliate_url` | 바뀐 커미션 링크 |
| `status` | 변환 결과. `ok`이고 만료 전인 것만 다시 쓴다 |
| `merchant_name` · `commission_per` | 판매처 이름 · 수수료율 |
| `expires_at` | 언제까지 다시 쓸 수 있나 |
| `raw_response` · `error` | 애드픽 응답 원문 · 실패 사유 |

### `places` — 지역 (나라·도시·세부 지역)

나라·도시·세부 지역이 전부 여기 있다. **미리 채우지 않고 쓰면서 자란다.** 처음 나온 지명은 도시
사전(`city-table.ts`)이나 AI가 판정해서 등록한다. 관리 화면 "도시 관리"(`/api/v1/admin/places`)가
이 테이블을 보여준다.

| 칸 | 뜻 |
|---|---|
| `id` | 숫자 id. 관광지·검색 결과가 이 값으로 지역을 가리킨다 |
| `canonical_name` | 표준 한국어 이름 (`오사카`) |
| `slug` | 영문 식별자 (`osaka`). `slug` + `kind`가 유일하다 |
| `kind` | `country` 나라 · `city` 도시 · `area` 세부 지역 · `landmark` |
| `country_code` | 나라 코드 (`JP`). 비어 있으면 "나라 미상". **관리 화면에서 고친 값은 다시 등록돼도 지워지지 않는다** |
| `iata` | 대표 공항 코드 (`KIX`). 공항이 없는 곳은 비어 있다 |
| `parent_id` | 세부 지역의 부모 도시 (도톤보리 → 오사카), 도시의 부모 나라 |
| `rank` · `blurb` | 나라 안에서의 인기 순서 · 한 줄 소개 (도시 고르기 카드용) |

### `place_aliases` — 지역 별칭

"오사카", "osaka", "오오사카"를 같은 지역 하나로 모은다. **같은 도시가 표기만 다르게 들어와도
검색 결과 캐시를 같이 쓰게 해주는 테이블**이다.

| 칸 | 뜻 |
|---|---|
| `alias` | 정리한 표기(공백 제거·소문자). 유일하다 |
| `place_id` | 어느 지역인가 → `places.id` |

### `search_results` — 검색 결과 저장

검색 결과(최대 20건)를 저장해 두고 같은 검색에 다시 쓴다. "더 보기"도 여기서 다음 페이지를 자른다.

| 칸 | 뜻 |
|---|---|
| `cache_key` | 무엇을 찾았나. 호텔·관광지는 `hotel:{지역id}`, 항공권은 `flight:{출발}>{도착}:{rt\|ow}` |
| `kind` | `hotel` · `flight` · `attraction` |
| `status` | `pending` 찾는 중 · `ready` 다 찾음 · `failed` 실패. 두 사람이 동시에 같은 걸 찾으면 먼저 `pending`을 꽂은 쪽만 찾고 다른 쪽은 기다린다 |
| `items` · `item_count` · `meta` | 결과 목록(JSON) · 건수 · 카드 머리글용 정보 |
| `expires_at` | 언제까지 다시 쓰나. 기본값은 호텔 24시간, 항공권 6시간, 관광지 1시간 |

만료된 행은 지워지지 않는다. 같은 검색이 다시 오면 그 행을 새 결과로 덮어쓴다.
그래서 행 수는 "검색된 적 있는 종류·지역 조합" 수를 넘지 않는다.

### `intent_cache` — 발화 해석 캐시

같은 문장을 AI에게 다시 묻지 않으려고 해석 결과를 저장한다(기본 7일).

| 칸 | 뜻 |
|---|---|
| `utterance_hash` | 문장의 해시 |
| `result` | 해석 결과(JSON): 무엇을, 어디서, 언제 |
| `expires_at` | 만료 시각 |

### `attractions` — 관광지

도시별 관광지 목록이다. 관리 화면에서 사람이 넣거나, 아무도 안 넣은 도시는 AI가 초안을 채운다.
노출·클릭 수도 이 행에 있다.

| 칸 | 뜻 |
|---|---|
| `city_id` | 어느 지역의 관광지인가 → `places.id`. 지역이 지워지면 같이 지워진다 |
| `name` | 카드 제목. 같은 지역에 같은 이름은 두 번 못 넣는다 |
| `name_en` | 영문 이름. 카드에는 안 나가고 사진을 찾을 때만 쓴다 |
| `area` | 카드 설명 한 줄 (도시 안의 위치) |
| `image_url` · `image_source` | 사진 주소 · 위키미디어에서 찾았으면 그 문서 주소(저작자 표시 단서) |
| `rank` | 카드 노출 순서 (0이 첫째) |
| `source` | `manual` 사람이 넣음 · `ai` 모델이 채움(검수 대상) |
| `impression_count` · `click_count` | **등록 이후 누적** 노출·클릭 수 |
| `first_clicked_at` · `last_clicked_at` | 처음·마지막 클릭 시각 |

### `attraction_daily` — 관광지 하루 단위 노출·클릭

관광지 × **서울 날짜**마다 1행이다. 관리 화면의 "기간별 많이 눌린 곳"이 여기서 나온다(0005부터).
같은 날 또 노출되면 새 행이 생기지 않고 그 행의 숫자가 오른다.

| 칸 | 뜻 |
|---|---|
| `attraction_id` · `day` | 어느 관광지의 어느 날(서울 날짜). 둘이 합쳐 유일하다 |
| `impressions` · `clicks` | 그날의 노출·클릭 수. 클릭은 **누른 날**로 센다 |

0005를 적용한 날부터 쌓인다. 그 전의 합은 `attractions`의 누적값에만 있다.
관광지를 지우면 이 행들도 같이 지워진다.

### `accounts` — 관리 화면 계정

관리 화면에 로그인하는 **사람**의 계정이다. 카카오 사용자(`users`)와는 별개다.

| 칸 | 뜻 |
|---|---|
| `email` | 로그인 이메일 (소문자로 저장). 유일하다 |
| `password_hash` | scrypt로 만든 비밀번호 해시. 비밀번호 원문은 저장하지 않는다 |
| `role` | `user` 가입만 함 · `admin` 관리 API 사용 가능. **API로는 못 바꾸고 DB에서 직접 바꾼다** |
| `last_login_at` | 마지막 로그인 시각 |

권한은 요청마다 이 행에서 읽으므로, DB에서 `role`을 바꾸면 다시 로그인하지 않아도 바로 적용된다.

```sql
update accounts set role = 'admin' where email = 'someone@example.com';
```

### `bot_messages` — 관리 화면에서 고친 봇 문구

**고친 문구만** 있다. 기본 문구는 코드([`bot-messages/catalog.ts`](../src/modules/bot-messages/catalog.ts))에
있고, 이 테이블에 행이 있으면 그 문구를 쓴다. 행을 지우면 기본 문구로 돌아간다(관리 화면의 "되돌리기").

| 칸 | 뜻 |
|---|---|
| `message_key` | 문구 키 (`search.started` 등). 기본 키다 |
| `text` | 고친 문구. `{대상}` 같은 빈칸은 보낼 때 채운다 |
| `updated_by` | 고친 사람 — 관리자 계정 이메일, 또는 `X-Debug-Token` |
| `updated_at` | 고친 시각 |

- 서버는 시작할 때 · 관리 화면에서 저장할 때 · 1분마다 이 테이블을 다시 읽는다. DB에서 직접 고쳐도 1분 안에 반영된다.
- 목록에서 빠진 키나, 검사를 통과하지 못하는 문구(필수 빈칸이 빠졌다 등)는 무시하고 기본 문구를 쓴다.
- 관리 화면에서 기본 문구와 똑같이 저장하면 행을 남기지 않는다.

### `schema_migrations` — 마이그레이션 기록

배포 때 `db/mysql/*.sql` 중 어느 파일을 이미 적용했는지 기록한다. 마이그레이션 러너가 직접 만든다.

| 칸 | 뜻 |
|---|---|
| `name` | 파일 이름 (`0005_attraction_daily.sql`) |
| `checksum` | 적용할 때 파일 내용의 해시. 이미 적용한 파일을 고치면 경고가 난다 |
| `applied_at` | 적용 시각 |

⚠️ 지우면 다음 배포가 0001부터 다시 돈다.

---

## 4. 계속 자라는 테이블

자동으로 지우는 작업은 없다. 데이터가 늘어나는 속도만 다르다.

| 테이블 | 늘어나는 속도 |
|---|---|
| `messages` | 발화 수만큼. **가장 빨리 자란다** |
| `recommendation_items` | 호텔·항공권 카드 수 × 줄 수(최대 5) |
| `recommendations` | 카드 수만큼 |
| `intent_cache` | 처음 보는 문장 수만큼 (만료된 행도 남는다) |
| `attraction_daily` | 노출된 관광지 수 × 날짜 수 |
| `users` · `places` · `place_aliases` · `affiliate_links` | 새 사람·새 지명·새 호텔 수만큼. 느리다 |
| `search_results` | 검색된 종류·지역 조합 수에서 멈춘다 (덮어쓴다) |

지금 규모에서는 문제가 없다. `messages`가 수백만 행을 넘으면 오래된 행을 따로 보관하는 정리
작업을 검토한다.

## 5. 마이그레이션 이력

| 파일 | 한 일 |
|---|---|
| `0001_init.sql` | Supabase에서 옮겨오면서 만든 첫 스키마 (테이블 10개. `schema_migrations`는 러너가 따로 만든다) |
| `0002_message_outcome.sql` | `messages.outcome` 추가 (어떤 응답을 했나) |
| `0003_recommendations_created_idx.sql` | `recommendations` 기간 조회용 인덱스 |
| `0004_accounts.sql` | `accounts` (관리 화면 로그인) |
| `0005_attraction_daily.sql` | `attraction_daily` (관광지 기간 통계) |
| `0006_places_country_backfill.sql` | 도시 사전 기준으로 `places.country_code`의 빈 칸 채우기 |
| `0007_users_activity_backfill.sql` | `users.last_seen_at` · `message_count`를 `messages`로 다시 세어 채우기 |
| `0008_bot_messages.sql` | `bot_messages` (관리 화면에서 고친 봇 문구) |
