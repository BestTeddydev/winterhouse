import { formatAvailabilityReply } from '@/lib/availabilityReply'
import { AVAILABILITY_USAGE, parseAvailabilityCommand } from '@/lib/availabilityCommand'
import { bangkokDateKey } from '@/lib/dates'
import { replyLineMessage } from '@/lib/line'
import { stayAvailability } from './availability'

// The OA answers "ห้องว่าง ..." only in the staff groups listed in LINE_STAFF_GROUP_IDS (comma-separated).
// Everything else, and every chat outside those groups, gets no reply.

/** The parts of a LINE webhook event this bot reads */
export interface LineEvent {
  type: string
  replyToken?: string
  source?: { type: string; groupId?: string; userId?: string }
  message?: { type: string; text?: string }
  deliveryContext?: { isRedelivery?: boolean }
}

export const staffGroupIds = () =>
  (process.env.LINE_STAFF_GROUP_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)

const setupMessage = (groupId: string) =>
  [
    'สวัสดีครับ 👋 ยังไม่ได้เปิดให้กลุ่มนี้ถามห้องว่าง',
    `ให้ผู้ดูแลระบบเพิ่ม Group ID นี้ใน LINE_STAFF_GROUP_IDS แล้ว deploy ใหม่:`,
    groupId,
  ].join('\n')

/** The reply to one event, or null to stay silent */
export async function replyFor(event: LineEvent, now = new Date()): Promise<string | null> {
  const groupId = event.source?.type === 'group' ? event.source.groupId : undefined
  if (!groupId) return null
  const groups = staffGroupIds()
  const allowed = groups.includes(groupId)

  // Groups not listed get silence: customers can invite the OA anywhere. Only during setup (no group listed yet)
  // does it tell a group its id, also when asked there (the OA may have joined before the webhook existed).
  const outsider = () => (groups.length ? null : setupMessage(groupId))

  if (event.type === 'join') return allowed ? `สวัสดีครับ 👋\n${AVAILABILITY_USAGE}` : outsider()
  if (event.type !== 'message' || event.message?.type !== 'text' || !event.message.text) return null

  const command = parseAvailabilityCommand(event.message.text, bangkokDateKey(now))
  if (!command) return null
  if (!allowed) return outsider()
  if ('error' in command) return command.error

  // Stays are stored as UTC midnight of the Thai date
  const range = { checkIn: new Date(`${command.checkIn}T00:00:00Z`), checkOut: new Date(`${command.checkOut}T00:00:00Z`) }
  const { rooms, campingBlocks } = await stayAvailability(range)
  return formatAvailabilityReply(command, rooms, campingBlocks)
}

/** Replies to every event that needs it; one failing event doesn't stop the others */
export async function handleLineEvents(events: LineEvent[]) {
  await Promise.all(
    events.map(async (event) => {
      // A redelivered event's reply token may have expired, and staff already saw a reply or asked again
      if (!event.replyToken || event.deliveryContext?.isRedelivery) return
      try {
        const reply = await replyFor(event)
        if (reply) await replyLineMessage(event.replyToken, reply)
      } catch (error) {
        console.error('LINE webhook: failed to handle event:', event.type, error)
      }
    })
  )
}
