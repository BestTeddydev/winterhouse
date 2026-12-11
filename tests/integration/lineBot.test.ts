import { createHmac } from 'crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as webhookRoute from '@/app/api/line/webhook/route'
import RoomBlock from '@/models/RoomBlock'
import { createBooking, createCampingBlock, createRoom, day } from '../support/factories'
import { call } from '../support/http'
import { lineMock } from '../support/mocks'

const SECRET = 'line-test-secret'
const STAFF_GROUP = 'Cstaff'

/** Sends events to the webhook signed like LINE does */
function deliver(events: unknown[], { secret = SECRET } = {}) {
  const rawBody = JSON.stringify({ destination: 'Ubot', events })
  const signature = createHmac('sha256', secret).update(rawBody).digest('base64')
  return call(webhookRoute.POST, 'POST', { rawBody, headers: { 'x-line-signature': signature, 'content-type': 'application/json' } })
}

const say = (text: string, groupId = STAFF_GROUP) => ({
  type: 'message',
  replyToken: `token-${text}`,
  source: { type: 'group', groupId, userId: 'Ustaff' },
  message: { type: 'text', text },
  deliveryContext: { isRedelivery: false },
})

/** "D/M/YYYY" of a test day offset, as staff would type it */
const typed = (offset: number) => day(offset).split('-').reverse().map(Number).join('/')

const replies = () => lineMock.replyLineMessage.mock.calls.map(([, text]) => text)

describe('LINE webhook: ห้องว่าง in the staff group', () => {
  beforeEach(() => {
    process.env.LINE_MESSAGING_CHANNEL_SECRET = SECRET
    process.env.LINE_STAFF_GROUP_IDS = `Cother, ${STAFF_GROUP}`
  })
  afterEach(() => {
    delete process.env.LINE_MESSAGING_CHANNEL_SECRET
    delete process.env.LINE_STAFF_GROUP_IDS
  })

  it('rejects requests not signed with the Messaging API channel secret', async () => {
    expect((await deliver([say('ห้องว่าง')], { secret: 'login-channel-secret' })).status).toBe(401)
    expect(lineMock.replyLineMessage).not.toHaveBeenCalled()
  })

  it("answers the console's Verify request (no events)", async () => {
    expect((await deliver([])).status).toBe(200)
  })

  it('lists free, booked and locked rooms for the night asked', async () => {
    const free = await createRoom({ name: 'ห้องว่างจริง' })
    const leaving = await createRoom({ name: 'ห้องเช็คเอาท์เช้านั้น' })
    const booked = await createRoom({ name: 'ห้องมีคนพัก' })
    const locked = await createRoom({ name: 'ห้องซ่อม' })
    await createRoom({ name: 'ห้องปิดใช้งาน', isActive: false })
    await createCampingBlock({ name: 'A1' })
    await createBooking({ roomId: booked._id, checkIn: day(9), checkOut: day(11) })
    await createBooking({ roomId: leaving._id, checkIn: day(8), checkOut: day(10) }) // checks out on the day asked
    await createBooking({ roomId: free._id, checkIn: day(9), checkOut: day(11), status: 'CANCELLED' })
    await RoomBlock.create({ roomId: locked._id, startDate: day(10), endDate: day(11), reason: 'ซ่อมหลังคา', isActive: true, createdBy: booked._id })

    expect((await deliver([say(`ห้องว่าง ${typed(10)}`)])).status).toBe(200)

    expect(lineMock.replyLineMessage).toHaveBeenCalledTimes(1)
    expect(lineMock.replyLineMessage.mock.calls[0][0]).toBe(`token-ห้องว่าง ${typed(10)}`)
    const text = replies()[0]
    expect(text).toContain('🏠 ห้องพัก ว่าง 2/4 ห้อง')
    expect(text).toContain('✅ ห้องว่างจริง')
    expect(text).toContain('✅ ห้องเช็คเอาท์เช้านั้น')
    expect(text).toContain('❌ ไม่ว่าง: ห้องมีคนพัก')
    expect(text).toContain('🔒 ล็อค: ห้องซ่อม (ซ่อมหลังคา)')
    expect(text).toContain('⛺ บล็อคกางเต๊นท์ ว่าง 1/1 บล็อค')
    expect(text).not.toContain('ห้องปิดใช้งาน')
  })

  it('counts a room as taken when any night of a range is booked', async () => {
    const room = await createRoom({ name: 'R1' })
    await createBooking({ roomId: room._id, checkIn: day(12), checkOut: day(13) })
    await deliver([say(`ห้องว่าง ${typed(10)}-${typed(14)}`)])
    expect(replies()[0]).toContain('❌ ไม่ว่าง: R1')
    expect(replies()[0]).toContain('4 คืน (ต้องว่างทุกคืน)')
  })

  it('stays silent for ordinary messages, other groups, 1:1 chats and redeliveries', async () => {
    await deliver([
      say('พรุ่งนี้ใครเข้างานบ้าง'),
      say('ห้องว่าง', 'Cstranger'),
      { ...say('ห้องว่าง'), source: { type: 'user', userId: 'Ucustomer' } },
      { ...say('ห้องว่าง'), deliveryContext: { isRedelivery: true } },
    ])
    expect(lineMock.replyLineMessage).not.toHaveBeenCalled()
  })

  it('explains how to ask when the date cannot be read', async () => {
    await deliver([say('ห้องว่าง 31/2/2030')])
    expect(replies()[0]).toContain('พิมพ์ "ห้องว่าง" ตามด้วยวันที่')
  })

  const join = (groupId: string) => ({ type: 'join', replyToken: `join-${groupId}`, source: { type: 'group', groupId } })

  it('greets the staff group and ignores being invited elsewhere (e.g. by a customer)', async () => {
    await deliver([join(STAFF_GROUP), join('Ccustomer')])
    expect(replies()).toEqual([expect.stringMatching(/^สวัสดีครับ 👋\nพิมพ์/)])
  })

  it('tells a group its id only while no group is set up yet', async () => {
    process.env.LINE_STAFF_GROUP_IDS = ''
    await deliver([join('Cnew'), say('ห้องว่าง', 'Cfirst'), say('สวัสดี', 'Cfirst')])
    expect(replies()).toHaveLength(2)
    expect(replies()).toEqual(
      expect.arrayContaining([expect.stringContaining('Cnew'), expect.stringContaining('Cfirst')])
    )
    expect(replies()[0]).toContain('LINE_STAFF_GROUP_IDS')
  })
})
