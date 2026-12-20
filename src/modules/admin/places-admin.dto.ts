import { ApiProperty } from '@nestjs/swagger';

import { PaginationDto } from '../../common/pagination';

export class AdminPlaceDto {
  @ApiProperty({ example: 3 }) id!: number;
  @ApiProperty({ example: '오사카' }) name!: string;
  @ApiProperty({ example: 'osaka' }) slug!: string;
  @ApiProperty({ enum: ['country', 'city', 'area', 'landmark'], description: 'area 는 세부 지역(도톤보리 → 오사카)' })
  kind!: string;
  @ApiProperty({ nullable: true, type: String, example: 'JP' }) countryCode!: string | null;
  @ApiProperty({ example: '일본', description: '나라를 모르면 "나라 미상"' }) country!: string;
  @ApiProperty({ nullable: true, type: String, example: 'KIX' }) iata!: string | null;
  @ApiProperty({ nullable: true, type: Number }) parentId!: number | null;
  @ApiProperty({ nullable: true, type: String, example: '오사카', description: '세부 지역의 부모 도시' })
  parentName!: string | null;
  @ApiProperty({
    description:
      '도시 사전(city-table.ts)에 있는 도시인가. false 면 모델이 등록한 곳이다 — ' +
      '나라·이름이 틀렸을 수 있어 검수 대상이다',
  })
  inDictionary!: boolean;
  @ApiProperty({ description: '이 지역에 등록된 관광지 수' }) attractions!: number;
  @ApiProperty() createdAt!: string;
}

export class AdminPlacePageDto {
  @ApiProperty({ type: [AdminPlaceDto] }) items!: AdminPlaceDto[];
  @ApiProperty({ type: PaginationDto }) pagination!: PaginationDto;
}

export class UpdatePlaceBody {
  @ApiProperty({
    nullable: true,
    type: String,
    example: 'VN',
    description: '나라. 코드(VN)·한국어(베트남)·영문(vietnam). `null` 이면 나라 미상으로 되돌린다',
  })
  countryCode!: string | null;
}
