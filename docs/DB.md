# DB 구조 — 무엇을 어떻게 저장하는가

> **지금 있는 테이블과 칸의 정리는 [TABLES.md](TABLES.md)가 기준이다.** 이 문서는 노출·클릭 추적의
> 설계 이유를 설명하며, Supabase 시절에 쓰여 경로·함수 이름이 지금과 다른 곳이 있다.

정의 원본은 [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) 하나뿐이다.
이 문서는 **어떤 데이터가 어느 시점에 어떤 행으로 남는지**를 설명한다.

> **전제**: 호텔 마스터 데이터를 소유하지 않는다. AI/크롤링이 요청마다 호텔과 **원본 주소**(아고다 등)를 찾아오고, 애드픽 API 가 그것을 **커미션 링크**로 바꾼다. 사용자에게는 커미션 링크만 노출된다.

> ## ⚠️ 라우터 재설계로 테이블이 늘었다
>
> 이 문서가 설명하는 것 중 다섯(`users` · `messages` · `recommendations` ·
> `recommendation_items` · `affiliate_links`)은 그대로 있고, 노출·클릭 추적도 하나도
> 바뀌지 않았다. 다만 **검색 캐시가 `search_cache` → `search_results` 로 옮겨갔고**
> (0013 이 빈 쪽을 지웠다), 지역 마스터가 생겼다:
>
> | 새 테이블 | 하는 일 |
> |---|---|
> | `places` | 지역 마스터. 미리 채우지 않고 **쓰면서 자란다**. 세부 지역은 `parent_id` 로 도시에 매달린다 |
> | `place_aliases` | 별칭 → 지역. "오사카"/"osaka"/"오사카시" 를 한 id 로 모은다 — **캐시 적중률의 전부** |
> | `search_results` | 검색 결과 20건 저장 + TTL + **`pending` 선점(single-flight)** |
> | `intent_cache` | 같은 문장 재파싱 방지 (7일) |
>
> 정의는 [`0004_router.sql`](../supabase/migrations/0004_router.sql), 설계 의도는 [ROUTER.md](ROUTER.md).
> `search_cache` 는 **0013 에서 지웠다** — 0004 이후로 코드가 한 번도 읽지 않았다.


> ## 발화마다 응답 종류가 남는다 (0002)
>
> 0001 까지 `messages` 에는 **검색까지 간 발화만** 남았다. 0002 부터 못 알아들음·되묻기·
> 사용 가이드·더보기도 남고, 어떤 응답이었는지가 `messages.outcome` 에 적힌다
> (`search` · `more` · `fix_dates` · `route_problem` · `ask_place` · `ask_city` ·
> `usage_guide` · `not_understood`). **NULL 은 0002 전 행이며 search 로 센다.**
>
> 관리 화면은 이 값을 `GET /api/v1/admin/analytics/*` 로 읽는다 (`X-Debug-Token`).
> 정의는 [analytics.controller.ts](../src/modules/admin/analytics.controller.ts).
> ⚠️ 클릭은 **그 줄이 노출된 날**로 센다 — 클릭 이벤트 표가 없다.

---

## 1. 한눈에

테이블 10개. **전부 코드가 실제로 읽고 쓴다** — 빈 껍데기는 두지 않는다
(0013 이 아무도 안 읽던 셋을 지웠다).

| 그룹 | 테이블 | 성격 |
|---|---|---|
| **캐시** | `search_results` | 검색 결과 20건 + TTL + 선점. `search_cache` 를 대신한다 |
| | `affiliate_links` | 애드픽 링크. API 분당 60회 제한이라 한 번 만든 건 재사용한다 |
| **행동 로그** | `users`, `messages`, `recommendations`, `recommendation_items` | 요청마다 쌓임. 노출과 클릭이 한 행에 있다 |

핵심 한 줄: **발화 1건 → `messages` 1행 → `recommendations` 1행 → `recommendation_items` N행(노출) → 클릭하면 그 행의 `click_count` 증가.**

노출과 클릭이 **같은 행**에 있어서 CTR 이 join 없이 나온다.

### 호텔 마스터 테이블이 없는 이유

`hotels` 와 `cities` 는 만들었다가 **지웠다.** (마이그레이션은 이후 하나로 합쳐져 흔적이 없다)

- **`hotels`** — 이름으로 "같은 호텔"을 못 묶는다. 정규화 키(도시+공백제거 이름)는 공백·대소문자만 흡수해서, `호텔 그란비아 오사카` / `그란비아 오사카` / `Hotel Granvia Osaka` 가 전부 다른 행이 된다. LLM 은 매번 표기가 흔들리므로 **틀린 집계를 진짜처럼 보이게 만들 뿐**이었다. 호텔 신원은 `affiliate_links` 가 `(partner, source_url)` 유니크로 이미, 더 정확하게 들고 있다.
- **`cities`** — 코드가 읽지 않았다. DB 없이도 챗봇이 돌아야 해서 [`nlu.ts`](../src/modules/nlu/nlu.ts) 의 `CITIES` 상수를 쓴다. 같은 목록을 두 곳에서 관리하면 반드시 어긋난다.

`hotels` 가 하던 역할은 전부 다른 곳에 있다:

| 역할 | 어디로 |
|---|---|
| 호텔 신원(집계 키) | `affiliate_links.id` / `recommendation_items.source_url` |
| AI 원본 보관 | `search_cache.payload` 에 provider 응답이 그대로 남는다 (TTL 동안) |
| 이름·가격·이미지 | `recommendation_items` 스냅샷 — 노출 시점 값이라 오히려 정확 |

나중에 직접 계약·재고 관리 단계가 오면 제대로 된 매칭 로직과 함께 다시 만드는 게 맞다.

---

## 2. 데이터가 만들어지는 경로

```mermaid
flowchart LR
    A["사용자 발화<br/>오사카 호텔 추천해줘"] --> B["AI / 크롤링<br/>provider"]
    B -->|"호텔 + 원본 주소<br/>agoda.com/hotel/12345"| H[("recommendation_items<br/>click_id + 스냅샷<br/>target_url = 원본")]
    H --> I["카카오 listCard<br/>줄 링크 = /r/click_id"]
    I -->|클릭| J["register_click()<br/>click_count + 1<br/>원본 주소·판매처 반환"]
    J --> D{"affiliate_links<br/>캐시에 있나?"}
    D -->|있음| F["커미션 링크 재사용"]
    D -->|없음| E["애드픽 link API<br/>원본 → 커미션 링크"]
    E --> G[("affiliate_links<br/>변환 캐시 = 호텔 신원")]
    G --> F
    F -->|302| K["애드픽 커미션 링크"]
```

**원본 주소는 DB에만 남고 사용자에게는 노출되지 않는다.** 카드의 줄 링크는 항상 `/r/{click_id}` 이고, 그 302 목적지가 커미션 링크다.

⚠️ **0015 에서 변환이 노출 시점에서 클릭 시점으로 내려왔다** (위 그림에서 `J` 아래). 카드를 만들 때 줄마다 변환하면 눌리지도 않을 링크를 만드느라 카카오 5초 예산에서 최대 2초를 썼다 — 넘기면 말풍선이 통째로 안 나간다. 못 바꾸면 `target_url`(원본)로 보낸다.

---

## 3. ERD

```mermaid
erDiagram
    users ||--o{ messages : "발화"
    users ||--o{ recommendations : "응답받음"
    messages ||--o| recommendations : "이 발화에 대한 응답"
    affiliate_links ||--o{ recommendation_items : "어떤 호텔(=어떤 링크)"
    recommendations ||--o{ recommendation_items : "리스트 N줄"

    users {
        uuid id PK
        text kakao_user_key UK "카카오 botUserKey"
        timestamptz first_seen_at
        timestamptz last_seen_at
        int message_count
    }
    messages {
        uuid id PK
        uuid user_id FK
        text domain "hotel | flight"
        text utterance "원문 발화"
        text parsed_city "osaka"
        jsonb params "오픈빌더 파라미터"
        jsonb raw_payload "요청 전문"
        timestamptz created_at
    }
    affiliate_links {
        uuid id PK
        text partner "adpick"
        text source_url "원본 주소 (partner와 UK)"
        text affiliate_url "commissionlink"
        text p_data "애드픽 성과 조인키"
        text merchant_name "cp_name"
        numeric commission_per "커미션 %"
        text status "pending|ok|failed"
        text error
        jsonb raw_response
        timestamptz converted_at
        timestamptz expires_at
    }
    search_cache {
        uuid id PK
        text cache_key UK "hotel:ai:osaka:::5"
        text provider
        jsonb payload "호텔 목록 전체"
        int item_count
        int hit_count "재사용 횟수 = 아낀 호출"
        timestamptz expires_at
    }
    recommendations {
        uuid id PK
        uuid user_id FK
        uuid message_id FK
        text city_slug
        text provider "openai|crawler"
        int item_count
        bool cache_hit
        int latency_ms
        timestamptz created_at
    }
    recommendation_items {
        uuid id PK
        uuid recommendation_id FK
        int position "줄 순서"
        text click_id UK "리다이렉트 키"
        text domain "hotel | flight | attraction"
        text item_name "스냅샷"
        text source_url "스냅샷 = 항목 신원"
        text target_url "스냅샷 = 302 목적지"
        int click_count "클릭 횟수"
        timestamptz first_clicked_at
        timestamptz last_clicked_at
    }
```

---

## 4. 실제로 이렇게 쌓인다

**"오사카 호텔 추천해줘"** → 3번째 줄 클릭.

### ① `users` — 처음 본 사용자면 생성

```
kakao_user_key = "abcd1234efgh"   ← 카카오 botUserKey. 이름·전화번호 없음
```

카카오는 **채널별 익명 키만** 준다. 개인정보는 받을 수도, 저장할 수도 없다.

### ② `messages` — "무엇을 요청했는가"

```
utterance   = "오사카 호텔 추천해줘"   ← 발화 원문
parsed_city = "osaka"                 ← 서버가 파싱한 결과
raw_payload = { …요청 전문… }
```

`parsed_city`가 `null`이면 도시를 못 알아들은 것 → **파싱 실패 사례가 그대로 모인다.**

### ③ `affiliate_links` — 원본 주소 → 커미션 링크 (캐시)

애드픽 **커미션 링크 생성 API** 호출 결과다.

```
GET https://biz.adpick.co.kr/api/{apikey}/link?url={원본주소}&p_data={추적코드}

{"success": true, "data": {"status": "success",
                           "commissionlink": "https://link.adpick.co.kr/xxxxxxxx"}}
```

```
partner        = "adpick"
source_url     = "https://www.agoda.com/…/12345.html"   ← UK (partner와 조합) = 호텔 신원
affiliate_url  = "https://link.adpick.co.kr/xxxxxxxx"   ← 사용자에게 갈 주소
p_data         = "h_9a3f1c2e7b5d0a4"                    ← 애드픽 성과 데이터 조인키
merchant_name  = "아고다"        ← linkonly=false 일 때만
commission_per = 3.0             ← linkonly=false 일 때만
status         = "ok"
expires_at     = 2026-09-08      ← ADPICK_LINK_TTL_DAYS
```

**이 테이블이 설계의 중심이다.** 애드픽 API 스펙 3가지가 전부 캐시를 요구한다:

| 스펙 | 결과 |
|---|---|
| Rate limit **분당 60회**(linkonly=true) / **10회**(false) | 호텔 5건이면 미스 시 요청 1건에 5회 소모. 캐시 없으면 분당 12요청에서 막힌다 |
| **180일 무클릭 링크는 삭제될 수 있음** | 노출마다 새 링크를 만들면 죽은 링크가 쌓인다 → `source_url` 하나당 링크 하나 |
| **`p_data` 는 링크 생성 시점에 박힘** | 클릭 단위로 못 바꾼다 → 아래 참고 |

동작:
- 캐시 히트 → DB 조회 1번으로 끝, API 안 탐
- 미스만 `Promise.all` 로 동시 변환 (`ADPICK_MAX_CONCURRENCY` 동시 호출 상한으로 버스트 억제)
- `status = 'ok'` + 미만료만 재사용. `failed`/`fallback` 도 **기록은 한다** — 실패 이유를 봐야 하니까

#### `p_data` 는 왜 `click_id` 가 아닌가

애드픽 `p_data` 는 **링크를 만들 때 박히고 이후 못 바꾼다.** 그런데 링크를 캐시해서 재사용하므로 클릭마다 다르게 줄 수가 없다. 클릭마다 새 링크를 만들면 rate limit 과 180일 삭제 정책에 둘 다 걸린다.

그래서 역할을 나눴다:

| | 범위 | 어디서 |
|---|---|---|
| `p_data` = `h_{sha1(source_url)[:15]}` | **호텔(=원본주소) 단위** | 애드픽 성과 데이터 API ↔ `affiliate_links.p_data` 조인 |
| `click_id` | **노출 1건 단위** | 우리 `recommendation_items.click_count` |

즉 **"어떤 호텔이 얼마를 벌었나"는 애드픽에서, "누가 언제 뭘 눌렀나"는 우리 DB에서** 나온다. 둘을 `source_url` 로 이어 붙이면 전체 그림이 된다.

> `ADPICK_SUBID_PARAM` 은 기본 비활성이다. 애드픽 커미션 링크(`link.adpick.co.kr/xxxxxxxx`)는 임의 쿼리 파라미터를 해석하지 않는다. 다른 제휴사나 자체 랜딩을 붙일 때를 위해 코드만 남겨뒀다.

### ④ `recommendations` — "어떻게 응답했는가"

```
message_id = ②의 id       ← 요청 ↔ 응답 연결
city_slug  = "osaka"
provider   = "openai"     ← provider 를 바꾸면 성능/품질 비교 가능
item_count = 5
latency_ms = 143          ← 카카오 5초 예산 대비 여유 추적
```

### ⑤ `recommendation_items` — listCard 한 줄당 1행 (노출 + 클릭)

3번째 줄을 3번 눌렀다면:

| position | click_id | item_name | source_url | click_count | last_clicked_at |
|---|---|---|---|---|---|
| 0 | `38JR4yL5V` | 호텔 한큐 리스파이어 | `agoda.com/…/555` | 0 | — |
| 1 | `fZuJ2sSV4` | 칸데오 호텔 남바 | `agoda.com/…/777` | 0 | — |
| 2 | `Kd8pQm2Wz` | 호텔 그란비아 | `agoda.com/…/12345` | **3** | 14:03 |

4가지를 동시에 한다:

1. **`click_id`** — 줄 링크(`/r/{click_id}`)의 키. 클릭이 들어오면 여기서 역추적한다.
2. **스냅샷** — `item_name` / `source_url` / `target_url` 을 그 시점 값으로 **복사** (가격·썸네일 등은 도메인 테이블에). 캠페인이 바뀌거나 AI 가 다음번에 다른 값을 줘도 *"그때 사용자가 본 화면"* 이 복원된다.
5. **도메인별 스냅샷** — 한두 도메인만 쓰는 값은 전부 도메인 테이블이 받는다. 아래 참고.
3. **노출 로그** — 클릭 안 된 줄도 남는다.
4. **클릭 카운터** — `click_count` / `first_clicked_at` / `last_clicked_at`.

### ⑥ 클릭은 행이 아니라 카운터다

`/r/{clickId}` 를 통과하면 그 행의 `click_count` 가 1 올라간다. 같은 사람이 10번 눌러도 **행은 그대로, 숫자만 10.**

```sql
-- 조회 + 증가 + 재료 반환을 한 번에 (0005, 0015 에서 컬럼이 늘었다)
select target_url, source_url, merchant, click_count from register_click('Kd8pQm2Wz');
```

`source_url` 과 `merchant` 가 같이 오는 이유는 **리다이렉트가 그 자리에서 커미션 링크를 만들기 때문이다** (0015) — 변환의 입력이 원본 주소이고, 그 줄이 애드픽을 타는지는 판매처가 정한다. DB 왕복은 여전히 한 번이다.

Postgres 함수로 만든 이유는 두 가지다:

- PostgREST 는 `set x = x + 1` 같은 **컬럼 표현식 업데이트를 지원하지 않는다.** 앱에서 읽고 더해서 쓰면 동시 클릭에 카운트가 유실된다.
- 조회·증가·목적지 반환이 한 번에 끝나서 **DB 왕복이 2회 → 1회**가 된다. 사용자가 302 를 기다리는 경로라 왕복 수가 곧 체감 지연이다.

> **관광지는 카운터가 `attractions` 행에 있다** (0012). 링크가 `/a/{id}` 라서
> `register_attraction_click(id)` 이 같은 일을 한다 — 조회·증가·목적지 재료 반환을
> 왕복 1회로. 노출 쪽도 `register_attraction_impressions(ids[])` 하나로 스무 곳을
> 한 문장에 올린다.
>
> 기간별로 보려고 **하루 단위 합계** `attraction_daily (attraction_id, day)` 도 같은 자리에서
> 같이 올린다 (0005). 관광지·서울 날짜마다 한 행이라 노출 수만큼 자라지 않는다.

없는 `click_id` 면 0행을 반환하고, 앱은 404 안내 페이지를 보여준다.

**대신 포기한 것**: 클릭 개별 시각과 기기 정보. `first_clicked_at` / `last_clicked_at` 로 양 끝만 남고, `user_agent` · `ip_hash` 는 사라졌다 — 봇 트래픽을 사후에 걸러낼 수 없다. 누가 눌렀는지는 `recommendation_id → recommendations.user_id` 로 여전히 알 수 있다.

### ⑦ 예약 전환은 추적하지 않는다

애드픽이 "이 클릭이 실제 예약으로 이어졌다"고 알려주는 부분은 뺐다. 지금 필요한 건 **노출 → 클릭**까지다.

나중에 필요해지면 애드픽 성과 데이터를 `affiliate_links.p_data` 로 조인하면 된다. 그래서 **`p_data` 는 남겨뒀다** — 커미션 링크를 만들 때 박히고 나중에 못 바꾸므로, 지금 빼면 그 사이 생성된 링크들은 영영 조인 키가 없는 상태가 된다. 요청 파라미터 하나라 유지 비용은 0이다.

---

## 5. 여기까지 오면서 뺀 것들

초안에는 테이블이 11개였다. 지금은 5개다. 뺀 이유를 남겨둔다 — 다시 넣고 싶어질 때 같은 판단을 반복하지 않으려고.

| 뺀 것 | 이유 |
|---|---|
| `hotels` | 이름으로 같은 호텔을 못 묶는다. 신원은 `source_url`, 그건 `affiliate_links` 가 이미 들고 있다 |
| `cities` | 코드가 안 읽었다. 도시 목록은 `nlu.ts` 상수 하나로 단일화 |
| `hotel_offers` | 호텔마다 링크를 미리 넣어두는 구조는 호텔이 실시간으로 나오면 성립하지 않는다 |
| `clicks` | 클릭 1건 = 1행 → 카운터로. 노출과 같은 행에 두니 CTR 에 join 이 사라지고 리다이렉트 왕복도 준다 |
| `conversions` | 예약 전환은 당장 범위 밖. `p_data` 만 남겨 나중에 붙일 수 있게 해뒀다 |
| `provider_runs` | AI 호출 로그(지연·비용). 순수 관측용이고 `model`·`cost_usd` 는 LLM 전제라, 크롤링으로 가면 모양이 달라진다. provider 를 정할 때 만드는 게 맞다 |

> `search_cache` 는 한 번 뺐다가 되돌렸다. 뺀 근거가 "키를 지금 설계할 수 없다"였는데, `cache_key` 는 그냥 `text` 라 날짜·인원이 생기면 문자열만 길어질 뿐 스키마가 바뀌지 않는다. 캐시는 **기능**(비용·지연)이고 `provider_runs` 는 **관측**이라 성격도 다르다.

---

## 6. `recommendation_items` ↔ `affiliate_links` 는 N:1 이다

헷갈리기 쉬운 지점이라 적어둔다. **1:1 이 아니다.**

| | 1행의 의미 | 100명이 오사카 호텔을 물으면 |
|---|---|---|
| `recommendation_items` | 노출 1건 | 100 × 5줄 = **500행** |
| `affiliate_links` | 호텔 주소 1개 | 호텔 5곳 = **5행** |

1:1 이라면 노출마다 애드픽 링크를 새로 만들어야 한다. 그러면
API 호출이 5회가 아니라 500회가 되어 **분당 60회 제한에 즉시 걸리고**,
180일 무클릭 삭제 정책 때문에 죽은 링크 495개가 쌓인다.
캐시를 두는 이유가 정확히 이것이다.

1:1 인 관계는 따로 있다 — **`affiliate_links` ↔ `source_url`**.
`unique (partner, source_url)` 이 그것이고, 그래서 이 테이블이 호텔 신원 역할을 겸한다.

#### 날짜·플랫폼이 다르면 어떻게 되나

자동으로 별개 행이 된다. **URL 이 곧 신원이라 따로 처리할 게 없다.**

```
5/20~5/24 → agoda.com/hotel/12345?checkIn=2025-05-20&checkOut=2025-05-24  → 행 A
5/25~5/28 → agoda.com/hotel/12345?checkIn=2025-05-25&checkOut=2025-05-28  → 행 B
같은 호텔 부킹 → booking.com/hotel/osaka/granvia.html                      → 행 C
```

그래도 N:1 은 유지된다. 재사용되는 축이 날짜가 아니라 **사람**이기 때문이다 —
같은 호텔·같은 날짜를 101번째 사람이 물으면 API 를 안 탄다.

⚠️ 날짜를 URL 에 넣기로 하면 **`expires_at` 을 체크아웃 날짜로 잘라야 한다.**
지금은 `ADPICK_LINK_TTL_DAYS`(30일) 고정이라, 지나간 날짜의 링크를 계속 재사용하게 된다.
[PLAN.md 열린 이슈 4번](PLAN.md) 참고.

> 단, **한 리스트 안에서는** 중복되면 안 된다. AI 가 같은 호텔을 이름만 다르게
> 두 번 주면 사용자에게 같은 호텔이 두 줄로 보인다.
> [`hotel.service.ts`](../src/modules/hotel/hotel.service.ts) 의 `dedupe()` 가 `source_url` 기준으로 거른다.

---

## 7. 코드 ↔ 테이블 대응

| 테이블 | 쓰기 | 읽기 |
|---|---|---|
| `users` | [`hotel.service.ts`](../src/modules/hotel/hotel.service.ts) 요청마다 upsert | — |
| `messages` | `hotel.service.ts` 요청마다 insert | — |
| `affiliate_links` | [`affiliate.service.ts`](../src/modules/affiliate/affiliate.service.ts) 변환 후 upsert | 같은 파일에서 캐시 조회 |

| `search_cache` | [`search-cache.service.ts`](../src/modules/search-cache/search-cache.service.ts) provider 호출 후 저장 | 매 요청 첫 조회 |
| `recommendations` | `hotel.service.ts` 응답 직전 insert | — |
| `recommendation_items` | `hotel.service.ts` 리스트 조립 시 bulk insert | [`redirect.controller.ts`](../src/modules/redirect/redirect.controller.ts) `clickId` 조회 |
| (클릭) | `redirect.controller.ts` 가 `register_click()` RPC 로 `recommendation_items.click_count` 증가 | 같은 호출이 목적지도 반환 |

**모든 쓰기는 실패해도 예외를 던지지 않는다** ([repositories/base.repository.ts](../src/modules/database/repositories/base.repository.ts)). DB가 죽어도 사용자는 호텔 목록을 받는다. 대신 그 요청은 기록되지 않는다 — 로깅보다 응답이 우선이라는 판단.

마찬가지로 **애드픽 변환이 실패해도 사용자는 호텔에 도착한다.** `target_url`(원본 주소)로 302 한다 — 수익화는 못 해도 링크는 산다. 0015 부터 변환은 카드가 아니라 클릭에서 일어나므로, 실패해도 카드는 애초에 영향을 안 받는다.

---

## 8. 이 구조로 뽑을 수 있는 것

```sql
-- 도시별 요청 수 (수요가 어디 있나)
select parsed_city, count(*) from messages
where domain = 'hotel' and parsed_city is not null
group by 1 order by 2 desc;

-- 도시를 못 알아들은 발화 (NLU 개선 소스)
select utterance, count(*) from messages
where parsed_city is null group by 1 order by 2 desc limit 50;

-- 호텔별 노출 대비 클릭률(CTR)
-- ⚠️ item_name 으로 묶으면 안 된다. AI 가 표기를 매번 다르게 준다.
--    source_url 이 호텔의 유일한 신원이다.
-- 노출과 클릭이 같은 행에 있어서 join 이 없다.
select source_url,
       max(item_name) as 표시명,
       count(*)        as 노출,
       count(*) filter (where click_count > 0) as 클릭된줄,
       sum(click_count)                        as 총클릭,
       round(100.0 * count(*) filter (where click_count > 0) / count(*), 1) as ctr
from recommendation_items
where domain = 'hotel'
group by 1 order by ctr desc;
-- 가격·판매처도 같은 행에 있다 (0013). ⚠️ price 는 domain 으로 뜻이 갈린다.

-- 줄 순서가 클릭에 미치는 영향 → 정렬 로직 튜닝 근거
select position,
       count(*) as 노출,
       count(*) filter (where click_count > 0) as 클릭된줄
from recommendation_items group by 1 order by 1;

-- 재클릭이 많은 호텔 (총클릭 / 클릭된줄 이 크면 반복 조회)
select item_name, click_count, first_clicked_at, last_clicked_at
from recommendation_items where click_count > 1 order by click_count desc limit 20;

-- 애드픽 변환 실패 (수익 누수 지점)
select status, count(*), max(error) as sample_error
from affiliate_links group by 1;

-- ⚠️ 노출된 줄로 세면 안 된다 (0015). 변환은 **눌린 줄에서만** 일어나므로
--    누르지 않은 줄의 affiliate_link_id 는 영원히 null 이고 그게 맞는 값이다.
select domain,
       count(*)                                             as 클릭된_줄,
       count(*) filter (where affiliate_link_id is not null) as 변환됨
from recommendation_items where click_count > 0 group by 1;

-- 애드픽 성과 데이터와 붙이기 위한 조인 키
select p_data, merchant_name, commission_per, source_url
from affiliate_links where status = 'ok';

-- 응답 지연 분포 — 카카오 5초 제한에 얼마나 가까운가
select provider,
       count(*),
       percentile_disc(0.5)  within group (order by latency_ms) as p50,
       percentile_disc(0.95) within group (order by latency_ms) as p95,
       max(latency_ms) as max_ms
from recommendations where latency_ms is not null group by 1;

-- 제휴링크 캐시 효율 (재사용될수록 API 호출이 준다)
select count(*) as links,
       count(*) filter (where status = 'ok')      as ok,
       count(*) filter (where expires_at < now()) as expired
from affiliate_links;
```

---

## 9. 개인정보 / 보안

- 카카오가 주는 건 **채널별 익명 키**(`botUserKey`)뿐. 이름·전화번호·이메일은 받지도 저장하지도 않는다.
- **IP·User-Agent 를 저장하지 않는다.** 클릭은 카운터로만 남는다(`0005`). 개인 식별에 쓸 수 있는 값이 애초에 들어오지 않는다.
- `messages.raw_payload` 에 요청 전문이 들어간다. 지금은 익명 키뿐이라 문제없지만, **개인정보 수집 블록을 붙이면 이 컬럼을 마스킹**해야 한다.
- 전 테이블 **RLS 활성 + 정책 없음** = anon/authenticated 키로는 아무것도 못 읽는다. 서버의 `service_role` 키만 통과.
- `service_role` 키는 RLS를 우회한다. **절대 클라이언트에 노출 금지.**

---

## 10. 확장 (항공권 등)

`messages.domain` / `recommendations.domain` 이 이미 `hotel | flight | …` 를 구분한다.
호텔 마스터가 없어진 덕에 **항공권을 붙일 때 새로 만들 테이블이 없다.**
`users` · `messages` · `recommendations` · `recommendation_items` · `affiliate_links` 를 그대로 쓴다.
(`affiliate_links` 는 `source_url → affiliate_url` 매핑이라 도메인 중립적이다.)

`recommendation_items.hotel_name` 은 0007 에서 `item_name` 으로 바꿨다.

### 도메인별로 다르게 남기기 (0007)

세 도메인이 **남길 값은 같지 않다.** 그래서 0007 이 **공통에는 세 도메인이 전부 쓰는 것만
남기고 나머지를 전부 도메인 테이블로 내렸다.**

```
recommendation_items                 id · recommendation_id · domain · position
                                     click_id · item_name · source_url · target_url
                                     click_count · first/last_clicked_at · created_at
                                     price · merchant · image_url · affiliate_link_id
```

위성 테이블은 `item_id` 가 곧 기본키이자 외래키다 (노출 1건당 0 또는 1행).
남길 값이 하나도 없는 노출은 행이 안 생기고, 공통 행을 지우면 `on delete cascade` 로
같이 사라진다.

**내려간 것들은 원래 한두 도메인만 쓰던 칸이다.** 관광지 행에는 `price_from` ·
`merchant` · `affiliate_link_id` 가 늘 null 이었고, 항공권 행에는 `thumbnail_url` 이
늘 null 이었다.

> ⚠️ **0013 이 도로 합쳤다.** 위 그림은 0007~0012 의 모양이다. 관광지가 빠지고(0012)
> 남은 값이 이름·링크·사진·가격·클릭 수뿐이 되면서, 위성 테이블 둘이 남긴 것은
> 조인 하나와 노출마다 insert 두 번이었다. 읽는 쪽 없는 칸(성급·리뷰점수·경유·
> 좌석등급·비행시간) 때문에 그걸 계속 낼 이유가 없어서 전부 공통 테이블로 올렸다.
>
> **`price` 는 호텔 1박가와 항공권 1인 총액이 한 칸에 들어간다.** 0007 이 이름까지
> 갈라뒀던(`price_per_night` / `price_total`) 이유 자체는 여전히 맞다 —
> **domain 없이 평균을 내면 안 된다.** 칸 하나를 줄이는 대신 그 책임이 읽는 쪽으로
> 옮겨간 것이고, 아래 집계 예시는 전부 domain 을 걸어 적어뒀다.

> **왜 공통 테이블을 아예 없애지 않았나** — `click_id` · `target_url` · `click_count`
> **셋은 반드시 한 테이블에 같이 있어야 한다.** `/r/{clickId}` 요청이 들고 오는 건
> `click_id` 하나뿐이고, 거기서 목적지를 찾아 카운터를 올리는 걸 `register_click()` 이
> 왕복 1회·원자적으로 끝낸다. 그 셋을 공통에 두는 이상 `position` · `item_name` ·
> `source_url` 처럼 세 도메인이 똑같이 쓰는 값도 같이 두는 게 맞다 — 내려봐야 세 벌이
> 될 뿐이다.

> ⚠️ **왜 `search_results` 로는 안 되나** — 거기에 도메인 객체가 통째로 있지만 그건
> **캐시라서 갱신되면 덮어써진다.** "그때 사용자가 본 입장료" 는 스냅샷에만 남는다.

> ⚠️ **값 목록(카테고리·통화·좌석등급)에는 `check` 를 걸지 않았다.** 저장소가 실패를
> 삼키는 구조라 제약에 걸린 행은 경고 한 줄만 남기고 조용히 사라진다 — 앱에 카테고리를
> 하나 추가한 날부터 기록이 안 남는데 아무도 모르는 게 최악이다. 숫자 범위(성급 1~5,
> 평점 0~10, 경유 0~5)는 물리적으로 안 늘어나므로 걸어뒀다.

> ⚠️ **관광지는 이 구조에 없다 (0012).** 노출마다 행을 쌓는 대신 `attractions` 행의
> `impression_count` · `click_count` 를 올린다. 스냅샷이 필요한 이유는 호텔·항공권
> 목록이 매번 새로 검색돼 덮어써지기 때문인데, 관광지 목록은 **우리가 소유한 영구
> 테이블**이라 복원할 것이 없다. 링크도 `/r/{clickId}` 가 아니라 `/a/{id}` 로 고정이다
> — 그 키가 애드픽 subid 로 쓰이지 않아 노출을 구별할 이유가 없다. 아래 '관광지'
> 항목 참고.

> ⚠️ **변환 실패는 행이 없는 게 아니라 `affiliate_link_id` 가 null 로 남는다.** 제휴를
> 타는 도메인(호텔·항공권)은 변환에 실패해도 위성 행을 만든다 — 안 그러면 수수료가
> 새는 노출이 집계에서 통째로 빠진다. 관광지 테이블에는 그 칸이 **아예 없는 것**이
> "제휴를 안 타는 도메인" 이라는 뜻이다.

```sql
-- 관광지: 많이 눌린 곳. **조인이 없다** — 노출·클릭이 행의 컬럼이다 (0012)
select name, area, impression_count as 노출, click_count as 클릭,
       round(100.0 * click_count / nullif(impression_count, 0), 1) as ctr
from attractions
where impression_count > 0
order by click_count desc limit 20;

-- 관광지: 노출은 많은데 안 눌리는 곳. rank 를 내리거나 사진을 바꿀 후보다
select name, area, impression_count, click_count
from attractions
where impression_count >= 50 and click_count = 0
order by impression_count desc;

-- 항공권: 가격대별로 눌리나 (경유·좌석등급은 0013 에서 칸이 사라졌다)
select width_bucket(price, 0, 1000000, 10) * 100000 as 가격대,
       count(*)                                as 노출,
       count(*) filter (where click_count > 0) as 클릭된줄
from recommendation_items
where domain = 'flight' and price is not null
group by 1 order by 1;

-- 수익화 누수 — 제휴를 타는 두 도메인만 본다 (관광지는 애초에 대상이 아니다)
select domain, count(*) as 변환실패_노출
  from recommendation_items
 where domain in ('hotel', 'flight') and affiliate_link_id is null
 group by domain;

-- 도메인별 CTR · 줄 순서의 영향 (위성 테이블 없이 공통만으로 된다)
select domain, position,
       count(*)                                as 노출,
       count(*) filter (where click_count > 0) as 클릭된줄
from recommendation_items group by 1, 2 order by 1, 2;
```

---

## 11. 전부 비우고 다시 시작하기

`POST /api/v1/admin/reset`
([maintenance.controller.ts](../src/modules/maintenance/maintenance.controller.ts))

테이블 10개가 성격이 둘로 갈린다. **쌓인 것**은 비우고 **만든 것**은 남긴다 —
다시 만드는 비용이 전혀 다르기 때문이다.

| | 테이블 | 비우면 |
|---|---|---|
| **비운다** | `recommendation_items` | 이미 나간 카드의 `/r/{click_id}` 가 "링크가 만료되었어요" 로 간다 |
| | `recommendations` · `messages` · `users` | 과거 CTR·발화 지표가 사라진다. 동작에는 영향 없다 |
| | `affiliate_links` | 애드픽 변환 캐시. 다시 쌓는 데 **분당 60회 제한**이 걸린다 |
| | `search_results` | 검색 캐시(호텔 24h·항공 6h·관광 1h). 첫 질문들이 한 번 느려진다 |
| | `intent_cache` | 발화 해석 캐시(7일). 같은 문장을 한 번 더 모델에 묻는다 |
| | `attraction_daily` | 관광지 기간별 노출·클릭. 누적 카운터(`attractions` 행)는 남는다 |
| **남긴다** | `places` · `place_aliases` | 지역 마스터. 비워도 `POST /api/v1/catalog/seed` 로 10초대에 돌아온다 |
| | `attractions` | **이 서비스에서 유일하게 사람 손이 들어간 데이터.** 아래 참고 |
| | `schema_migrations` | 지우면 다음 배포가 0001 부터 다시 돈다 |

```bash
# 1. 무엇이 얼마나 지워지는지 먼저 본다 (지우지 않는다)
curl https://bot.puzmu.com/api/v1/admin/reset -H "X-Debug-Token: $DEBUG_TOKEN"

# 2. 응답의 database 값을 confirm 에 그대로 적어야 지워진다
curl -X POST https://bot.puzmu.com/api/v1/admin/reset \
  -H "X-Debug-Token: $DEBUG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"confirm":"travel"}'
```

### ⚠️ `attractions` 를 이 API 로 비울 수 없게 만들었다

도시 116곳 × 최대 20곳을 일회성 작업으로 채운 결과물이고
([attraction-seed](attraction-seed/README.md)), 그 위에 운영이 손으로 고친
`image_url`·`rank` 가 얹혀 있다. `source='ai'` 행은 런타임 백필이 다시 채우지만
`source='manual'` 행과 손으로 고친 값은 **안 돌아온다.**

게다가 `TRUNCATE` 로 비우면 `auto_increment` 가 1 로 돌아가, 이미 단톡방에 나간
관광지 카드의 `/a/{id}` 가 **엉뚱한 곳으로 열린다** (`attractions.id` 를 그대로
쓴다 — [redirect.controller.ts](../src/modules/redirect/redirect.controller.ts) 의 `a/:id`).
"없어진 관광지예요" 보다 나쁘다.

정말 비워야 한다면 백업부터 뜬다. **`city_id` 가 아니라 `slug` 로 뜬다** —
`places` 를 다시 심으면 id 가 밀린다.

```sql
select p.slug, a.name, a.name_en, a.area, a.image_url, a.image_source, a.`rank`, a.source
  from attractions a join places p on p.id = a.city_id
 order by p.slug, a.`rank`;
```

그다음 `delete from attractions` 로 지우고(`truncate` 가 아니다),
`alter table attractions auto_increment = <지금 최대 id + 여유>` 로 번호를 띄워
옛 카드가 새 행을 가리키지 않게 한다.

### DB 만 비우면 안 된다

프로세스 안에 DB 를 거울처럼 들고 있는 캐시가 넷이고, API 가 **DB 를 비운 뒤에**
같이 비운다 (순서를 뒤집으면 비우는 동안 들어온 요청이 곧 사라질 행을 다시 캐시한다).

그중 하나는 안 비우면 **기록이 통째로 빈다** —
[UsersRepository](../src/modules/database/repositories/users.repository.ts) 가
`kakao_user_key → users 행` 을 들고 있어서, `users` 를 비운 뒤에도 사라진 `user_id` 를
계속 돌려준다. 그 값으로 `messages` 를 넣으면 FK 위반이고, 레포지토리는 예외 대신
null 을 돌려주므로 **아무도 모르게** 로그만 안 쌓인다.

⚠️ **캐시는 요청을 받은 프로세스 것만 비운다.** 지금은 컨테이너 하나라 문제가 없지만,
앱을 여러 벌 띄우는 날에는 비운 뒤 재시작이 함께 필요하다.

### 왜 `TRUNCATE` 인데 FK 검사를 끄는가

MySQL 은 **다른 테이블이 참조하는** 테이블을 `TRUNCATE` 하지 못한다 — 참조하는 쪽이
이미 비어 있어도 마찬가지라, 자식부터 지워도 풀리지 않는다. 그래서 커넥션 하나에
고정해 `foreign_key_checks` 를 끄고 돈다.

⚠️ **끈 채로 풀에 돌려보내면 그 커넥션을 집는 모든 요청이 FK 검사 없이 돈다.**
그래서 되돌리기는 `finally` 에 있고, 되돌리기에 실패한 커넥션은 재사용하지 않고 버린다.

`TRUNCATE` 는 DDL 이라 문장마다 암묵적 커밋이 일어난다 — 되돌릴 수 없다. 중간에
실패하면 **어디까지 비웠는지**를 500 본문에 담아 올리고, 같은 요청을 다시 보내면
이어서 비운다.
