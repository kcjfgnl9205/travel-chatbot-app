import Accordion from './Accordion.vue'
import AccordionItem from './AccordionItem.vue'

import type { Meta, StoryObj } from '@storybook/vue3-vite'

const meta = {
  title: 'shared/ui/Accordion',
  component: Accordion,
  tags: ['autodocs'],
  argTypes: {
    type: { control: 'select', options: ['single', 'multiple'] },
    collapsible: { control: 'boolean' },
  },
  render: (args) => ({
    components: { Accordion, AccordionItem },
    setup: () => ({ args }),
    template: `
      <Accordion v-bind="args">
        <AccordionItem value="a" title="배송은 얼마나 걸리나요?">
          영업일 기준 2~3일 이내에 배송됩니다.
        </AccordionItem>
        <AccordionItem value="b" title="반품이 가능한가요?">
          수령 후 7일 이내 반품 가능합니다.
        </AccordionItem>
        <AccordionItem value="c" title="해외 배송이 되나요?">
          현재는 국내 배송만 지원합니다.
        </AccordionItem>
      </Accordion>
    `,
  }),
} satisfies Meta<typeof Accordion>

export default meta
type Story = StoryObj<typeof meta>

export const Single: Story = { args: { type: 'single', collapsible: true } }
export const Multiple: Story = { args: { type: 'multiple' } }
