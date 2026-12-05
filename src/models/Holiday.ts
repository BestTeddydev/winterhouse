import { Document, Schema, model } from '@/lib/odm'

/** A day priced at the holiday rate (วันหยุด), managed by staff */
export interface IHoliday extends Document {
  date: string // "YYYY-MM-DD", Thai calendar date
  name: string
  createdAt: Date
  updatedAt: Date
}

const HolidaySchema = new Schema<IHoliday>({
  date: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
}, {
  timestamps: true,
})

HolidaySchema.index({ date: 1 })

export default model<IHoliday>('Holiday', HolidaySchema)
