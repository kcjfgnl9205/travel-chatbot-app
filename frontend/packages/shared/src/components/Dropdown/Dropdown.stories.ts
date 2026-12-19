import Button from '../Button/Button.vue'

import Dropdown from './Dropdown.vue'
import DropdownItem from './DropdownItem.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Dropdown',
  component: Dropdown,
  tags: ['autodocs'],
  argTypes: {
    align: { control: 'select', options: ['start', 'center', 'end'] },
  },
  render: (args) => ({
    components: { Dropdown, DropdownItem, Button },
    setup: () => ({ args }),
    template: `
      <Dropdown v-bind="args">
        <template #trigger>
          <Button variant="secondary">메뉴 ▾</Button>
        </template>
        <DropdownItem>프로필</DropdownItem>
        <DropdownItem>설정</DropdownItem>
        <DropdownItem>로그아웃</DropdownItem>
      </Dropdown>
    `,
  }),
} satisfies Meta<typeof Dropdown>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { align: 'start' } }
export const AlignEnd: Story = { args: { align: 'end' } }
