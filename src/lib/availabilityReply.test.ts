import { describe, expect, it } from 'vitest'
import { classifyItems, formatAvailabilityReply, type ItemStatus } from './availabilityReply'

describe('classifyItems', () => {
  it('marks booked, locked and free items; booked wins over locked', () => {
    const items = [
      { _id: 'a', name: 'A' },
      { _id: 'b', name: 'B' },
      { _id: 'c', name: 'C' },
      { _id: 'd' },
    ]
    expect(classifyItems(items, new Set(['a', 'b']), [{ id: 'b', reason: 'ซ่อม' }, { id: 'c', reason: 'ซ่อม' }])).toEqual([
      { name: 'A', status: 'booked' },
      { name: 'B', status: 'booked' },
      { name: 'C', status: 'locked', reason: 'ซ่อม' },
      { name: 'd', status: 'free' },
    ])
  })
})

describe('formatAvailabilityReply', () => {
  const rooms: ItemStatus[] = [
    { name: 'ห้อง 10', status: 'free' },
    { name: 'ห้อง 2', status: 'free' },
    { name: 'โดม', status: 'booked' },
    { name: 'บ้านไม้', status: 'locked', reason: 'ซ่อม' },
  ]

  it('lists one night with free rooms first, in natural order', () => {
    expect(formatAvailabilityReply({ checkIn: '2026-12-19', checkOut: '2026-12-20' }, rooms, [])).toBe(
      [
        '📅 คืนวันเสาร์ที่ 19 ธ.ค. 2569',
        'เช็คอิน ส. 19 ธ.ค. → เช็คเอาท์ อา. 20 ธ.ค.',
        '',
        '🏠 ห้องพัก ว่าง 2/4 ห้อง',
        '✅ ห้อง 2',
        '✅ ห้อง 10',
        '❌ ไม่ว่าง: โดม',
        '🔒 ล็อค: บ้านไม้ (ซ่อม)',
      ].join('\n')
    )
  })

  it('says a range must be free every night, and shows camping blocks', () => {
    const text = formatAvailabilityReply({ checkIn: '2026-12-20', checkOut: '2026-12-22' }, [], [{ name: 'A1', status: 'booked' }])
    expect(text.split('\n')).toEqual([
      '📅 2 คืน (ต้องว่างทุกคืน)',
      'เช็คอิน อา. 20 ธ.ค. → เช็คเอาท์ อ. 22 ธ.ค.',
      '',
      '⛺ บล็อคกางเต๊นท์ ว่าง 0/1 บล็อค',
      '✅ ไม่มีที่ว่าง',
      '❌ ไม่ว่าง: A1',
    ])
  })
})
