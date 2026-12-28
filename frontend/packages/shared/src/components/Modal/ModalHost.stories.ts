import { useModal } from '../../composables/useModal'

import Modal from './Modal.vue'
import ModalHost from './ModalHost.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/ModalHost',
  component: ModalHost,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          '앱 루트에 한 번만 둔다. 화면·컴포저블은 `useModal().open(Component, props)` 로 열고, 확인 모달은 `await confirm()` 로 답을 기다린다.',
      },
    },
  },
} satisfies Meta<typeof ModalHost>

export default meta
type Story = StoryObj<typeof meta>

/** 임의의 컴포넌트를 코드에서 연다 — 부모에 마크업을 두지 않는다. */
export const OpenByCode: Story = {
  render: () => ({
    components: { ModalHost },
    setup() {
      const modal = useModal()
      const Example = {
        components: { Modal },
        props: { name: { type: String, default: '' } },
        emits: ['update:open'],
        template: `
          <Modal :open="true" title="유저 수정" @update:open="(v) => $emit('update:open', v)">
            <p class="text-sm text-slate-600">{{ name }} 님의 정보를 고칩니다.</p>
          </Modal>`,
      }
      return {
        openExample: () => modal.open(Example, { name: '홍길동' }),
      }
    },
    template: `
      <button class="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white" @click="openExample">모달 열기</button>
      <ModalHost />`,
  }),
}

/** `await confirm()` — 답이 돌아올 때까지 기다린다. */
export const AwaitConfirm: Story = {
  render: () => ({
    components: { ModalHost },
    setup() {
      const modal = useModal()
      return {
        ask: async () => {
          const ok = await modal.confirm({
            title: '이 항목을 삭제할까요?',
            description: '되돌릴 수 없습니다.',
            confirmText: '삭제',
            variant: 'danger',
          })
          window.alert(ok ? '삭제했습니다' : '취소했습니다')
        },
      }
    },
    template: `
      <button class="rounded-md bg-red-600 px-3 py-2 text-sm text-white" @click="ask">삭제</button>
      <ModalHost />`,
  }),
}
