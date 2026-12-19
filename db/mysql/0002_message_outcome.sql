-- =============================================================================
-- 0002 — 발화마다 "무엇으로 답했는가" 를 남긴다 (관리 화면 통계용).
--
-- 0001 까지 messages 에는 **검색까지 간 발화만** 남았다. 못 알아들음·되묻기·사용
-- 가이드·더보기는 흔적이 없어서 "사람들이 뭘 물었다가 실패했나" 를 볼 수 없었다.
--
-- outcome 값 (MessageOutcome, messages.repository.ts):
--   search          검색 경로로 들어갔다 (카드·빈손·검색중 — 결과는 recommendations 로 본다)
--   fix_dates       날짜가 틀려 되물었다
--   route_problem   항공권 노선을 만들 수 없었다
--   more            더보기
--   ask_place       지역을 되물었다
--   ask_city        나라를 말해 도시를 되물었다
--   usage_guide     멘션만 왔다 — 사용 가이드
--   not_understood  여행과 무관 / 의도 불명
--
-- ⚠️ **NULL 은 0002 이전 행이다.** 그때는 검색만 남았으므로 집계는 NULL 을 search 로 센다.
--
-- ⚠️ 한 문장이다. MySQL 은 DDL 을 되돌리지 못해서, 문장이 둘이면 중간에서 실패했을 때
--    다음 배포가 "이미 있는 칸" 에 걸려 영영 못 지나간다.
-- =============================================================================
alter table messages
    add column outcome varchar(32) null after parsed_city,
    add key messages_created_idx (created_at),
    add key messages_outcome_created_idx (outcome, created_at);
