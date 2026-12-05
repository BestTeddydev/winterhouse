import { describe, expect, it } from 'vitest'
import { fallsOnWeekend, holidaysByMonth, holidayYears } from './holidayList'

const holidays = [
  { date: '2026-12-31', name: 'วันสิ้นปี' },
  { date: '2026-12-05', name: 'วันพ่อแห่งชาติ' },
  { date: '2026-05-04', name: 'วันฉัตรมงคล' },
  { date: '2027-01-01', name: 'วันขึ้นปีใหม่' },
]

describe('holiday list', () => {
  it('offers the years with holidays plus this year and next', () => {
    expect(holidayYears(holidays, 2026)).toEqual([2026, 2027])
    expect(holidayYears([], 2028)).toEqual([2028, 2029])
    expect(holidayYears(holidays, 2029)).toEqual([2026, 2027, 2029, 2030])
  })

  it('groups one year by month in date order', () => {
    expect(holidaysByMonth(holidays, 2026)).toEqual([
      ['2026-05', [holidays[2]]],
      ['2026-12', [holidays[1], holidays[0]]],
    ])
    expect(holidaysByMonth(holidays, 2028)).toEqual([])
  })

  it('spots holidays on Saturday or Sunday', () => {
    expect(fallsOnWeekend('2026-12-05')).toBe(true) // Saturday
    expect(fallsOnWeekend('2026-12-07')).toBe(false) // Monday
  })
})
