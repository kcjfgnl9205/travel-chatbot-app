import Card from './Card.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Card',
  component: Card,
  tags: ['autodocs'],
  args: { title: '일별 추이', description: '발화·클릭 수의 날짜별 흐름' },
  render: (args) => ({
    components: { Card },
    setup: () => ({ args }),
    template: `
      <Card v-bind="args">
        <template #actions><button class="text-sm text-emerald-700">자세히</button></template>
        <p class="text-sm text-slate-600">카드 본문</p>
      </Card>`,
  }),
} satisfies Meta<typeof Card>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithoutHeader: Story = { args: { title: '', description: '' } }
