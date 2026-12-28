import Button from '../Button/Button.vue'

import Tooltip from './Tooltip.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Tooltip',
  component: Tooltip,
  tags: ['autodocs'],
  argTypes: {
    text: { control: 'text' },
    side: { control: 'select', options: ['top', 'right', 'bottom', 'left'] },
    delayDuration: { control: 'number' },
  },
  render: (args) => ({
    components: { Tooltip, Button },
    setup: () => ({ args }),
    template: `
      <div class="flex justify-center p-10">
        <Tooltip v-bind="args">
          <Button variant="ghost">마우스를 올려보세요</Button>
        </Tooltip>
      </div>
    `,
  }),
} satisfies Meta<typeof Tooltip>

export default meta
type Story = StoryObj<typeof meta>

export const Top: Story = { args: { text: '도움말 텍스트', side: 'top' } }
export const Right: Story = { args: { text: '오른쪽 툴팁', side: 'right' } }
export const Bottom: Story = { args: { text: '아래쪽 툴팁', side: 'bottom' } }
