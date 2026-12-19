import BarList from './BarList.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/BarList',
  component: BarList,
  tags: ['autodocs'],
  args: {
    items: [
      { label: '검색', value: 812 },
      { label: '더 보기', value: 240 },
      { label: '지역 질문', value: 96 },
      { label: '이해 못 함', value: 41 },
    ],
  },
} satisfies Meta<typeof BarList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Percentages: Story = {
  args: {
    max: 100,
    items: [
      { label: '1번째 줄', value: 12.4, display: '12.4%' },
      { label: '2번째 줄', value: 7.1, display: '7.1%' },
      { label: '3번째 줄', value: 3.9, display: '3.9%' },
    ],
  },
}
