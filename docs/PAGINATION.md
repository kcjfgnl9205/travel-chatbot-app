# 목록 API 페이지네이션 규칙

목록을 돌려주는 API는 **전부 이 규칙을 따른다.** 새 목록 API를 만들 때도 같다.
코드는 [`src/common/pagination.ts`](../src/common/pagination.ts) 하나에 모여 있다.

---

## 1. 요청

```
GET /api/v1/admin/analytics/messages?page=2&pageSize=50
```

| 파라미터 | 뜻 | 기본 | 범위 |
|---|---|---|---|
| `page` | 몇 번째 페이지인가. **1부터 센다** | 1 | 1 이상 정수 |
| `pageSize` | 한 페이지의 줄 수 (화면의 "n개씩 보기") | 20 | 1~100 정수 (예외는 아래) |

- **상한 1000 인 예외:** v2 관리의 `regions`·`flight-cities`·`flight-batch-routes`. 관리 화면이
  드롭다운과 배치 현황을 그리려고 **전부** 받아 가는 표라서, 100 줄씩 여러 번 부르지 않게 했다.
  각 API 의 상한은 명세(`/docs-json`)의 `pageSize` 설명에 적혀 있다.

- **범위 밖이나 정수가 아닌 값은 400이다. 조용히 고치지 않는다.**
  `pageSize=1000`을 100으로 잘라 주면 화면은 1000줄을 받은 줄 알고 "다음 페이지 없음"으로
  그린다. 데이터가 빠졌는데 아무도 모른다.
- 마지막 페이지를 넘긴 `page`는 에러가 아니다. 빈 `items`와 함께 `total`을 그대로 준다.
  (화면이 머무는 사이 데이터가 줄어들 수 있다.)
- 필터(`from`·`to`·`domain`·`outcome`…)는 페이지와 따로 붙는다. **필터를 바꾸면 화면은
  `page=1`로 돌아가야 한다.** 서버는 이를 강제하지 않는다.

## 2. 응답

```json
{
  "period": { "from": "2026-12-13", "to": "2026-12-19" },
  "items": [ … ],
  "pagination": {
    "page": 2,
    "pageSize": 50,
    "total": 137,
    "totalPages": 3,
    "hasNext": true
  }
}
```

| 칸 | 뜻 |
|---|---|
| `items` | 이 페이지의 줄 |
| `pagination.total` | 조건에 맞는 **전체** 수 (모든 페이지의 합) |
| `pagination.totalPages` | `ceil(total / pageSize)`. total이 0이면 0 |
| `pagination.hasNext` | `page < totalPages` |

`items`·`pagination` 말고 그 API에만 있는 칸(`period`, `city` …)은 같은 층에 나란히 둔다.

Swagger 명세에는 `PaginationDto`로 나간다. 관리 화면은 명세에서 타입을 만들면 된다.

## 3. 서버 쪽 — 새 목록 API를 만들 때

```ts
@Get('things')
@Paginated()                                  // 스웨거에 page·pageSize 를 적는다
@ApiOkResponse({ type: ThingListDto })        // items + pagination: PaginationDto
async list(
  @Query('page') page?: string,
  @Query('pageSize') pageSize?: string,
): Promise<ThingListDto> {
  const slice = pageOf(page, pageSize);       // 400 검사까지 여기서 한다
  const data = await this.repo.list(slice);   // { total, rows } — limit·offset 을 받는다
  if (!data) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
  return { items: data.rows.map(toDto), pagination: paginationOf(slice, data.total) };
}
```

레포지토리는 **`{ total, rows }`** 를 돌려준다.

### ⚠️ 지켜야 하는 것 셋

1. **정렬은 유일한 키로 끝낸다.**
   `ORDER BY clicks DESC` 만 쓰면 클릭 수가 같은 줄끼리 순서가 매번 달라진다. 그러면 페이지를
   넘길 때 **같은 줄이 두 번 나오거나 한 줄이 아예 안 나온다.** 끝에 id나 묶음 키를 붙인다.

   ```sql
   ORDER BY clicks DESC, impressions DESC, domain, city_slug, item_name   -- 묶음 키로 끝
   ORDER BY m.created_at DESC, m.id DESC                                  -- id 로 끝
   ```

   통합 테스트([mysql-analytics.spec.ts](../test/mysql-analytics.spec.ts))가 목록마다 "한 줄씩
   넘겨 모은 것 = 한 번에 받은 것" 을 확인한다.

2. **`total`은 같은 조건으로 센다.**
   목록 쿼리와 개수 쿼리를 따로 쓰면 언젠가 조건이 갈린다. 그러면 화면의 "총 137건"과 실제로
   넘겨 볼 수 있는 줄 수가 달라진다. 묶음(GROUP BY) 목록은 같은 쿼리를 감싸서 센다
   (`SELECT COUNT(*) FROM (<목록 쿼리>) t` — [analytics.repository.ts](../src/modules/database/repositories/analytics.repository.ts) `paged()`).

3. **DB를 못 쓰면 빈 목록이 아니라 503이다.**
   빈 목록은 "아무것도 없다"로 읽힌다.

### 자동으로 걸리는 것

[admin-spec.spec.ts](../test/admin-spec.spec.ts)가 명세를 읽어서 **응답에 `items` 배열이 있는데
`pagination`이 없는 관리 API**를 실패로 잡는다. 페이지를 일부러 안 다는 목록은 그 파일의
`UNPAGED`에 **이유와 함께** 적는다.

## 4. 지금 적용된 곳

| API | 기본 정렬 (끝이 유일 키) |
|---|---|
| `GET /api/v1/admin/analytics/messages` | 최신순 (`created_at DESC, id DESC`) |
| `GET /api/v1/admin/analytics/top/items` | 클릭 → 노출 → (도메인·지역·이름) |
| `GET /api/v1/admin/analytics/top/places` | 검색 수 → (도메인·slug) |
| `GET /api/v1/admin/analytics/top/utterances` | 횟수 → 최근 → (문장·응답 종류) |
| `GET /api/v1/admin/analytics/top/users` | 발화 수 → (user_id) |
| `GET /api/v1/admin/attractions` | 도시 이름 → rank → 이름 → (id) |
| `GET /api/v1/admin/attractions/cities` | 도시 이름 → (id) |
| `GET /api/v1/admin/places` | 이름 → (id) |
| `GET /api/v1/admin/attractions/stats` | 기간 클릭 → 기간 노출 → (id) |

### 페이지를 안 다는 곳 (이유)

| API | 이유 |
|---|---|
| `GET /api/v1/admin/attractions/countries` | 나라 고르기 드롭다운이다. 관광지가 있는 나라는 많아야 수십이다 |
| `GET /api/v1/admin/attractions/order` | 드래그 정렬(`POST /reorder`)이 **한 도시의 목록을 통째로** 보내는 것을 전제한다. 잘라 주면 순서가 겹친다. 한 도시에 많아야 수십 곳이다 |
| `GET /api/v1/admin/analytics/positions` | 카드 줄 위치 수만큼(최대 20)이다 |
| `GET /api/v1/admin/analytics/daily` | 목록이 아니라 기간의 날짜별 값이다. 길이는 기간이 정한다(최대 366일) |
| `GET /api/v1/admin/attractions/:id/daily` | 같은 이유 (`days` 배열) |

## 5. 알고 쓰는 한계

- **offset 방식이라 뒤 페이지일수록 느려진다.** `OFFSET 10000`이면 DB가 앞의 1만 줄을 읽고
  버린다. 관리 화면은 기간 필터(기본 7일, 최대 366일)로 범위가 잘려 있어서 지금은 문제가 안 된다.
  발화가 하루 수십만 건이 되면 `messages`는 커서 방식(`?before=<created_at,id>`)으로 바꾼다.
- **넘기는 사이에 새 줄이 들어오면 한 칸씩 밀린다.** 최신순 목록에서 1페이지를 보는 동안 새 발화가
  들어오면, 2페이지 첫 줄이 1페이지 마지막 줄과 같을 수 있다. 관리 화면에서는 감수한다.
- 문장(`utterance`)은 TEXT라 MySQL이 정렬할 때 앞 1024바이트만 본다. 1KB를 넘는 두 문장이
  앞부분까지 같고 횟수·시각까지 같을 때만 순서가 흔들린다. 실제로는 생기지 않는다.

## 6. 바뀐 것 (2026-12-19)

- `GET /analytics/messages`의 `limit`·`offset`·`total`(최상위) → `page`·`pageSize`·`pagination.total`.
- `top/*`·`attractions/stats`의 `limit` → `page`·`pageSize`. 응답에 `pagination`이 붙었다.
- `attractions/stats`는 DB를 못 쓰면 빈 목록 대신 503이다.

## 7. 바뀐 것 (2026-12-20) — 관광지 관리 탭 분리

- `GET /attractions` 는 이제 **전체 목록(페이지)** 이다. `city` 가 필수가 아니고 응답이
  `{ items, pagination }` 이다 (최상위 `city` 칸이 없어졌다).
- 한 도시를 통째로, 카드 순서대로 받던 쓰임은 `GET /attractions/order` 로 옮겼다 (페이지 없음).
- `GET /attractions/stats` 는 누적이 아니라 **기간**(`from`·`to`)이다. 응답에 `from`·`to` 가 붙는다.
- 나라 → 도시로 좁히는 `country` 필터를 `GET /attractions` · `/cities` · `/stats` 에 붙였다.
  나라 목록은 `GET /attractions/countries` (페이지 없음).
- 도시 관리 `GET /api/v1/admin/places` (페이지) 를 더했다.
