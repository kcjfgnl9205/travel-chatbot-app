import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'

import Accordion from './Accordion.vue'
import AccordionItem from './AccordionItem.vue'

const Host = defineComponent({
  components: { Accordion, AccordionItem },
  props: { type: { type: String, default: 'single' } },
  template: `
    <Accordion :type="type" :collapsible="true">
      <AccordionItem value="a" title="First question">First answer</AccordionItem>
      <AccordionItem value="b" title="Second question">Second answer</AccordionItem>
    </Accordion>
  `,
})

describe('Accordion', () => {
  it('renders every item trigger title', () => {
    const wrapper = mount(Host)
    expect(wrapper.text()).toContain('First question')
    expect(wrapper.text()).toContain('Second question')
  })

  it('keeps items collapsed initially', () => {
    const wrapper = mount(Host)
    const triggers = wrapper.findAll('button')
    expect(triggers[0]!.attributes('data-state')).toBe('closed')
  })

  it('expands an item when its trigger is clicked', async () => {
    const wrapper = mount(Host)
    const trigger = wrapper.findAll('button')[0]!
    await trigger.trigger('click')
    expect(trigger.attributes('data-state')).toBe('open')
    expect(wrapper.text()).toContain('First answer')
  })
})
