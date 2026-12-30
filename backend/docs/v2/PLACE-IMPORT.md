# 관광지 데이터 채우기 — 조사부터 등록까지

- 대상: 지역 436곳(국내 시·군 159 + 여행 동네 51, 해외 항공 도시 226)에 관광지·바다·맛집·카페를 채우는 일
- 읽는 사람: 데이터를 만들 **에이전트**와 그걸 돌리는 사람
- 설계 배경은 [DESIGN.md 11장](./DESIGN.md)에 있다. 이 문서는 **어떤 API 를 어떤 순서로 부르는가**만 다룬다

채우는 길이 셋이다. 어느 길로 들어와도 **뒷부분(검증·중복·태그·임베딩)은 같다.**

| 길 | 누가 후보를 내나 | 쓰는 곳 |
|---|---|---|
| 밖에서 만들어 보내기 | 당신의 에이전트 | 이 문서 |
| 관리 화면 버튼 | 우리 서버의 모델 | 아래 7장 |
| 발화 중 자동 | 우리 서버의 모델 | 비어 있는 지역을 알아서 메운다 |

---

## 1. 준비

| 무엇 | 값 |
|---|---|
| 서버 주소 | `https://{서버}` (아래 예시는 `$BASE`) |
| 인증 | 헤더 `x-debug-token: {DEBUG_TOKEN}` — 모든 관리 API 에 붙인다 |
| 명세 | `GET $BASE/api/docs` (Swagger). 이 문서와 어긋나면 **명세가 맞다** |

⚠️ 국내 지역을 넣으려면 서버에 `KAKAO_LOCAL_REST_KEY` 가 있어야 한다. 없으면 국내 요청은 400 으로 막힌다 — 모델이 준 좌표로 국내 장소를 넣으면 카카오맵 링크가 엉뚱한 곳에 핀을 꽂기 때문이다.

---

## 2. 전체 흐름

```
① 지역 목록 받기        GET  /api/v2/admin/regions
② 그 지역에 이미 뭐가 있나  GET  /api/v2/admin/places?regionId=&category=
③ 쓸 수 있는 태그 목록     GET  /api/v2/admin/tags
④ 조사 — 에이전트가 한다 (우리 서버는 조사 API 를 주지 않는다)
⑤ 검증만 해보기          POST /api/v2/admin/places/import?dryRun=true
⑥ 등록                  POST /api/v2/admin/places/import
⑦ 인기 순위 다시 매기기    POST /api/v2/admin/places/popularity/rerank   ← 시·군을 다 넣은 뒤 한 번
⑧ 확인                  GET  /api/v2/admin/places · POST /api/v2/admin/test-runs
⑨ 되돌리기 (필요하면)      DELETE /api/v2/admin/places/{id} · DELETE …/places/fill/logs
```

---

## 3. 조사 — 무엇을 보고 만드나

### 3-1. 채울 지역 목록

```bash
curl -s -H "x-debug-token: $TOKEN" \
  "$BASE/api/v2/admin/regions?level=CITY&pageSize=1000"
curl -s -H "x-debug-token: $TOKEN" \
  "$BASE/api/v2/admin/regions?level=DISTRICT&pageSize=1000"
```

편하게는 스크립트가 둘을 합쳐 경로까지 붙여 준다.

```bash
DEBUG_TOKEN=... node scripts/v2-fill-regions.mjs --base $BASE > regions.json
DEBUG_TOKEN=... node scripts/v2-fill-regions.mjs --pending --category ATTRACTION --format text
```

```json
{ "id": 3, "name": "강릉", "level": "CITY", "country": "대한민국",
  "countryCode": "KR", "path": "대한민국 > 강원 > 강릉" }
```

| 규칙 | 왜 |
|---|---|
| **`CITY` 와 `DISTRICT` 만 채운다** | 검색은 하위 지역으로 내려가되 **위로는 안 올라간다.** 애월 카페를 제주시에 넣으면 "애월 카페" 에 안 나온다. 시·도와 나라는 하위 지역의 장소로 답한다 |
| **`DISTRICT` 를 먼저 돌린다** | 같은 장소는 한 번만 들어간다. 해운대해수욕장이 부산 행에 먼저 들어가면 해운대 행에는 못 들어가고, "해운대 관광지" 가 빈손이 된다. 스크립트가 이 순서로 정렬해 준다 |
| `path` 를 조사에 쓴다 | "경포" 가 어느 경포인지, "광주" 가 어느 광주인지 이것으로 갈린다 |

### 3-2. 이미 있는 장소 (중복 피하기)

```bash
curl -s -H "x-debug-token: $TOKEN" \
  "$BASE/api/v2/admin/places?regionId=3&category=ATTRACTION&pageSize=100&sort=popularity"
```

이름이 겹치면 서버가 버리므로 틀린 데이터가 들어가지는 않는다. 다만 **그 자리에 다른 곳이 들어올 수 있었으므로** 미리 빼고 만드는 편이 낫다.

### 3-3. 쓸 수 있는 태그

```bash
curl -s -H "x-debug-token: $TOKEN" "$BASE/api/v2/admin/tags?pageSize=1000"
```

55개다(동행·분위기·테마·계절·시간대·목적·날씨·음식·활동강도). **목록에 없는 이름은 조용히 버려진다.** 한 곳에 5~10개, 점수는 0~1 이고 **0.3 이하는 저장되지 않는다.**

### 3-4. 조사 자체

**우리 서버는 조사 API 를 주지 않는다.** 어디가 갈 만한 곳인지는 에이전트가 자기 지식과 웹 검색으로 정한다. 서버가 해주는 것은 셋이다 — 무엇을 채워야 하는지 알려주고(3-1~3-3), 보낸 것을 검증하고(5장), 저장한다(6장).

---

## 4. 만들 데이터

`places` 한 줄의 모양이다. **모든 칸을 보낸다** — 모르면 `null` 이다.

**먼저 알아야 할 두 가지.**

1. **순서가 곧 인기도다.** 추천 순으로 담으면 1등이 `popularity` 1.0, 꼴찌가 1/n 이 된다
   (12곳이면 0.08). 점수를 따로 보내는 칸은 없다. 조건을 말하지 않은 질문
   ("강릉 관광지 추천해줘")은 **인기도가 점수의 90%** 라 이 순서가 곧 카드 순서다 (8장).
2. **지금 순위에 먹히는 칸은 몇 개뿐이다.** 나머지는 저장만 되고 관리 화면에서 본다 —
   채우느라 시간을 쓰지 말고, 대신 **확실하지 않으면 `null`** 로 둔다.

| 쓰임 | 칸 |
|---|---|
| 순위를 가른다 | 보낸 **순서**, `tags`, `description`, `menu`(맛집·카페) |
| 카드에 나간다 | `name`, 지역 이름, 썸네일(= `nameEn` 으로 찾는다) |
| 저장만 한다 (아직 추천에 안 쓴다) | `admissionFee` · `needBooking` · `bestTime` · `indoor` · `stayMinutes` · `priceLevel` |

| 칸 | 타입 | 규칙 |
|---|---|---|
| `name` | string | **한국인이 지도에서 검색할 표준 표기.** 지역 이름을 앞에 붙이지 않는다 (`오죽헌` ○ / `강릉 오죽헌` △). 국내는 이 이름으로 카카오를 찾는다 — **여기가 틀리면 그 줄은 통째로 버려진다** |
| `nameLocal` | string·null | 현지어 표기 (`大阪城`). 해외는 되도록 채운다 |
| `nameEn` | string·null | 영문 표기 (`Osaka Castle`). **국내도 채운다** — 썸네일을 이 이름으로 찾는다. v1 에서는 있으면 96%, 없으면 27%만 사진이 붙었다 |
| `area` | string·null | 지역 안에서의 위치 (`죽헌동`, `난바`) |
| `description` | string·null | 어떤 곳인지 **한 줄, 60자 이내**(서버는 120자에서 자른다). 카드에는 안 나가고 추천 순위(임베딩)에 쓴다. 임베딩 문장 앞에 지역이 이미 붙으므로 설명에 지역 이름을 또 쓰지 않는다. 광고 문구·감탄사 금지 |
| `attractionType` | enum | `NATURE · HISTORY · MUSEUM · THEMEPARK · VIEWPOINT · ETC`. `BEACH` 종류는 뭘 보내든 `NATURE` 로 고정된다 |
| `admissionFee` | int·null | 1인 입장료(원). **무료는 `0`, 모르면 `null`** — 둘은 다르다. 저장만 한다 |
| `needBooking` | bool·null | |
| `bestTime` | string·null | 가기 좋은 때 (`일출`, `노을`). 30자 |
| `indoor` | bool·null | 실내면 true. **아직 추천에 안 쓴다** — 비 오는 날은 `비 오는 날` 태그로만 먹는다 |
| `stayMinutes` | int·null | 보통 머무는 시간(분). 비우면 관광지 90 · 바다 60. 저장만 한다 |
| `priceLevel` | int·null | **맛집·카페만.** 1(저렴)~4(고가), 그 지역 물가 기준. 저장만 한다 |
| `menu` | string[] | **맛집·카페만.** 대표메뉴 최대 5개. 순위(임베딩)에 쓴다 |
| `lat`, `lng` | number | ⚠️ **국내는 쓰이지 않는다** (카카오 값으로 덮는다). 해외는 이 값이 그대로 들어간다 |
| `tags` | array | `[{ "name": "조용한", "score": 0.8 }]` — 3-3 의 목록에서만 |

### 종류 고르기 — 해변은 꼭 `BEACH`

검색은 **한쪽으로만** 넓힌다 (8장).

| 사용자가 물은 것 | 찾는 종류 |
|---|---|
| 관광지 | 관광지 **+ 바다** |
| 바다·해변 | 바다만 |

그래서 해수욕장·해변을 `ATTRACTION` 으로 넣으면 **"강릉 바다" 에서 영영 안 나온다.** `BEACH` 로 넣으면 양쪽에 다 나온다. 바다를 보러 가는 곳은 전부 `BEACH` 로 보낸다.

반대로 바다를 너무 많이 넣으면 "강릉 관광지" 다섯 줄이 해변으로 덮인다 — 그 지역의 **대표 해변만** 넣는다.

### 맛집·카페

`attractionType`·`admissionFee`·`needBooking`·`bestTime` 은 빼고 `priceLevel`·`menu` 를 넣는다. 확인 기준이 관광지보다 엄격하다.

- 카카오에서 **음식점·카페로 등록된 곳만** 받는다. 주소도 그 시·군이어야 한다 (강릉에 속초 지점은 안 된다)
- 지점이 여럿이면 `name` 에 **지점명까지** 적는다 (`테라로사 경포호수점`)
- ⚠️ 폐업이 잦다. **웹 검색으로 최근 영업을 확인한 곳만** 넣는다
- 사진은 자동으로 안 붙는다. 관리 화면에서 넣는다
- 관리 화면의 "AI 로 뽑기"·`places/fill` 은 안 된다. 받기(`import`)만 된다

### ⚠️ 한 지역·한 종류는 한 번에 보낸다

인기도는 **그 요청 안에서만** 매겨진다. 12곳을 넣고 나중에 3곳을 따로 보내면 그 3곳이 1.0·0.67·0.33 을 받아 **1차의 2등 이하를 전부 제친다.** 인기도가 점수의 90% 인 질문에서는 그대로 카드가 뒤집힌다.

- 같은 목록을 **다시** 보내는 것은 안전하다. 중복이 제자리를 차지하므로 살아남은 곳의 순위가 그대로다
- 이미 넣은 지역에 몇 곳을 더했으면 **인기 순위를 다시 매긴다** (8장 4단계). 관리 화면의 `인기순 다시 매기기` 버튼이나 `scripts/v2-rerank-places.mjs`
- 한두 곳만 손보려면 관리 화면에서 `popularity` (0~1)를 직접 고쳐도 된다

⚠️ **공식 홈페이지 주소는 받지 않는다.** 모델이 그럴듯한 주소를 지어내고 그게 404 로 사용자에게 나가기 때문이다. 사람이 관리 화면에서 넣는다.

⚠️ **사진 주소도 받지 않는다.** 같은 이유다. 등록이 끝나면 서버가 위키미디어에서 찾아 넣는다 (6장).

---

## 5. 검증만 해보기 (`dryRun`)

```bash
curl -s -X POST -H "x-debug-token: $TOKEN" -H 'content-type: application/json' \
  "$BASE/api/v2/admin/places/import?dryRun=true" -d @gangneung.json
```

```json
{ "regionId": 3, "regionName": "강릉", "category": "ATTRACTION",
  "found": 12, "saved": 9,
  "dropped": [
    { "name": "강릉중앙시장앞먹거리골목", "reason": "카카오 로컬에서 못 찾았다" },
    { "name": "경포해변", "reason": "이미 등록된 곳" }
  ],
  "skipped": false }
```

**아무것도 저장하지 않는다.** 몇 곳이 살아남는지, 무엇이 왜 빠지는지만 돌려준다. 형식을 맞출 때 한 지역으로 먼저 돌려 보고, `saved/found` 가 낮으면 이름 표기부터 고친다.

| `reason` | 뜻과 대처 |
|---|---|
| `카카오 로컬에서 못 찾았다` | 이름이 지도의 상호와 다르거나, 그 지역 주소가 아니거나, 없는 곳이다. **지도에서 쓰는 이름으로 고친다** |
| `이미 등록된 곳` | 그 지역(하위 포함)에 같은 이름이 있다 |
| `이미 등록된 곳 (같은 장소 id)` | 다른 지역에 같은 카카오 장소로 들어가 있다. 보통 동네가 먼저 가져간 것이다 |
| `좌표가 없다` / `지역 중심에서 80km 넘게 떨어졌다` | 해외에서만 난다. `lat`·`lng` 와 `center` 를 확인한다 |

---

## 6. 등록

```bash
curl -s -X POST -H "x-debug-token: $TOKEN" -H 'content-type: application/json' \
  "$BASE/api/v2/admin/places/import" -d '{
    "regionId": 3,
    "category": "ATTRACTION",
    "center": { "lat": 37.75, "lng": 128.9 },
    "places": [ { "name": "오죽헌", "nameLocal": null, "nameEn": "Ojukheon", "area": "죽헌동",
      "description": "신사임당과 율곡 이이가 태어난 조선 전기 집",
      "attractionType": "HISTORY", "admissionFee": 3000, "needBooking": false,
      "bestTime": null, "indoor": false, "stayMinutes": 60,
      "lat": 37.7796, "lng": 128.8784,
      "tags": [ { "name": "가족", "score": 0.9 }, { "name": "조용한", "score": 0.8 } ] } ]
  }'
```

| 칸 | |
|---|---|
| `regionId` | 또는 `regionName` (`"강릉"`). 이름은 별칭·오타 교정까지 발화와 같은 규칙으로 찾는다 |
| `category` | `ATTRACTION` · `BEACH` · `RESTAURANT` · `CAFE` |
| `center` | **해외에서만 쓴다.** 지역 중심 좌표에서 80km 넘게 떨어진 후보를 버리는 기준이다. 없으면 거리로 거르지 않는다 |
| `places` | 한 번에 **한 지역 몫, 100곳까지** |

**서버가 받아서 하는 일** — 응답은 `dryRun` 과 같은 모양이고, `saved` 가 실제로 들어간 수다.

1. 국내는 카카오 로컬로 다시 찾는다. **이름·주소·좌표·장소 id 를 카카오 값으로 바꾼다.** 못 찾으면 그 줄을 버린다
2. 해외는 보낸 좌표를 쓰되 `center` 에서 먼 것을 버린다
3. 지역(하위 포함) 안의 이름과 겹치면 버린다. 고유 키(`source`,`source_id`)에 막혀도 버린다
4. `v2_places`(AUTO) + `v2_attraction_details` + `v2_place_tags` 저장
5. 들어간 장소의 임베딩을 한 번에 만든다
6. 그 지역을 `DONE` 으로 적는다 — **안 적으면 서버 채우기가 이미 채운 지역에 모델을 또 쓴다**

7. 뒤에서 썸네일을 찾는다. 응답을 기다리게 하지 않으므로 몇십 초 뒤에 붙는다

사용자 카드에는 **썸네일·이름·지역**만 나간다. 나머지 칸은 순위와 관리 화면에만 쓴다. 전에 넣은 장소나
놓친 사진은 `DEBUG_TOKEN=... node scripts/v2-fill-images.mjs --base $BASE` 로 채운다. 못 찾은 곳 목록이
끝에 나오니 그건 관리 화면에서 직접 넣는다.

같은 지역을 다시 보내도 된다. 선점을 거치지 않으므로 거절당하지 않고, 중복은 3번이 막는다.

### 6-1. 끝나면 인기 순위를 한 번 다시 매긴다

```bash
curl -s -X POST -H "x-debug-token: $TOKEN" -H 'content-type: application/json' \
  "$BASE/api/v2/admin/places/popularity/rerank" -d '{ "regionId": 3, "categories": ["ATTRACTION", "BEACH"] }'
```

인기도는 요청 하나 안에서만 매겨지므로, 강릉·경포·안목·주문진을 따로 넣으면 **1.0 짜리 1등이 넷**이 된다. "강릉 관광지" 는 그 넷을 한 바구니에 담아 답하는데, 인기도가 점수의 90% 라 동점자들 사이 순서를 0.1 짜리 유사도가 정하게 된다.

이 API 가 **시·군 아래 전부**(동네 포함)를 모델에게 주고 **순서만** 받아 인기도를 다시 쓴다. 이미 등록된 번호 중에서만 고르므로 새 장소가 들어오지 않고, 모델이 빠뜨린 곳은 버리지 않고 뒤에 붙는다.

| | |
|---|---|
| 지역 | **시·군(CITY)** 단위다. 동네를 주면 그 위 시·군으로 올려 잡는다 |
| 종류 | 비우면 `ATTRACTION`·`BEACH`. **같이 나가는 것은 같이 센다** — 맛집·카페는 따로 부른다 |
| 비용 | 지역당 모델 1회, 입력이 이름 목록뿐이라 몇 원이다. 장소가 한 곳뿐이면 아예 안 부른다 |
| 되돌리기 | 없다. `?dryRun=true` 로 순서를 먼저 보고, 한두 곳은 관리 화면에서 `popularity` 를 고친다 |
| 일괄 | `DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs --base $BASE` |

### 6-2. 사진 출처

위키미디어에서 찾은 사진은 **공개 페이지 `/v2/photo-credits` 에 저작자·라이선스 링크로 자동 등재된다.** 카드에는 출처를 적지 않으므로 그 페이지가 유일한 표기다.

⚠️ 관리 화면에서 **직접 올린 사진은 출처가 빈다** — 그 목록에 안 뜬다. 남의 사진을 올렸다면 `imageSource` 에 출처 주소를 꼭 같이 넣는다.

---

## 7. 확인

### 7-1. 들어갔나

```bash
curl -s -H "x-debug-token: $TOKEN" \
  "$BASE/api/v2/admin/places?regionId=3&category=ATTRACTION&pageSize=50&sort=popularity"
curl -s -H "x-debug-token: $TOKEN" "$BASE/api/v2/admin/places/{id}"   # 태그·상세·임베딩까지
curl -s -H "x-debug-token: $TOKEN" "$BASE/api/v2/admin/places/fill/status?category=ATTRACTION"
```

`places/{id}` 응답의 `embedding` 이 `null` 이면 **임베딩이 없는 것**이다. 카드는 멀쩡히 나가지만 "조용한", "비 오는 날" 같은 말이 순위에 안 먹는다 — 가장 알아채기 어려운 고장이다. `POST places/embeddings/fill` 로 채운다.

### 7-2. 실제로 어떤 카드가 나가나 (제일 중요하다)

```bash
curl -s -X POST -H "x-debug-token: $TOKEN" -H 'content-type: application/json' \
  "$BASE/api/v2/admin/test-runs" -d '{ "utterance": "강릉 가족이랑 갈만한 관광지 추천" }'
```

사용자가 실제로 받는 응답과 **같은 코드**를 탄다. 볼 것:

| 칸 | 무엇을 본다 |
|---|---|
| `trace.stage` | `places` 여야 한다. `no-places` 면 아직 비었고, `unknown-region` 이면 지역 이름이 안 풀린 것이다 |
| `trace.search.categories` | 실제로 찾은 종류. 관광지를 물었으면 `BEACH` 가 같이 들어 있어야 한다 |
| `trace.search.plain` | 지역·종류만 물어 **인기도 위주로** 줄 세웠나. `true` 면 순서는 보낸 차례다 |
| `trace.search.embedding` | `used` 여야 한다. `skipped`·`failed` 면 유사도가 0 이다 |
| `trace.search.ranked[].popularity` | `plain` 일 때 이 값이 곧 순서다. **1.0 이 여럿이면** 지역·종류별로 1등이 따로 생긴 것이다 → 6-1 |
| `trace.search.ranked[].matchedTags` | **발화에 맞는 태그가 실제로 붙어 있나.** 비어 있으면 태그가 겉돈다 |
| `response` | 카카오 사용자가 받는 JSON 그대로 |

같은 지역에 발화를 바꿔 가며(`데이트` / `가족이랑` / `비 오는 날`) 돌려 보고 **순서가 바뀌는지** 본다. 안 바뀌면 태그가 다 비슷하게 달린 것이다.

⚠️ 조건을 말하지 않은 발화(`강릉 관광지 추천해줘`)는 **순서가 안 바뀌는 게 정상이다** — 유명한 곳을 묻는 말이라 인기도로 답한다. 태그가 먹는지는 조건을 말한 발화로 본다.

### 7-3. 되돌리기

```bash
curl -s -X DELETE -H "x-debug-token: $TOKEN" "$BASE/api/v2/admin/places/{id}"
curl -s -X DELETE -H "x-debug-token: $TOKEN" \
  "$BASE/api/v2/admin/places/fill/logs?regionId=3&category=ATTRACTION"
```

- 장소 삭제는 클릭·코스 기록이 가리키면 409 다. 그때는 `isActive=false` 로 뺀다
- 채우기 기록을 지워야 그 지역을 **처음부터 다시** 돌릴 수 있다. 장소는 안 지워진다

---

## 8. 단계별로 늘리기

한 번에 436곳을 돌리지 않는다. 단계마다 **합격 기준**을 보고 넘어간다.

### 1단계 — 2~3곳 (형식 맞추기)

국내 하나, 해외 하나, 동네 하나를 고른다. 예: `강릉`(CITY·KR) · `애월`(DISTRICT·KR) · `오사카`(CITY·JP).

```
dryRun → 고치기 → dryRun → 등록 → test-runs
```

| 합격 기준 | |
|---|---|
| 국내 `saved/found` ≥ 0.7 | 낮으면 이름 표기 문제다. `dropped` 의 이름을 지도에서 직접 검색해 본다 |
| `test-runs` 의 `trace.stage` = `places` | |
| `trace.search.embedding` = `used` | |
| 해변을 넣었으면 `BEACH` 로 들어갔나 | `places?category=BEACH` 로 보고, "강릉 바다" 로도 `test-runs` 한 번 |
| 카드 다섯 줄에 썸네일이 붙었나 | 많이 비면 `nameEn` 을 확인한다 |

### 2단계 — 10곳 (품질 보기)

국내 7 + 해외 3 쯤. 서로 성격이 다른 곳을 섞는다 (대도시·소도시·섬·동네).

| 합격 기준 | |
|---|---|
| 지역당 평균 8곳 이상 | 적으면 `V2_FILL_COUNT` 보다 모델이 보수적인 것이다 |
| 발화를 바꾸면 순서가 바뀐다 | `데이트` / `가족` / `부모님` 으로 `test-runs` 세 번. **조건 없는 발화는 안 바뀌는 게 정상이다** |
| 조건 없는 발화의 1~5위가 그 지역의 유명한 곳인가 | `강릉 관광지 추천해줘`. 엉뚱하면 4단계로 |
| 같은 장소가 두 지역에 없다 | `places?q=` 로 몇 개 찍어 본다 |
| 해외 카드의 지도 링크가 열린다 | 이름으로 여는 구글맵 검색이라 **이름이 틀리면 여기서 드러난다** |

### 3단계 — 전부

```
DISTRICT 51곳 → CITY(KR) 159곳 → 해외 226곳   # 반드시 이 순서
```

동네를 먼저 돌리는 이유는 3-1 표에 있다. 중간에 끊어도 되고, 이미 넣은 지역을 다시 보내도 괜찮다.

| 비용·시간 | |
|---|---|
| 서버 쪽 비용 | 임베딩뿐이다. 장소 하나에 0.1원도 안 된다 |
| 카카오 로컬 | 무료. 국내 장소 하나당 한두 번 부른다 |
| 걸리는 시간 | 지역 하나에 2~5초(국내는 카카오 호출 수만큼). 436곳이면 30분 안쪽 |
| 당신의 모델 비용 | 에이전트 쪽에서 난다. 지역당 출력 1,500토큰쯤 |

### 4단계 — 인기 순위 다시 매기기 (넣기를 끝낸 뒤)

```bash
DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs --base $BASE            # 관광지·바다
DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs --categories CAFE       # 카페만 따로
```

지역·종류마다 따로 매겨진 인기도를 **시·군 하나의 축**으로 모은다 (6-1). 넣기가 다 끝난 뒤 한 번, 그리고 뒤에 장소를 더할 때마다 그 시·군만 다시 돌린다.

| 합격 기준 | |
|---|---|
| `test-runs` 의 `ranked[].popularity` 에 1.0 이 하나뿐 | 여럿이면 그 시·군을 아직 안 돌린 것이다 |
| 조건 없는 발화의 1위가 그 지역 대표 장소 | 아니면 `?dryRun=true` 로 모델이 낸 순서부터 본다 |
| 비용 | 시·군당 몇 원. 436곳을 다 돌려도 몇 백 원이다 |

---

## 9. 관리 화면

데이터는 전부 화면에서 관리한다. 아래 API 가 그 화면의 뒷단이다.

### 9-1. 목록과 고치기

| 화면 | API |
|---|---|
| 장소 목록 (나라·지역·종류·검수 상태로 거르기, 이름 검색) | `GET places?countryCode=&regionId=&category=&verifyStatus=&q=&sort=` |
| 장소 하나 (딸린 것 전부) | `GET places/{id}` |
| 등록·수정·삭제 | `POST places` · `PATCH places/{id}` · `DELETE places/{id}` |
| 썸네일 올리기 / 위키미디어에서 찾기 / 빼기 | `POST places/{id}/image` · `POST places/{id}/image/find` · `DELETE places/{id}/image` |
| 썸네일 없는 곳 모아 보기 / 한꺼번에 찾기 | `GET places?hasImage=false` · `POST places/images/fill?regionId=&afterId=` |
| 관광지 상세 | `PUT places/{id}/attraction` · `DELETE …` |
| 영업시간·태그·시설 (통째로 바꾸기) | `PUT places/{id}/hours` · `/tags` · `/facilities` |
| 태그 다시 달기 (LLM, MANUAL 은 지킨다) | `POST places/{id}/tags/generate` |
| 임베딩 다시 만들기 / 빠진 것 채우기 | `POST places/{id}/embedding` · `POST places/embeddings/fill` |
| 인기 순위 다시 매기기 (시·군 하나) | `POST places/popularity/rerank` `{ regionId, categories }` |
| 지역 관리 | `GET/POST/PATCH/DELETE regions` |
| 채우기 기록 | `GET place-fill-logs?regionId=&category=&status=` |

검수는 `verifyStatus` 로 한다 — `AUTO`(자동 등록, 추천 점수가 10% 깎인다. 카드에는 표시하지 않는다) → 보고 나서 `VERIFIED`, 잘못된 곳은 `REJECTED`(추천에서 빠지되 다시 등록되지 않는다).

### 9-2. "AI 로 뽑기" 버튼

**뽑기와 저장을 갈라 놓았다.** 사람이 보고 고를 자리가 있어야 하기 때문이다.

```
[지역·종류 고르고 "AI 로 뽑기"]
   POST places/fill/suggest   { "regionId": 3, "category": "ATTRACTION" }
        ↓ 저장하지 않는다. 기록도 안 남긴다
   후보 12곳이 체크박스로 뜬다
        · status=OK        넣을 수 있다 (기본 체크)
        · status=DUPLICATE 이미 있다 (회색)
        · status=DROPPED   확인 못 했다 + 이유 (회색)
        · resolved.name / address  ← 카카오가 들고 있는 상호·주소를 보여준다
   [고른 것만 "추가"]
   POST places/import  { regionId, category, center, places: [고른 것의 place 를 그대로] }
```

- `suggest` 응답의 `candidates[].place` 는 **`import` 의 한 줄 그대로**다. 화면은 고른 것을 그대로 모아 보내면 된다 (국내는 이름·좌표가 이미 카카오 값으로 바뀌어 있다)
- 해외면 `suggest` 가 준 `center` 를 `import` 에 같이 보낸다
- 버튼 한 번에 모델 한 번이다. 지역당 몇 원 수준이고, 뽑아만 보고 안 고르면 아무 기록도 남지 않는다

### 9-3. 한꺼번에 돌리는 버튼

| 버튼 | API |
|---|---|
| 이 지역 채우기 (뽑고 바로 저장) | `POST places/fill` `{ regionId, category }` |
| 안 채운 지역 이어서 (2~3곳씩) | `POST places/fill/next?category=&limit=&countryCode=` |
| 진행 막대 | `GET places/fill/status?category=` → `{ regions, done, remaining, places }` |
| 다시 돌릴 수 있게 기록 지우기 | `DELETE places/fill/logs?regionId=&category=` |
| 인기순 다시 매기기 (지역을 고르면 켜진다) | `POST places/popularity/rerank` `{ regionId, categories }` |

436곳을 화면에서 누르고 있을 수는 없으니 일괄은 `scripts/v2-fill-places.mjs` 와 `scripts/v2-rerank-places.mjs` 가 반복해서 부른다.

---

## 10. 에이전트에게 줄 지시문 (복붙용)

```
너는 한국인 여행자를 위한 장소 목록을 만든다. 지역 하나와 종류 하나를 받아 JSON 으로만 답한다.

- 그 지역에서 여행자가 실제로 찾아가는 곳만, 가장 유명한 곳을 앞에 둔다. 최대 12곳.
- ⚠️ **낸 순서가 그대로 인기 순위가 된다.** 조건을 말하지 않은 질문에는 이 순서대로 나가므로,
  개수보다 순서를 먼저 맞춘다.
- ⚠️ 확실하지 않으면 넣지 마라. 폐업·폐관했거나 있는지 불확실한 곳은 뺀다.
- ⚠️ 개수를 억지로 채우지 마라. 확실한 곳이 적으면 적게 내는 편이 낫다.
- name 은 **지도 앱에서 검색되는 표준 표기**로 쓴다 (성산일출봉, 오사카성). 지역 이름을 앞에 붙이지 않는다.
  이 이름으로 실존을 확인하므로, 틀리면 그 줄은 통째로 버려진다.
- 이미 등록된 곳(함께 주는 목록)은 다시 내지 않는다.
- nameEn 은 영문 표기다 (Osaka Castle). 국내도 채운다. 사진을 이 이름으로 찾는다. 모르면 null.
- description 은 한 줄 60자 이내. 어떤 곳인지만 적는다. 광고 문구와 감탄사를 쓰지 않는다.
- tags 는 함께 주는 태그 목록에서만 고른다. 한 곳에 5~10개, score 는 0~1 (0.3 이하는 버려진다).
- 맛집·카페면 attractionType·admissionFee·needBooking·bestTime 대신 priceLevel(1~4)·menu(최대 5개)를 넣는다.
  웹 검색으로 최근 영업을 확인한 곳만 넣고, 지점이 여럿이면 name 에 지점명까지 적는다.
- admissionFee 는 무료면 0, 모르면 null 이다. 확실하지 않은 값은 전부 null 로 둔다.
- lat·lng 는 그 장소의 실제 좌표다. 해외는 이 값이 그대로 쓰이므로 중요하다.
- 공식 홈페이지와 사진 주소는 내지 않는다.
- ⚠️ 종류가 관광지면 해수욕장·해변을 넣지 마라. 바다는 종류를 바다(BEACH)로 따로 받는다.
  바다로 낼 때는 그 지역의 대표 해변만 낸다 — 관광지를 물어도 바다가 함께 나가기 때문이다.
- 입장료·실내 여부·머무는 시간은 지금 추천 순위에 쓰이지 않는다. 확실할 때만 적고 아니면 null.
- 결과 JSON 만 낸다. 인사말·설명을 쓰지 않는다.

입력으로 주는 것: 지역 경로(대한민국 > 강원 > 강릉), 종류, 이미 등록된 곳, 태그 목록.
출력: { "center": {"lat":…, "lng":…}, "places": [ … 4장의 칸 … ] }
```

---

## 11. 자주 걸리는 것

| 증상 | 원인과 대처 |
|---|---|
| 국내인데 400 `KAKAO_LOCAL_REST_KEY 가 없어…` | 서버에 키가 없다. 해외는 키 없이도 된다 |
| `saved` 가 `found` 의 절반도 안 된다 | 이름 표기가 지도와 다르다. `dropped` 의 이름을 카카오맵에서 직접 검색해 본다 |
| 400 `… 은 STATE 이다` | 시·도에 넣으려 했다. 하위 시·군으로 나눠 보낸다 |
| 등록은 됐는데 추천에 안 나온다 | `test-runs` 의 `trace.search.regionIds` 를 본다. 더 좁은 지역에 들어갔는데 더 좁은 이름으로 안 물은 경우다 |
| 카드 순서가 발화마다 똑같다 | 조건을 말한 발화에서만 바뀌는 게 맞다. 그래도 안 바뀌면 태그가 다 비슷하거나 임베딩이 없다 — `places/{id}` 의 `embedding` 과 `tags` 를 본다 |
| 조건 없이 물으면 엉뚱한 곳이 1위다 | 동네마다 1.0 짜리 1등이 따로 생긴 것이다. 그 시·군을 `places/popularity/rerank` 로 다시 센다 (6-1) |
| "강릉 바다" 에 해변이 안 나온다 | `ATTRACTION` 으로 들어갔다. 관광지를 물을 때만 바다가 따라 나온다 — 종류를 `BEACH` 로 고친다 |
| 같은 곳이 두 번 보인다 | 이름이 다르고 카카오 장소 id 도 다른 경우다. 하나를 `REJECTED` 로 바꾼다 |
