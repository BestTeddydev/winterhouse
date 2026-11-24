'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { clampNumber, inBounds, isNumberDraft, parseNumberDraft } from '@/lib/numberInput'

interface Props {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  /** Amount the − / + buttons move by */
  step?: number
  /** Allow decimals (prices, percentages) */
  decimal?: boolean
  /** Show − / + buttons: phones have no spinner on number fields */
  stepper?: boolean
  id?: string
  className?: string
  placeholder?: string
  required?: boolean
  'aria-label'?: string
}

const STEP_BUTTON =
  'shrink-0 w-10 h-10 rounded-lg bg-white text-gray-900 border border-gray-300 flex items-center justify-center hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

/**
 * A number field that keeps what is typed, so it can be cleared and retyped (1 → 3 without typing 13 first).
 * Passes on each valid number as it is typed; on blur an empty or out-of-range value falls back into the bounds.
 */
export default function NumberInput({ value, onChange, min, max, step = 1, decimal = false, stepper = false, className = '', ...rest }: Props) {
  const [draft, setDraft] = useState(String(value))
  const bounds = { min, max }

  // Follow changes from outside (recalculated price, − / + buttons) unless the draft already says the same
  useEffect(() => {
    setDraft((d) => (parseNumberDraft(d) === value ? d : String(value)))
  }, [value])

  const commit = (n: number) => {
    const next = clampNumber(n, bounds)
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  const input = (
    <input
      {...rest}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const text = e.target.value.trim()
        if (!isNumberDraft(text, decimal)) return
        setDraft(text)
        const n = parseNumberDraft(text)
        if (n !== null && inBounds(n, bounds) && n !== value) onChange(n)
      }}
      onBlur={() => commit(parseNumberDraft(draft) ?? min ?? 0)}
      className={`${className} ${stepper ? 'text-center min-w-0' : ''}`}
    />
  )
  if (!stepper) return input

  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="ลด" onClick={() => commit(value - step)} disabled={min !== undefined && value <= min} className={STEP_BUTTON}>
        <Minus size={18} />
      </button>
      {input}
      <button type="button" aria-label="เพิ่ม" onClick={() => commit(value + step)} disabled={max !== undefined && value >= max} className={STEP_BUTTON}>
        <Plus size={18} />
      </button>
    </div>
  )
}
