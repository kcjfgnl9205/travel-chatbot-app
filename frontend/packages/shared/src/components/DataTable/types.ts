export interface DataTableColumn {
  /** 행 객체의 키. 같은 이름의 슬롯(`#<key>="{ row }"`)으로 칸 내용을 바꿀 수 있다. */
  key: string
  label: string
  /** 숫자 칸은 `right` 로 줄을 맞춘다. */
  align?: 'left' | 'center' | 'right'
  /** 머리·몸통 칸에 함께 붙는 클래스(너비 등) */
  class?: string
}
