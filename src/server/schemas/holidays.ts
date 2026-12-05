import { z } from 'zod'
import { isHolidayDateKey } from '@/lib/holidays'

export const holidaySchema = z.object({
  date: z.string({ message: 'ต้องระบุวันที่' }).trim().refine(isHolidayDateKey, 'รูปแบบวันที่ไม่ถูกต้อง'),
  name: z.string({ message: 'ต้องระบุชื่อวันหยุด' }).trim().min(1, 'ต้องระบุชื่อวันหยุด').max(100, 'ชื่อวันหยุดยาวเกินไป'),
})
export const holidayUpdateSchema = holidaySchema.partial()

export type HolidayInput = z.infer<typeof holidaySchema>
