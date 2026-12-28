import { ref } from 'vue'

import PaginationBar from './PaginationBar.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/PaginationBar',
  component: PaginationBar,
  tags: ['autodocs'],
  // 실제 화면에서는 usePaginationQuery 가 주소와 맞물려 값을 준다. 스토리에서는 ref 로 대신한다.
  render: (args) => ({
    components: { PaginationBar },
    setup() {
      const page = ref(args.page)
      const pageSize = ref(args.pageSize)
      const totalPages = () => Math.max(1, Math.ceil(args.total / pageSize.value))
      return { args, page, pageSize, totalPages }
    },
    template: `<PaginationBar v-bind="args" v-model:page="page" v-model:page-size="pageSize" :total-pages="totalPages()" />`,
  }),
} satisfies Meta<typeof PaginationBar>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { page: 1, totalPages: 12, pageSize: 20, pageSizeOptions: [20, 50, 100], total: 234 },
}

/** 한 쪽에 다 들어가면 페이지 이동은 숨는다. */
export const SinglePage: Story = {
  args: { page: 1, totalPages: 1, pageSize: 100, pageSizeOptions: [20, 50, 100], total: 60 },
}
