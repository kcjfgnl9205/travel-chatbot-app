import { ref } from 'vue'

import Button from '../Button/Button.vue'

import ConfirmModal from './ConfirmModal.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/ConfirmModal',
  component: ConfirmModal,
  tags: ['autodocs'],
  argTypes: {
    mode: { control: 'select', options: ['confirm', 'alert'] },
    variant: { control: 'select', options: ['primary', 'danger'] },
    title: { control: 'text' },
    description: { control: 'text' },
    confirmText: { control: 'text' },
    cancelText: { control: 'text' },
  },
  render: (args) => ({
    components: { ConfirmModal, Button },
    setup: () => {
      const open = ref(false)
      return { args, open }
    },
    template: `
      <div>
        <Button @click="open = true">모달 열기</Button>
        <ConfirmModal v-bind="args" v-model:open="open" />
      </div>
    `,
  }),
} satisfies Meta<typeof ConfirmModal>

export default meta
type Story = StoryObj<typeof meta>

export const Confirm: Story = {
  args: {
    mode: 'confirm',
    title: '삭제하시겠습니까?',
    description: '이 작업은 되돌릴 수 없습니다.',
  },
}
export const DangerConfirm: Story = {
  args: {
    mode: 'confirm',
    variant: 'danger',
    title: '계정을 삭제하시겠습니까?',
    confirmText: '삭제',
  },
}
export const Alert: Story = {
  args: { mode: 'alert', title: '저장 완료', description: '변경사항이 저장되었습니다.' },
}
