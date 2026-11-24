// Number fields that can be cleared and retyped (a controlled `parseInt(v) || 1` snaps back to 1)

export interface NumberBounds {
  min?: number
  max?: number
}

/** Whether `text` may stand in the field while typing: digits, and one "." when decimals are allowed */
export function isNumberDraft(text: string, decimal = false): boolean {
  return (decimal ? /^\d*\.?\d*$/ : /^\d*$/).test(text)
}

/** The number a finished draft stands for, or null when it is empty or only "." */
export function parseNumberDraft(text: string): number | null {
  const n = parseFloat(text)
  return Number.isFinite(n) ? n : null
}

export function clampNumber(n: number, { min, max }: NumberBounds): number {
  if (min !== undefined && n < min) return min
  if (max !== undefined && n > max) return max
  return n
}

/** Whether a typed number can be passed on right away; outside the bounds it waits for blur (typing "1" on the way to "12" with min 2) */
export function inBounds(n: number, { min, max }: NumberBounds): boolean {
  return (min === undefined || n >= min) && (max === undefined || n <= max)
}
