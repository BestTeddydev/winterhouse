import { describe, expect, it } from 'vitest'
import { clampNumber, inBounds, isNumberDraft, parseNumberDraft } from './numberInput'

describe('number field drafts', () => {
  it('lets the field be emptied while typing', () => {
    expect(isNumberDraft('')).toBe(true)
    expect(parseNumberDraft('')).toBeNull()
  })

  it('accepts digits, and one decimal point only when decimals are allowed', () => {
    expect(isNumberDraft('13')).toBe(true)
    expect(isNumberDraft('1.5')).toBe(false)
    expect(isNumberDraft('1.5', true)).toBe(true)
    expect(isNumberDraft('1.', true)).toBe(true)
    expect(isNumberDraft('1.2.3', true)).toBe(false)
    expect(isNumberDraft('-1')).toBe(false)
    expect(isNumberDraft('1e3')).toBe(false)
  })

  it('parses finished drafts', () => {
    expect(parseNumberDraft('3')).toBe(3)
    expect(parseNumberDraft('2.5')).toBe(2.5)
    expect(parseNumberDraft('.')).toBeNull()
  })

  it('clamps to the bounds', () => {
    expect(clampNumber(0, { min: 1 })).toBe(1)
    expect(clampNumber(12, { min: 1, max: 10 })).toBe(10)
    expect(clampNumber(5, {})).toBe(5)
  })

  it('holds numbers outside the bounds until blur', () => {
    expect(inBounds(1, { min: 2 })).toBe(false)
    expect(inBounds(12, { min: 2, max: 20 })).toBe(true)
  })
})
