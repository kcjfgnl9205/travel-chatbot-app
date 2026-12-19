-- =============================================================================
-- 0005 — 관광지 노출·클릭을 **하루 단위로도** 센다 (관리 화면의 기간별 통계).
--
-- attractions.impression_count / click_count 는 누적값이라 "지난주에 많이 눌린 곳" 을
-- 못 뽑는다. 노출마다 행을 쌓으면(0012 전의 방식) 같은 도시를 여러 사람이 물을 때마다
-- 스무 줄씩 자라므로, **관광지 × 서울 날짜** 한 칸에 더해 간다. 하루 최대 행 수는
-- 그날 노출된 관광지 수다.
--
-- day 는 **서울 날짜**다(UTC 아님). 쓰는 쪽이 DATE(UTC_TIMESTAMP() + 9시간) 로 넣는다 —
-- 관리 화면이 고르는 날짜와 같은 기준이라야 "12월 19일" 이 그날 밤 11시를 포함한다.
--
-- ⚠️ **이 파일을 적용한 날부터 쌓인다.** 그 전의 기간별 값은 없다 — 누적값은 attractions
--    에 그대로 있다.
-- ⚠️ 관광지를 지우면 이 행들도 같이 지워진다(cascade). 누적 카운터와 같은 규칙이다.
-- =============================================================================
create table if not exists attraction_daily (
    attraction_id bigint not null,
    day           date   not null,
    impressions   int    not null default 0,
    clicks        int    not null default 0,
    primary key (attraction_id, day),
    key attraction_daily_day_idx (day),
    constraint attraction_daily_attraction_id_fkey
        foreign key (attraction_id) references attractions (id) on delete cascade
) engine = InnoDB default charset = utf8mb4 collate = utf8mb4_0900_bin;
