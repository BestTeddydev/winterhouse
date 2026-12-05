import { BUILT_IN_HOLIDAYS, BUILT_IN_HOLIDAY_DATES } from '@/lib/holidays'
import Holiday from '@/models/Holiday'
import { conflict, findOr404 } from '../errors'
import type { HolidayInput } from '../schemas/holidays'

const HOLIDAY_NOT_FOUND = 'ไม่พบวันหยุด'

type StoredHoliday = { _id: string; date: string; name: string }

const storedHolidays = () => Holiday.find({}).sort({ date: 1 }).lean().exec() as Promise<StoredHoliday[]>

/** Holiday dates used for pricing: the managed list, or the built-in one until staff have imported or added any */
export async function holidayDates(): Promise<ReadonlySet<string>> {
  const stored = (await Holiday.find({}).select('date').lean().exec()) as Array<{ date: string }>
  return stored.length ? new Set(stored.map((h) => h.date)) : BUILT_IN_HOLIDAY_DATES
}

/** `builtIn`: nothing managed yet, so the built-in list (without ids) is what prices use */
export async function listHolidays() {
  const stored = await storedHolidays()
  return stored.length ? { builtIn: false, holidays: stored } : { builtIn: true, holidays: BUILT_IN_HOLIDAYS }
}

/** Adds the built-in holidays whose dates aren't in the managed list yet */
export async function importBuiltInHolidays() {
  const taken = new Set((await storedHolidays()).map((h) => h.date))
  const missing = BUILT_IN_HOLIDAYS.filter((h) => !taken.has(h.date))
  await Promise.all(missing.map((h) => Holiday.create(h)))
  return { imported: missing.length }
}

async function assertDateFree(date: string, exceptId?: string) {
  const existing = (await Holiday.findOne({ date }).lean().exec()) as StoredHoliday | null
  if (existing && existing._id !== exceptId) throw conflict(`วันที่ ${date} มีอยู่แล้ว (${existing.name})`)
}

export async function createHoliday(input: HolidayInput) {
  // The first managed holiday replaces the built-in list: keep those holidays too
  if (!(await Holiday.countDocuments({}))) await importBuiltInHolidays()
  await assertDateFree(input.date)
  return Holiday.create(input)
}

export async function updateHoliday(id: string, input: Partial<HolidayInput>) {
  if (input.date) await assertDateFree(input.date, id)
  return findOr404(Holiday.findByIdAndUpdate(id, input, { new: true, runValidators: true }), HOLIDAY_NOT_FOUND)
}

export const deleteHoliday = (id: string) => findOr404(Holiday.findByIdAndDelete(id), HOLIDAY_NOT_FOUND)
