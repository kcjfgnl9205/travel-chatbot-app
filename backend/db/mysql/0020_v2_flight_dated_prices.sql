-- =============================================================================
-- 날짜별 예상가(`v2_flight_prices`)를 **상태 표**로 바꿔 다시 쓴다.
--
-- 월별(`v2_flight_month_prices`)은 "그 달에 대략 이 정도" 다. 사용자가 "1월 12일부터 3박"
-- 처럼 날짜를 딱 말했을 때 그 일정의 가격이 따로 있으면 그쪽이 더 정확하다. 수집 쪽도 그 달
-- 최저가를 찾으면서 그 일정의 날짜를 이미 알고 있으므로 같이 보내면 된다.
--
-- 0009 의 이 표는 이력 표였다 — 출처와 조회한 날이 UNIQUE 에 들어 있어 날마다 행이 쌓였다.
-- 쓰는 건 그 일정의 최신 값 하나뿐이라 월별처럼 **같은 칸이면 덮어쓰게** 바꾼다.
-- 칸은 도시 쌍 + 가는 날 + 오는 날 + 통화다.
--
-- 공항은 칸에서 뺀다. 월별과 같은 이유다 — 서울을 ICN 으로 모았는데 사용자가 "김포" 라고
-- 말하면 공항까지 맞출 때 가격이 사라진다. 공항 칸은 남기되 비워 둘 수 있게 한다.
--
-- ⚠️ 이 표는 지금까지 쓰는 코드가 없어 비어 있다. 그래도 칸이 겹치는 행이 있으면 UNIQUE 를
--    만들 수 없으므로 가장 최근에 받은 것(같으면 id 가 큰 것) 하나만 남긴다.
-- =============================================================================

delete a from v2_flight_prices a
  join v2_flight_prices b
    on b.origin_city = a.origin_city and b.dest_city = a.dest_city
   and b.depart_date = a.depart_date and b.return_key = a.return_key and b.currency = a.currency
   and (b.fetched_at > a.fetched_at or (b.fetched_at = a.fetched_at and b.id > a.id));

alter table v2_flight_prices
    drop index v2_flight_prices_daily_key,
    drop index v2_flight_prices_lookup_idx,
    add unique key v2_flight_prices_trip_idx (origin_city, dest_city, depart_date, return_key, currency),
    modify origin_airport char(3) null,
    modify dest_airport char(3) null;
