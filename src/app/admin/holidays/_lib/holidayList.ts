// Grouping and labels of the admin holiday list

import { parseLocalDate } from '@/lib/pricing'

export interface AdminHoliday {
  /** Missing while prices still use the built-in list */
  _id?: string
  date: string
  name: string
}

/** Years to offer: those with holidays, plus this year and next so staff can start a new year */
export function holidayYears(holidays: AdminHoliday[], currentYear: number): number[] {
  const years = new Set([currentYear, currentYear + 1, ...holidays.map((h) => Number(h.date.slice(0, 4)))])
  return [...years].sort((a, b) => a - b)
}

/** The year's holidays by month ("YYYY-MM"), in date order */
export function holidaysByMonth(holidays: AdminHoliday[], year: number): Array<[string, AdminHoliday[]]> {
  const months = new Map<string, AdminHoliday[]>()
  for (const h of [...holidays].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!h.date.startsWith(`${year}-`)) continue
    const month = h.date.slice(0, 7)
    months.set(month, [...(months.get(month) ?? []), h])
  }
  return [...months]
}

/** "วันเสาร์ที่ 5 ธ.ค." */
export const holidayDayLabel = (date: string) =>
  parseLocalDate(date).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' })

/** "ธันวาคม 2569" */
export const monthLabel = (month: string) =>
  parseLocalDate(`${month}-01`).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

/** Saturday and Sunday are priced as weekend anyway; a holiday then often has a substitute day */
export const fallsOnWeekend = (date: string) => [0, 6].includes(parseLocalDate(date).getDay())
