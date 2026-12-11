// "ห้องว่าง ..." asked in the staff LINE group: which stay it means.
// Dates are Thai calendar dates as "YYYY-MM-DD" (bookings store them as UTC midnight of that date).

export const AVAILABILITY_COMMAND = 'ห้องว่าง'
export const MAX_ASKED_NIGHTS = 31

export type AvailabilityCommand = { checkIn: string; checkOut: string } | { error: string }

export const AVAILABILITY_USAGE = [
  'พิมพ์ "ห้องว่าง" ตามด้วยวันที่ เช่น',
  '• ห้องว่าง (คืนนี้)',
  '• ห้องว่าง พรุ่งนี้',
  '• ห้องว่าง 20/12',
  '• ห้องว่าง 20 ธ.ค.',
  '• ห้องว่าง 20/12-22/12 (หลายคืน)',
].join('\n')

const DAY_MS = 24 * 60 * 60 * 1000
const SHORT_MONTHS = ['มค', 'กพ', 'มีค', 'เมย', 'พค', 'มิย', 'กค', 'สค', 'กย', 'ตค', 'พย', 'ธค']
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
// Words people add around the date ("ห้องว่างไหม", "ห้องว่าง วันที่ 20/12 บ้างครับ")
const FILLER = /ไหม|มั้ย|มั๊ย|บ้าง|ครับ|ค่ะ|คะ|นะ|คืนวันที่|วันที่|\?/g

export const addDays = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
export const nightsBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

/** "D/M[/Y]" or "D <Thai month>[ Y]"; years may be Buddhist (2569, 69) or Christian (2026) */
interface DatePart {
  day: number
  month?: number
  year?: number
}

function christianYear(text: string): number | undefined {
  const y = Number(text)
  if (text.length === 4) return y > 2400 ? y - 543 : y
  if (text.length === 2) return y >= 50 ? 2500 + y - 543 : 2000 + y
  return undefined
}

function parsePart(text: string): DatePart | null {
  const t = text.trim()
  const numeric = t.match(/^(\d{1,2})(?:\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2}|\d{4}))?)?$/)
  if (numeric) {
    return { day: Number(numeric[1]), month: numeric[2] ? Number(numeric[2]) : undefined, year: numeric[3] ? christianYear(numeric[3]) : undefined }
  }
  const named = t.match(/^(\d{1,2})\s*([ก-ฮะ-์.]+)\s*(\d{2}|\d{4})?$/)
  if (named) {
    const name = named[2].replace(/\./g, '')
    const index = SHORT_MONTHS.includes(name) ? SHORT_MONTHS.indexOf(name) : MONTHS.indexOf(name)
    if (index < 0) return null
    return { day: Number(named[1]), month: index + 1, year: named[3] ? christianYear(named[3]) : undefined }
  }
  return null
}

/** "YYYY-MM-DD" when the day exists (no 31/2) */
function dateKey(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : null
}

/**
 * The date a part stands for. Without a year: this year, or next year once the date is more than
 * a month past ("5/1" asked in December); a few days past stays this year so it is reported as past.
 */
function resolve(part: DatePart, today: string, after?: string): string | null {
  if (!part.month) return null
  if (part.year) return dateKey(part.year, part.month, part.day)
  const reference = after ?? today
  const year = Number(reference.slice(0, 4))
  const key = dateKey(year, part.month, part.day)
  if (!key) return dateKey(year + 1, part.month, part.day)
  // The end of a range comes after its start (30/12-2/1); a single date rolls over when long past
  const rollOver = after ? key <= after : nightsBetween(key, today) > 31
  return rollOver ? dateKey(year + 1, part.month, part.day) : key
}

/**
 * null when the text isn't the command (stay silent); otherwise the stay asked about, or an error to reply with.
 * `today` is the Thai date ("YYYY-MM-DD").
 */
export function parseAvailabilityCommand(text: string, today: string): AvailabilityCommand | null {
  const trimmed = text.trim()
  if (!trimmed.startsWith(AVAILABILITY_COMMAND)) return null
  const rest = trimmed.slice(AVAILABILITY_COMMAND.length).replace(FILLER, ' ').replace(/\s+/g, ' ').trim()

  const night = (checkIn: string) => ({ checkIn, checkOut: addDays(checkIn, 1) })
  // "ห้องว่างมีไหม": "มี" only as the whole remainder, it starts มีค / มีนาคม
  if (rest === '' || rest === 'มี' || rest === 'วันนี้' || rest === 'คืนนี้') return night(today)
  if (rest === 'พรุ่งนี้' || rest === 'คืนพรุ่งนี้') return night(addDays(today, 1))
  if (rest === 'มะรืน' || rest === 'มะรืนนี้') return night(addDays(today, 2))

  const [startText, endText, ...extra] = rest.split(/\s*(?:-|–|ถึง)\s*/)
  if (extra.length) return { error: AVAILABILITY_USAGE }
  const start = parsePart(startText)
  const end = endText !== undefined ? parsePart(endText) : null
  if (!start || (endText !== undefined && !end)) return { error: AVAILABILITY_USAGE }

  // "20-22/12": the start takes the end's month and year
  const startDate = resolve(end && !start.month ? { ...start, month: end.month, year: start.year ?? end.year } : start, today)
  if (!startDate) return { error: AVAILABILITY_USAGE }
  if (startDate < today) return { error: `วันที่ ${startDate.split('-').reverse().join('/')} ผ่านมาแล้ว\n\n${AVAILABILITY_USAGE}` }
  if (!end) return night(startDate)

  const endDate = resolve(end, today, startDate)
  if (!endDate) return { error: AVAILABILITY_USAGE }
  if (endDate <= startDate) return { error: 'วันเช็คเอาท์ต้องอยู่หลังวันเช็คอิน' }
  if (nightsBetween(startDate, endDate) > MAX_ASKED_NIGHTS) return { error: `ถามได้ครั้งละไม่เกิน ${MAX_ASKED_NIGHTS} คืน` }
  return { checkIn: startDate, checkOut: endDate }
}
