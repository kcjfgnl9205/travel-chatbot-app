import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty } from '@nestjs/swagger';

import { V2FlightsRepository } from '../db/flights.repository';
import { V2_ADMIN_PREFIX, V2Admin } from './crud.controller';

export class V2FlightCountryDto {
  @ApiProperty({
    description: '나라 (ISO 3166-1 alpha-2). **null 은 나라를 정하지 않은 도시들**이다 — 맨 뒤에 온다',
    type: String,
    nullable: true,
    example: 'JP',
  })
  countryCode!: string | null;
  @ApiProperty({ description: '그 나라의 항공 도시 수', example: 12 })
  cityCount!: number;
  @ApiProperty({ description: '그 나라 도시들에 속한 공항 수', example: 18 })
  airportCount!: number;
}

export class V2FlightCountriesDto {
  /** `items` 가 아니다 — 관리 API 에서 `items` 는 페이지를 나눈 목록이라는 뜻이다. 나라는 60개 남짓이라 한 번에 준다. */
  @ApiProperty({ type: [V2FlightCountryDto] }) countries!: V2FlightCountryDto[];
}

/**
 * 항공권 나라 목록 — 관리 화면의 **나라 → 도시** 선택 첫 칸.
 *
 * 다음 칸은 일반 표 API 로 거른다.
 * - 도시: `GET /flight-cities?countryCode=JP` (나라 미정은 `countryCode=null`)
 * - 공항: `GET /flight-airports?cityCode=TYO`
 *
 * ⚠️ 배치 노선·가격은 **도시 코드**로 저장한다. 공항은 고를 값이 아니라 보여줄 값이다 —
 *    나리타를 고르든 하네다를 고르든 TYO 한 줄이 된다.
 */
@Controller(`${V2_ADMIN_PREFIX}/flight-countries`)
@V2Admin('v2 관리 · 항공권')
export class V2FlightCountriesAdminController {
  constructor(private readonly flights: V2FlightsRepository) {}

  @Get()
  @ApiOperation({
    summary: '항공권 나라 목록',
    description:
      '항공 도시가 있는 나라와 도시·공항 수. 나라 이름은 주지 않는다 — 화면에서 ' +
      "`new Intl.DisplayNames(['ko'], { type: 'region' }).of('JP')` 로 \"일본\" 을 얻는다.\n\n" +
      '다음 칸: `GET /flight-cities?countryCode=JP&pageSize=100` → `GET /flight-airports?cityCode=TYO`',
  })
  @ApiOkResponse({ type: V2FlightCountriesDto })
  async list(): Promise<V2FlightCountriesDto> {
    const rows = await this.flights.countries();
    return {
      countries: rows.map((r) => ({
        countryCode: r.country_code,
        cityCount: r.city_count,
        airportCount: r.airport_count,
      })),
    };
  }
}
