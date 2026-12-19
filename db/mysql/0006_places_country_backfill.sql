-- 도시 사전(city-table.ts)의 나라 코드를 이미 등록된 도시 행에 채운다.
--
-- 사전 경로로 등록된 도시는 country_code 가 비어 있었다(사전에 국내 21곳만 나라가 있었고,
-- 그마저 DB 에 쓰지 않았다). 관리 화면의 나라 → 도시 고르기가 이 칸으로 묶는다.
--
-- ⚠️ 빈 칸만 채운다(country_code is null). 모델이 채운 값·손으로 고친 값은 건드리지 않는다.
--    다시 돌아도 같은 결과라 중간에 끊겨도 안전하다.
-- 이후 사전 경로로 새로 들어오는 도시는 등록할 때 나라가 같이 들어간다(places.service draftFromTable).

update places set country_code = 'AE' where kind = 'city' and country_code is null and slug in ('abu-dhabi', 'dubai');
update places set country_code = 'AR' where kind = 'city' and country_code is null and slug in ('buenos-aires');
update places set country_code = 'AT' where kind = 'city' and country_code is null and slug in ('hallstatt', 'innsbruck', 'salzburg', 'vienna');
update places set country_code = 'AU' where kind = 'city' and country_code is null and slug in ('adelaide', 'brisbane', 'cairns', 'gold-coast', 'melbourne', 'perth', 'sydney');
update places set country_code = 'BE' where kind = 'city' and country_code is null and slug in ('bruges', 'brussels');
update places set country_code = 'BR' where kind = 'city' and country_code is null and slug in ('rio-de-janeiro', 'sao-paulo');
update places set country_code = 'CA' where kind = 'city' and country_code is null and slug in ('calgary', 'montreal', 'ottawa', 'quebec', 'toronto', 'vancouver');
update places set country_code = 'CH' where kind = 'city' and country_code is null and slug in ('geneva', 'interlaken', 'lucerne', 'zermatt', 'zurich');
update places set country_code = 'CL' where kind = 'city' and country_code is null and slug in ('santiago');
update places set country_code = 'CN' where kind = 'city' and country_code is null and slug in ('beijing', 'chengdu', 'chongqing', 'guangzhou', 'hangzhou', 'harbin', 'nanjing', 'qingdao', 'shanghai', 'shenzhen', 'xian');
update places set country_code = 'CZ' where kind = 'city' and country_code is null and slug in ('prague');
update places set country_code = 'DE' where kind = 'city' and country_code is null and slug in ('berlin', 'cologne', 'dresden', 'frankfurt', 'hamburg', 'munich');
update places set country_code = 'DK' where kind = 'city' and country_code is null and slug in ('copenhagen');
update places set country_code = 'EE' where kind = 'city' and country_code is null and slug in ('tallinn');
update places set country_code = 'EG' where kind = 'city' and country_code is null and slug in ('cairo');
update places set country_code = 'ES' where kind = 'city' and country_code is null and slug in ('barcelona', 'granada', 'madrid', 'seville', 'valencia');
update places set country_code = 'FI' where kind = 'city' and country_code is null and slug in ('helsinki');
update places set country_code = 'FR' where kind = 'city' and country_code is null and slug in ('bordeaux', 'lyon', 'marseille', 'nice', 'paris', 'strasbourg');
update places set country_code = 'GB' where kind = 'city' and country_code is null and slug in ('edinburgh', 'london', 'manchester');
update places set country_code = 'GR' where kind = 'city' and country_code is null and slug in ('athens', 'mykonos', 'santorini');
update places set country_code = 'HK' where kind = 'city' and country_code is null and slug in ('hong-kong');
update places set country_code = 'HR' where kind = 'city' and country_code is null and slug in ('dubrovnik', 'zagreb');
update places set country_code = 'HU' where kind = 'city' and country_code is null and slug in ('budapest');
update places set country_code = 'ID' where kind = 'city' and country_code is null and slug in ('bali', 'jakarta', 'lombok', 'yogyakarta');
update places set country_code = 'IE' where kind = 'city' and country_code is null and slug in ('dublin');
update places set country_code = 'IL' where kind = 'city' and country_code is null and slug in ('tel-aviv');
update places set country_code = 'IN' where kind = 'city' and country_code is null and slug in ('delhi', 'mumbai');
update places set country_code = 'IS' where kind = 'city' and country_code is null and slug in ('reykjavik');
update places set country_code = 'IT' where kind = 'city' and country_code is null and slug in ('bologna', 'cinque-terre', 'florence', 'milan', 'naples', 'pisa', 'rome', 'sicily', 'venice', 'verona');
update places set country_code = 'JP' where kind = 'city' and country_code is null and slug in ('aomori', 'beppu', 'biei', 'chitose', 'fukuoka', 'furano', 'hakodate', 'hakone', 'hiroshima', 'ishigaki', 'kagoshima', 'kanazawa', 'kawaguchiko', 'kitakyushu', 'kobe', 'kumamoto', 'kyoto', 'matsuyama', 'miyakojima', 'nagasaki', 'nagoya', 'nara', 'nikko', 'oita', 'okinawa', 'osaka', 'otaru', 'sapporo', 'sendai', 'shimonoseki', 'shizuoka', 'takamatsu', 'tokyo', 'tokyo-disney', 'yokohama', 'yufuin');
update places set country_code = 'KH' where kind = 'city' and country_code is null and slug in ('phnom-penh', 'siem-reap');
update places set country_code = 'KR' where kind = 'city' and country_code is null and slug in ('andong', 'boryeong', 'busan', 'daegu', 'daejeon', 'damyang', 'gangneung', 'gapyeong', 'geoje', 'gwangju', 'gyeongju', 'incheon', 'jeju', 'jeonju', 'namhae', 'pohang', 'seoul', 'sokcho', 'tongyeong', 'ulsan', 'yeosu');
update places set country_code = 'LA' where kind = 'city' and country_code is null and slug in ('luang-prabang', 'vientiane');
update places set country_code = 'LK' where kind = 'city' and country_code is null and slug in ('colombo');
update places set country_code = 'LU' where kind = 'city' and country_code is null and slug in ('luxembourg');
update places set country_code = 'MA' where kind = 'city' and country_code is null and slug in ('marrakesh');
update places set country_code = 'MM' where kind = 'city' and country_code is null and slug in ('yangon');
update places set country_code = 'MN' where kind = 'city' and country_code is null and slug in ('ulaanbaatar');
update places set country_code = 'MO' where kind = 'city' and country_code is null and slug in ('macau');
update places set country_code = 'MT' where kind = 'city' and country_code is null and slug in ('malta');
update places set country_code = 'MV' where kind = 'city' and country_code is null and slug in ('maldives');
update places set country_code = 'MX' where kind = 'city' and country_code is null and slug in ('cancun', 'mexico-city');
update places set country_code = 'MY' where kind = 'city' and country_code is null and slug in ('johor-bahru', 'kota-kinabalu', 'kuala-lumpur', 'langkawi', 'penang');
update places set country_code = 'NL' where kind = 'city' and country_code is null and slug in ('amsterdam');
update places set country_code = 'NO' where kind = 'city' and country_code is null and slug in ('oslo');
update places set country_code = 'NP' where kind = 'city' and country_code is null and slug in ('kathmandu');
update places set country_code = 'NZ' where kind = 'city' and country_code is null and slug in ('auckland', 'christchurch', 'queenstown', 'wellington');
update places set country_code = 'PE' where kind = 'city' and country_code is null and slug in ('cusco', 'lima');
update places set country_code = 'PH' where kind = 'city' and country_code is null and slug in ('bohol', 'boracay', 'cebu', 'clark', 'manila', 'palawan');
update places set country_code = 'PL' where kind = 'city' and country_code is null and slug in ('krakow', 'warsaw');
update places set country_code = 'PT' where kind = 'city' and country_code is null and slug in ('lisbon', 'porto');
update places set country_code = 'QA' where kind = 'city' and country_code is null and slug in ('doha');
update places set country_code = 'RU' where kind = 'city' and country_code is null and slug in ('moscow', 'vladivostok');
update places set country_code = 'SE' where kind = 'city' and country_code is null and slug in ('stockholm');
update places set country_code = 'SG' where kind = 'city' and country_code is null and slug in ('singapore');
update places set country_code = 'TH' where kind = 'city' and country_code is null and slug in ('bangkok', 'chiang-mai', 'hua-hin', 'koh-samui', 'krabi', 'pattaya', 'phuket');
update places set country_code = 'TR' where kind = 'city' and country_code is null and slug in ('istanbul');
update places set country_code = 'TW' where kind = 'city' and country_code is null and slug in ('hualien', 'kaohsiung', 'taichung', 'tainan', 'taipei');
update places set country_code = 'US' where kind = 'city' and country_code is null and slug in ('anchorage', 'atlanta', 'austin', 'boston', 'chicago', 'dallas', 'denver', 'guam', 'hawaii', 'houston', 'las-vegas', 'los-angeles', 'miami', 'new-orleans', 'new-york', 'orlando', 'philadelphia', 'portland', 'saipan', 'san-diego', 'san-francisco', 'seattle', 'washington');
update places set country_code = 'VN' where kind = 'city' and country_code is null and slug in ('da-lat', 'danang', 'ha-long', 'hanoi', 'ho-chi-minh', 'hoi-an', 'nha-trang', 'phu-quoc', 'sapa');

-- 세부 지역(도톤보리 → 오사카)은 부모 도시의 나라를 따른다.
update places c join places p on p.id = c.parent_id
   set c.country_code = p.country_code
 where c.country_code is null and p.country_code is not null;
