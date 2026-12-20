-- users.last_seen_at · message_count 를 messages 로 다시 맞춘다.
--
-- 두 칸은 만들어만 두고 아무도 갱신하지 않았다 — 모든 사람이 가입 시각·0 이었다.
-- 이제 메시지가 들어갈 때마다 올린다(messages.repository touchUser). 그 전까지 쌓인
-- 값을 여기서 한 번 채운다.
--
-- ⚠️ message_count 는 **지금 남아 있는 messages 줄 수**다. 관리 화면에서 발화 기록을
--    비운 적이 있으면 그 전 발화는 셀 수 없다.
-- ⚠️ 메시지가 없는 사람은 건드리지 않는다(가입 시각·0 그대로).
-- 다시 돌아도 같은 결과라 중간에 끊겨도 안전하다.
update users u
join (
    select user_id, count(*) as n, max(created_at) as last_at
    from messages
    where user_id is not null
    group by user_id
) m on m.user_id = u.id
set u.message_count = m.n,
    u.last_seen_at  = greatest(u.first_seen_at, m.last_at);
