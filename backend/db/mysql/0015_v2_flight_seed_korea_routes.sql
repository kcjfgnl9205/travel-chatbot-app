-- =============================================================================
-- 한국 전국 공항의 정기 노선에 나오는데 0012 에 없던 도시·공항을 채운다.
--
-- 0012 는 v1 여행지 표에서 옮긴 것이라 "사람들이 놀러 가는 곳" 위주였다. 거기에는
-- 청주·무안·원주 같은 지방 출발 공항이 없고, 톈진·웨이하이·옌타이처럼 노선은 있지만
-- 여행지로 잘 안 꼽는 중국 도시도 빠져 있었다.
--
-- 노선표(0016)가 외래키로 이 표를 보므로 도시·공항이 먼저다.
--
-- ⚠️ 청두는 공항이 둘이 됐다. 솽류(CTU)와 톈푸(TFU)다. 2021 년에 톈푸가 열리면서
--    국제선이 그쪽으로 옮겨갔으므로 `defaultAirport` 를 TFU 로 둔다. 이 한 줄이 없으면
--    `defaultAirport()` 가 코드순 첫 공항을 써서 링크가 솽류로 나간다.
--
-- ⚠️ 디트로이트는 도시 코드(DTT)와 공항 코드(DTW)가 다르다. 미야코지마는 도시가 0012 에
--    이미 있고, 한국 노선이 뜨는 시모지시마(SHI) 공항만 여기서 붙인다. 코드가 엇갈리는
--    곳은 이 둘뿐이니 헷갈리지 말 것.
-- =============================================================================

insert ignore into v2_flight_cities (code, name, aliases, provider_codes) values
    -- 한국 지방 공항
    ('CJJ', '청주', json_array('cheongju'), null),
    ('HIN', '진주', json_array('사천', 'jinju', 'sacheon'), null),
    ('KUV', '군산', json_array('gunsan'), null),
    ('MWX', '무안', json_array('muan'), null),
    ('WJU', '원주', json_array('wonju'), null),
    ('YNY', '양양', json_array('yangyang'), null),

    -- 일본
    ('AKJ', '아사히카와', json_array('asahikawa'), null),
    ('KIJ', '니가타', json_array('niigata'), null),
    ('KMI', '미야자키', json_array('miyazaki'), null),
    ('TOY', '도야마', json_array('toyama'), null),
    ('YGJ', '요나고', json_array('돗토리', 'yonago', 'tottori'), null),

    -- 중국
    ('CSX', '창사', json_array('장사', 'changsha'), null),
    ('DLC', '다롄', json_array('대련', 'dalian'), null),
    ('KMG', '쿤밍', json_array('곤명', 'kunming'), null),
    ('NNG', '난닝', json_array('남녕', 'nanning'), null),
    ('SHE', '선양', json_array('심양', 'shenyang'), null),
    ('TSN', '톈진', json_array('천진', 'tianjin'), null),
    ('WEH', '웨이하이', json_array('위해', 'weihai'), null),
    ('WUH', '우한', json_array('무한', 'wuhan'), null),
    ('XMN', '샤먼', json_array('하문', 'xiamen'), null),
    ('YNT', '옌타이', json_array('연태', 'yantai'), null),

    -- 중앙아시아
    ('ALA', '알마티', json_array('almaty'), null),
    ('TAS', '타슈켄트', json_array('tashkent'), null),

    -- 미주
    ('DTT', '디트로이트', json_array('detroit'), null),
    ('MSP', '미니애폴리스', json_array('미네아폴리스', 'minneapolis'), null);

insert ignore into v2_flight_airports (code, city_code, name, aliases) values
    ('AKJ', 'AKJ', '아사히카와공항', json_array('아사히카와국제공항')),
    ('ALA', 'ALA', '알마티공항', json_array('알마티국제공항')),
    ('CJJ', 'CJJ', '청주공항', json_array('청주국제공항')),
    ('CSX', 'CSX', '창사공항', json_array('창사황화국제공항')),
    ('DLC', 'DLC', '다롄공항', json_array('다롄저우수이쯔국제공항')),
    ('DTW', 'DTT', '디트로이트공항', json_array('디트로이트메트로공항')),
    ('HIN', 'HIN', '사천공항', json_array('진주공항')),
    ('KIJ', 'KIJ', '니가타공항', json_array('니가타국제공항')),
    ('KMG', 'KMG', '쿤밍공항', json_array('쿤밍창수이국제공항')),
    ('KMI', 'KMI', '미야자키공항', json_array('미야자키부겐빌리아공항')),
    ('KUV', 'KUV', '군산공항', json_array('군산국제공항')),
    ('MSP', 'MSP', '미니애폴리스공항', json_array('미니애폴리스세인트폴공항')),
    ('MWX', 'MWX', '무안공항', json_array('무안국제공항')),
    ('NNG', 'NNG', '난닝공항', json_array('난닝우쉬국제공항')),
    ('SHE', 'SHE', '선양공항', json_array('선양타오셴국제공항')),
    ('SHI', 'MMY', '시모지시마공항', json_array('시모지공항', '미야코지마시모지시마공항')),
    ('TAS', 'TAS', '타슈켄트공항', json_array('타슈켄트국제공항')),
    ('TFU', 'CTU', '청두톈푸공항', json_array('톈푸국제공항', '청두천부공항')),
    ('TOY', 'TOY', '도야마공항', json_array('도야마국제공항')),
    ('TSN', 'TSN', '톈진공항', json_array('톈진빈하이국제공항')),
    ('WEH', 'WEH', '웨이하이공항', json_array('웨이하이다수이보공항')),
    ('WJU', 'WJU', '원주공항', json_array('원주국제공항')),
    ('WUH', 'WUH', '우한공항', json_array('우한톈허국제공항')),
    ('XMN', 'XMN', '샤먼공항', json_array('샤먼가오치국제공항')),
    ('YGJ', 'YGJ', '요나고공항', json_array('요나고키타로공항', '돗토리공항')),
    ('YNT', 'YNT', '옌타이공항', json_array('옌타이펑라이국제공항')),
    ('YNY', 'YNY', '양양공항', json_array('양양국제공항'));

-- 공항이 둘이 된 도시의 대표 공항을 박아둔다. 0012 에서 null 이던 자리다.
-- 청두는 2021 년에 톈푸(TFU)가 열리며 국제선이 그쪽으로 갔다.
-- 미야코지마는 시모지시마(SHI)가 붙었지만 대표는 미야코(MMY) 그대로다.
update v2_flight_cities
   set provider_codes = json_object('defaultAirport', 'TFU')
 where code = 'CTU';

update v2_flight_cities
   set provider_codes = json_object('defaultAirport', 'MMY')
 where code = 'MMY';

-- 새로 들어온 도시의 나라. 한국 여섯 곳은 국내선 판정(김포 전환)에 쓰이므로 반드시 있어야 한다.
update v2_flight_cities set country_code = 'KR' where code in ('CJJ', 'HIN', 'KUV', 'MWX', 'WJU', 'YNY');
update v2_flight_cities set country_code = 'JP' where code in ('AKJ', 'KIJ', 'KMI', 'TOY', 'YGJ');
update v2_flight_cities set country_code = 'CN' where code in ('CSX', 'DLC', 'KMG', 'NNG', 'SHE', 'TSN', 'WEH', 'WUH', 'XMN', 'YNT');
update v2_flight_cities set country_code = 'KZ' where code = 'ALA';
update v2_flight_cities set country_code = 'UZ' where code = 'TAS';
update v2_flight_cities set country_code = 'US' where code in ('DTT', 'MSP');
