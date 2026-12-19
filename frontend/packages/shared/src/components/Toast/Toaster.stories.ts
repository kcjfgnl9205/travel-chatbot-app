import { useToast } from '../../composables/useToast'

import Toaster from './Toaster.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Toaster',
  component: Toaster,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          '앱 루트에 한 번만 둔다. 띄우는 쪽은 `useToast()` 를 부르면 되고, 위치를 바꾸려면 `class` 를 넘긴다.',
      },
    },
  },
} satisfies Meta<typeof Toaster>

export default meta
type Story = StoryObj<typeof meta>

/** 버튼을 눌러 네 변형을 띄워 본다. */
export const Playground: Story = {
  render: () => ({
    components: { Toaster },
    setup() {
      const toast = useToast()
      return { toast }
    },
    template: `
      <div class="flex gap-2">
        <button class="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white" @click="toast.success('저장했습니다')">success</button>
        <button class="rounded-md bg-red-600 px-3 py-2 text-sm text-white" @click="toast.error('삭제에 실패했습니다', { description: '권한이 없습니다' })">error</button>
        <button class="rounded-md bg-amber-500 px-3 py-2 text-sm text-white" @click="toast.warning('세션이 곧 만료됩니다')">warning</button>
        <button class="rounded-md bg-slate-600 px-3 py-2 text-sm text-white" @click="toast.info('새 버전이 있습니다')">info</button>
        <button class="rounded-md border border-slate-300 px-3 py-2 text-sm" @click="toast.clear()">clear</button>
      </div>
      <Toaster />
    `,
  }),
}

/** 자동으로 닫히지 않는 토스트 — `duration: 0`. */
export const StaysUntilClosed: Story = {
  render: () => ({
    components: { Toaster },
    setup() {
      const toast = useToast()
      return { toast }
    },
    template: `
      <button class="rounded-md bg-slate-600 px-3 py-2 text-sm text-white"
        @click="toast.info('닫기 전까지 남아 있습니다', { duration: 0 })">띄우기</button>
      <Toaster />
    `,
  }),
}
