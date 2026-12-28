-- =============================================================================
-- 항공권 예상가를 **월 단위**로 바꾼다.
--
-- 지금까지는 노선마다 D+30 출발 3박 한 건을 날마다 받아 `v2_flight_prices` 에 쌓았다.
-- 그 구조에는 두 가지 문제가 있었다.
--
-- 하나. 사용자가 말한 날짜와 영영 맞지 않는다. D+30 은 날마다 움직이는 한 점이라
-- "1월 12일" 을 물어도 맞춰볼 수가 없었다. 그래서 카드가 출발일 대신 조회한 날을 찍었다.
--
-- 둘. 쌓는 양과 쓰는 양이 맞지 않는다. 날마다 노선당 한 행이 들어오는데 조회는 최신 한 건만
-- 쓴다. 노선 225 개면 1 년에 8 만 행을 쌓고 그중 225 행을 쓴다.
--
-- 월별은 **상태 표**다. 노선 225 × 12 개월 = 2,700 행이 전부고, 같은 칸이 오면 덮어쓴다.
-- 쌓는 양이 쓰는 양과 같아진다. 덤으로 "2 월에 제일 싼 곳" 같은 질문이 열린다 — 한 점만
-- 들고 있으면 달끼리 비교할 수가 없었다.
--
-- ⚠️ **`v2_flight_prices` 는 지우지 않는다.** 날짜별로 정확히 보고 싶은 노선이 생기면
--    그 표를 쓴다. 월별은 평소 답변용이고 둘은 성격이 다르다 — 이쪽은 덮어쓰는 상태고
--    저쪽은 조회 시점이 키에 들어가는 이력이다. 한 표에 섞으면 UNIQUE 키가 꼬인다.
-- =============================================================================

create table if not exists v2_flight_month_prices (
    id              bigint         not null auto_increment,
    origin_city     char(3)        not null,
    dest_city       char(3)        not null,
    -- 출발 달. `2027-02` 형식이다. date 를 쓰지 않는 것은 "그 달" 이지 어느 날이 아니라서다.
    depart_month    char(7)        not null,
    -- 지금은 3 박 고정이다. 나중에 5 박·7 박을 따로 모으게 되면 이 칸이 갈라준다.
    nights          tinyint        not null default 3,
    price_per_adult decimal(12, 2) not null,
    currency        char(3)        not null default 'KRW',
    provider        varchar(30)    not null,
    fetched_at      datetime(3)    not null,
    primary key (id),
    -- ⚠️ provider 는 키에 넣지 않는다. 넣으면 판매처마다 행이 생겨 "그 달 최저가 하나" 가
    --    아니게 된다. 어느 쪽이 보냈든 그 칸의 최신 값 하나만 남긴다.
    unique key v2_flight_month_prices_slot_idx (origin_city, dest_city, depart_month, nights, currency),
    -- "2 월에 서울에서 제일 싼 곳" 을 정렬 없이 읽는다.
    key v2_flight_month_prices_cheapest_idx (origin_city, depart_month, price_per_adult),
    key v2_flight_month_prices_fetched_idx (fetched_at),
    key v2_flight_month_prices_dest_idx (dest_city),
    constraint v2_flight_month_prices_origin_fkey foreign key (origin_city) references v2_flight_cities (code),
    constraint v2_flight_month_prices_dest_fkey foreign key (dest_city) references v2_flight_cities (code)
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;

-- 0009 의 기본값은 3 이었다. 1 년치를 돌려면 12 여야 한다.
-- 노선마다 줄이고 싶으면 관리 화면에서 내린다 — 지방 노선을 3 으로 두면 가까운 석 달만 훑는다.
update v2_flight_batch_routes set months_ahead = 12;

-- 날짜를 말하지 않은 질문도 이제 답을 준다("오사카 항공권" → 가장 가까운 달 예상가).
-- 그런 검색은 출발일이 없으므로 칸을 비울 수 있어야 한다.
alter table v2_flight_searches modify depart_date date null;

-- 보여준 가격이 어느 행이었는지. `price_id` 는 `v2_flight_prices` 를 가리키는 외래키라
-- 월별 표의 id 를 넣을 수 없다. 칸을 따로 둔다 — 나중에 날짜별로 보여주게 되면 그때
-- `price_id` 가 다시 쓰인다.
alter table v2_flight_searches
    add column month_price_id bigint null after price_id,
    add constraint v2_flight_searches_month_price_fkey
        foreign key (month_price_id) references v2_flight_month_prices (id) on delete set null;
