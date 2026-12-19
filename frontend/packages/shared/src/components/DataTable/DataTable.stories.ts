import DataTable from './DataTable.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'
import type { Component } from 'vue'

// 제네릭 컴포넌트라 `Meta<typeof DataTable>` 로는 args 타입이 추론되지 않는다 — 템플릿으로 그린다.
const columns = [
  { key: 'name', label: '이름' },
  { key: 'area', label: '지역' },
  { key: 'clicks', label: '클릭', align: 'right' },
]
const rows = [
  { id: 1, name: '오사카성', area: '주오구', clicks: 128 },
  { id: 2, name: '도톤보리', area: '난바', clicks: 96 },
  { id: 3, name: '유니버설 스튜디오', area: null, clicks: 41 },
]

const meta: Meta = {
  title: 'shared/ui/DataTable',
  tags: ['autodocs'],
  render: () => ({
    components: { DataTable: DataTable as Component },
    setup: () => ({ columns, rows }),
    template: '<DataTable :columns="columns" :rows="rows" row-key="id" caption="인기 관광지" />',
  }),
}

export default meta

export const Default: StoryObj = {}
