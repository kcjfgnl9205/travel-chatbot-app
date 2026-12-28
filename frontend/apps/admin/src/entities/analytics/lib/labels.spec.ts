import { describe, expect, it } from 'vitest'

import { DOMAIN_LABELS, OUTCOME_LABELS, labelOf, outcomeTone } from './labels'

describe('labelOf', () => {
  it('translates a known key', () => {
    expect(labelOf(OUTCOME_LABELS, 'not_understood')).toBe('이해 못 함')
    expect(labelOf(DOMAIN_LABELS, 'hotel')).toBe('호텔')
  })

  it('shows an unknown key as-is and a dash for empty values', () => {
    expect(labelOf(DOMAIN_LABELS, 'cruise')).toBe('cruise')
    expect(labelOf(DOMAIN_LABELS, null)).toBe('—')
  })
})

describe('outcomeTone', () => {
  it('highlights outcomes that need attention', () => {
    expect(outcomeTone('not_understood')).toBe('danger')
    expect(outcomeTone('route_problem')).toBe('warning')
    expect(outcomeTone('search')).toBe('success')
    expect(outcomeTone('usage_guide')).toBe('neutral')
  })
})
