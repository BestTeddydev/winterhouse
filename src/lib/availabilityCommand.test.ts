import { describe, expect, it } from 'vitest'
import { AVAILABILITY_USAGE, parseAvailabilityCommand } from './availabilityCommand'

const TODAY = '2026-12-11'
const ask = (text: string, today = TODAY) => parseAvailabilityCommand(text, today)
const stay = (checkIn: string, checkOut: string) => ({ checkIn, checkOut })

describe('availability command', () => {
  it('ignores messages that are not the command', () => {
    expect(ask('สวัสดีครับ')).toBeNull()
    expect(ask('พรุ่งนี้ห้องว่างไหม')).toBeNull()
    expect(ask('')).toBeNull()
  })

  it('means tonight without a date, also when asked as a question', () => {
    expect(ask('ห้องว่าง')).toEqual(stay('2026-12-11', '2026-12-12'))
    expect(ask('  ห้องว่างไหมครับ?')).toEqual(stay('2026-12-11', '2026-12-12'))
    expect(ask('ห้องว่าง คืนนี้')).toEqual(stay('2026-12-11', '2026-12-12'))
    expect(ask('ห้องว่างมีไหม')).toEqual(stay('2026-12-11', '2026-12-12'))
    expect(ask('ห้องว่าง 5 มี.ค.')).toEqual(stay('2027-03-05', '2027-03-06'))
    expect(ask('ห้องว่าง 5 มีนาคม')).toEqual(stay('2027-03-05', '2027-03-06'))
  })

  it('understands tomorrow and the day after', () => {
    expect(ask('ห้องว่าง พรุ่งนี้')).toEqual(stay('2026-12-12', '2026-12-13'))
    expect(ask('ห้องว่างพรุ่งนี้บ้าง')).toEqual(stay('2026-12-12', '2026-12-13'))
    expect(ask('ห้องว่าง มะรืน')).toEqual(stay('2026-12-13', '2026-12-14'))
  })

  it('reads day/month and Thai month names as one night', () => {
    expect(ask('ห้องว่าง 20/12')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง20/12')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง วันที่ 20 ธ.ค.')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง 20 ธค')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง 3 มกราคม')).toEqual(stay('2027-01-03', '2027-01-04'))
  })

  it('reads Buddhist and Christian years', () => {
    expect(ask('ห้องว่าง 20/12/69')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง 20/12/2569')).toEqual(stay('2026-12-20', '2026-12-21'))
    expect(ask('ห้องว่าง 5 ม.ค. 2570')).toEqual(stay('2027-01-05', '2027-01-06'))
    expect(ask('ห้องว่าง 5/1/2027')).toEqual(stay('2027-01-05', '2027-01-06'))
  })

  it('reads ranges as check-in to check-out', () => {
    expect(ask('ห้องว่าง 20/12-22/12')).toEqual(stay('2026-12-20', '2026-12-22'))
    expect(ask('ห้องว่าง 20 - 22/12')).toEqual(stay('2026-12-20', '2026-12-22'))
    expect(ask('ห้องว่าง 20 ธ.ค. ถึง 22 ธ.ค.')).toEqual(stay('2026-12-20', '2026-12-22'))
    expect(ask('ห้องว่าง 30/12-2/1')).toEqual(stay('2026-12-30', '2027-01-02'))
  })

  it('moves a long-past date without a year to next year', () => {
    expect(ask('ห้องว่าง 5/1')).toEqual(stay('2027-01-05', '2027-01-06'))
    expect(ask('ห้องว่าง 29/2', '2027-12-01')).toEqual(stay('2028-02-29', '2028-03-01'))
  })

  it('says when the date just passed', () => {
    expect(ask('ห้องว่าง 10/12')).toEqual({ error: expect.stringContaining('10/12/2026 ผ่านมาแล้ว') })
    expect(ask('ห้องว่าง 20/12/2025')).toEqual({ error: expect.stringContaining('ผ่านมาแล้ว') })
  })

  it('explains how to ask when the date cannot be read', () => {
    expect(ask('ห้องว่าง 31/2/2027')).toEqual({ error: AVAILABILITY_USAGE })
    expect(ask('ห้องว่าง 20/13')).toEqual({ error: AVAILABILITY_USAGE })
    expect(ask('ห้องว่าง 20')).toEqual({ error: AVAILABILITY_USAGE })
    expect(ask('ห้องว่าง 20 ธันวา')).toEqual({ error: AVAILABILITY_USAGE })
    expect(ask('ห้องว่าง ห้องไหนบ้าง')).toEqual({ error: AVAILABILITY_USAGE })
    expect(ask('ห้องว่าง 1/1-2/1-3/1')).toEqual({ error: AVAILABILITY_USAGE })
  })

  it('rejects ranges that end before they start or are too long', () => {
    expect(ask('ห้องว่าง 22/12/2026-20/12/2026')).toEqual({ error: 'วันเช็คเอาท์ต้องอยู่หลังวันเช็คอิน' })
    expect(ask('ห้องว่าง 20/12-25/1')).toEqual({ error: 'ถามได้ครั้งละไม่เกิน 31 คืน' })
  })
})
