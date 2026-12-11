// The reply to "ห้องว่าง ..." in the staff LINE group: free, booked and locked rooms/camping blocks for a stay

import { nightsBetween } from '@/lib/availabilityCommand'

export type ItemStatus = { name: string; status: 'free' | 'booked' | 'locked'; reason?: string }

/** Free for every night, booked by any occupying booking, or locked by staff (booked wins over locked) */
export function classifyItems(
  items: Array<{ _id: string; name?: string }>,
  occupiedIds: ReadonlySet<string>,
  locks: Array<{ id: string; reason?: string }>
): ItemStatus[] {
  return items.map((item) => {
    const name = item.name || item._id
    if (occupiedIds.has(item._id)) return { name, status: 'booked' }
    const lock = locks.find((l) => l.id === item._id)
    return lock ? { name, status: 'locked', reason: lock.reason } : { name, status: 'free' }
  })
}

/** "ส. 20 ธ.ค." for a "YYYY-MM-DD" key; long: "วันเสาร์ที่ 20 ธ.ค. 2569" */
const dayLabel = (key: string, long = false) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString('th-TH', {
    timeZone: 'UTC',
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: 'short',
    ...(long && { year: 'numeric' }),
  })

const byName = (a: ItemStatus, b: ItemStatus) => a.name.localeCompare(b.name, 'th', { numeric: true })

function section(title: string, unit: string, items: ItemStatus[]): string[] {
  const sorted = [...items].sort(byName)
  const free = sorted.filter((i) => i.status === 'free')
  const booked = sorted.filter((i) => i.status === 'booked')
  const locked = sorted.filter((i) => i.status === 'locked')
  const lines = [`${title} ว่าง ${free.length}/${items.length} ${unit}`]
  lines.push(...(free.length ? free.map((i) => `✅ ${i.name}`) : ['✅ ไม่มีที่ว่าง']))
  if (booked.length) lines.push(`❌ ไม่ว่าง: ${booked.map((i) => i.name).join(', ')}`)
  if (locked.length) lines.push(`🔒 ล็อค: ${locked.map((i) => (i.reason ? `${i.name} (${i.reason})` : i.name)).join(', ')}`)
  return lines
}

export function formatAvailabilityReply(
  stay: { checkIn: string; checkOut: string },
  rooms: ItemStatus[],
  campingBlocks: ItemStatus[]
): string {
  const nights = nightsBetween(stay.checkIn, stay.checkOut)
  const lines = [
    nights === 1 ? `📅 คืน${dayLabel(stay.checkIn, true)}` : `📅 ${nights} คืน (ต้องว่างทุกคืน)`,
    `เช็คอิน ${dayLabel(stay.checkIn)} → เช็คเอาท์ ${dayLabel(stay.checkOut)}`,
  ]
  if (rooms.length) lines.push('', ...section('🏠 ห้องพัก', 'ห้อง', rooms))
  if (campingBlocks.length) lines.push('', ...section('⛺ บล็อคกางเต๊นท์', 'บล็อค', campingBlocks))
  if (!rooms.length && !campingBlocks.length) lines.push('', 'ยังไม่มีห้องพักหรือบล็อคกางเต๊นท์ที่เปิดใช้งาน')
  return lines.join('\n')
}
