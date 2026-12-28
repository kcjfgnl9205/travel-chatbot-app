import Button from '../Button/Button.vue'

import Modal from './Modal.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Modal',
  component: Modal,
  tags: ['autodocs'],
  argTypes: {
    title: { control: 'text' },
    description: { control: 'text' },
  },
  render: (args) => ({
    components: { Modal, Button },
    setup: () => ({ args }),
    template: `
      <Modal v-bind="args">
        <template #trigger>
          <Button>모달 열기</Button>
        </template>
        <p class="text-sm text-slate-600">
          내용은 소비자가 자유롭게 구성합니다.
        </p>
      </Modal>
    `,
  }),
} satisfies Meta<typeof Modal>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { title: '제목', description: '설명 텍스트입니다.' },
}
export const TitleOnly: Story = { args: { title: '제목만' } }
