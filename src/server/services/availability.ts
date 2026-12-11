import { classifyItems } from '@/lib/availabilityReply'
import { OCCUPYING_STATUSES } from '@/lib/bookingStatus'
import Booking from '@/models/Booking'
import CampingBlock from '@/models/CampingBlock'
import CampingBlockBlock from '@/models/CampingBlockBlock'
import Room from '@/models/Room'
import RoomBlock from '@/models/RoomBlock'
import { conflict } from '../errors'
import { claimKeys } from './claims'

/**
 * A customer's PENDING booking holds its rooms while the guest is paying. Without this, two guests
 * could both reserve and pay for the same room. Starting a payment renews the hold; Stripe
 * Checkout sessions expire after the same time.
 */
export const PAYMENT_HOLD_MINUTES = 30

/** When a hold started now ends */
export const newHoldExpiry = (now = new Date()) => new Date(now.getTime() + PAYMENT_HOLD_MINUTES * 60_000)

export interface StayRange {
  checkIn: Date
  checkOut: Date
}

interface Options {
  /** Booking being edited or confirmed (it doesn't conflict with itself) */
  excludeBookingId?: string
  now?: Date
}

type BookingRefs = {
  _id: string
  status: string
  checkIn?: Date
  checkOut?: Date
  createdAt?: Date
  holdExpiresAt?: Date
  createdBy?: string
  isManualBooking?: boolean
  roomId?: string
  roomIds?: string[]
  rooms?: Array<{ roomId?: string }>
  campingBlockId?: string
  campingBlockIds?: string[]
}

const asId = (value: unknown) => (value == null ? undefined : String((value as { _id?: unknown })._id ?? value))

export function bookingRoomIds(booking: BookingRefs): string[] {
  const ids = [booking.roomId, ...(booking.roomIds ?? []), ...(booking.rooms ?? []).map((r) => r.roomId)]
  return [...new Set(ids.map(asId).filter((id): id is string => !!id))]
}

export function bookingCampingBlockIds(booking: BookingRefs): string[] {
  const ids = [booking.campingBlockId, ...(booking.campingBlockIds ?? [])]
  return [...new Set(ids.map(asId).filter((id): id is string => !!id))]
}

/**
 * Until when a PENDING booking holds its rooms (ms). Customer bookings: `holdExpiresAt`, or 30 minutes
 * after they were made (older bookings). Bookings made by staff (e.g. waiting for a bank transfer)
 * hold until staff confirm or cancel them.
 */
export function holdEndsAt(booking: BookingRefs): number {
  if (booking.holdExpiresAt) return new Date(booking.holdExpiresAt).getTime()
  if (booking.createdBy || booking.isManualBooking) return Infinity
  return booking.createdAt ? new Date(booking.createdAt).getTime() + PAYMENT_HOLD_MINUTES * 60_000 : 0
}

/** Whether the booking keeps its rooms/blocks from others: confirmed or completed, or pending and still on hold */
export const occupies = (booking: BookingRefs, now = new Date()) =>
  OCCUPYING_STATUSES.includes(booking.status) || (booking.status === 'PENDING' && holdEndsAt(booking) > now.getTime())

const OCCUPANCY_FIELDS =
  '_id status checkIn checkOut createdAt holdExpiresAt createdBy isManualBooking roomId roomIds rooms campingBlockId campingBlockIds'

/** Two stays overlap when each starts before the other ends (check-out day is free) */
export function overlapFilter({ checkIn, checkOut }: StayRange) {
  return { $and: [{ checkIn: { $lt: checkOut } }, { checkOut: { $gt: checkIn } }] }
}

/** Bookings overlapping the stay that occupy their rooms/blocks: confirmed/completed ones and held pending ones */
export async function findOccupyingBookings(range: StayRange, { excludeBookingId, now = new Date() }: Options = {}) {
  const bookings: BookingRefs[] = await Booking.find({
    status: { $in: [...OCCUPYING_STATUSES, 'PENDING'] },
    ...overlapFilter(range),
  })
    .select(OCCUPANCY_FIELDS)
    .lean()

  return bookings.filter((b) => b._id !== excludeBookingId && occupies(b, now))
}

/** The rooms/blocks of a booking, with names for messages */
export async function bookingInventory(booking: BookingRefs) {
  const roomIds = bookingRoomIds(booking)
  const blockIds = bookingCampingBlockIds(booking)
  const [rooms, campingBlocks] = await Promise.all([
    roomIds.length ? Room.find({ _id: { $in: roomIds } }).select('name').lean() : [],
    blockIds.length ? CampingBlock.find({ _id: { $in: blockIds } }).select('name').lean() : [],
  ])
  return { rooms, campingBlocks } as Required<Inventory>
}

interface Inventory {
  rooms?: Array<{ _id: string; name?: string }>
  campingBlocks?: Array<{ _id: string; name?: string }>
}

/** Throws 409 when any room or camping block is booked or locked by an admin during the stay */
export async function assertAvailable({ rooms = [], campingBlocks = [] }: Inventory, range: StayRange, options: Options = {}) {
  if (rooms.length === 0 && campingBlocks.length === 0) return
  const lockOverlap = { $and: [{ startDate: { $lt: range.checkOut } }, { endDate: { $gt: range.checkIn } }] }

  const [bookings, roomLocks, blockLocks] = await Promise.all([
    findOccupyingBookings(range, options),
    rooms.length
      ? RoomBlock.find({ roomId: { $in: rooms.map((r) => r._id) }, isActive: true, ...lockOverlap }).lean()
      : Promise.resolve([]),
    campingBlocks.length
      ? CampingBlockBlock.find({ campingBlockId: { $in: campingBlocks.map((b) => b._id) }, isActive: true, ...lockOverlap }).lean()
      : Promise.resolve([]),
  ])

  const reasonSuffix = (lock?: { reason?: string }) => (lock?.reason ? ` (${lock.reason})` : '')

  for (const room of rooms) {
    if (bookings.some((b) => bookingRoomIds(b).includes(room._id))) {
      throw conflict(`ห้องพัก ${room.name ?? room._id} ไม่ว่างในวันที่เลือก`)
    }
    const lock = roomLocks.find((l: { roomId: string }) => String(l.roomId) === room._id)
    if (lock) throw conflict(`ห้องพัก ${room.name ?? room._id} ถูกล็อคไม่ให้จองในช่วงวันที่เลือก${reasonSuffix(lock)}`)
  }

  for (const block of campingBlocks) {
    if (bookings.some((b) => bookingCampingBlockIds(b).includes(block._id))) {
      throw conflict(`บล็อคกางเต๊นท์ ${block.name ?? block._id} ไม่ว่างในวันที่เลือก`)
    }
    const lock = blockLocks.find((l: { campingBlockId: string }) => String(l.campingBlockId) === block._id)
    if (lock) throw conflict(`บล็อคกางเต๊นท์ ${block.name ?? block._id} ถูกล็อคไม่ให้จองในช่วงวันที่เลือก${reasonSuffix(lock)}`)
  }
}

/**
 * Every active room and camping block for a stay: free every night, booked, or locked by staff
 * (staff's "ห้องว่าง" question in LINE). Same rules as assertAvailable, in one pass.
 */
export async function stayAvailability(range: StayRange) {
  const lockOverlap = { isActive: true, $and: [{ startDate: { $lt: range.checkOut } }, { endDate: { $gt: range.checkIn } }] }
  const [rooms, campingBlocks, bookings, roomLocks, blockLocks] = await Promise.all([
    Room.find({ isActive: true }).select('name').lean().exec() as Promise<Array<{ _id: string; name?: string }>>,
    CampingBlock.find({ isActive: true }).select('name').lean().exec() as Promise<Array<{ _id: string; name?: string }>>,
    findOccupyingBookings(range),
    RoomBlock.find(lockOverlap).select('roomId reason').lean().exec() as Promise<Array<{ roomId: string; reason?: string }>>,
    CampingBlockBlock.find(lockOverlap).select('campingBlockId reason').lean().exec() as Promise<Array<{ campingBlockId: string; reason?: string }>>,
  ])
  return {
    rooms: classifyItems(
      rooms,
      new Set(bookings.flatMap(bookingRoomIds)),
      roomLocks.map((l) => ({ id: String(l.roomId), reason: l.reason }))
    ),
    campingBlocks: classifyItems(
      campingBlocks,
      new Set(bookings.flatMap(bookingCampingBlockIds)),
      blockLocks.map((l) => ({ id: String(l.campingBlockId), reason: l.reason }))
    ),
  }
}

const toKey = (d: Date) => d.toISOString().split('T')[0]

/** "YYYY-MM-DD" of each night of the stay (stay dates are UTC midnight of the Thai date) */
function stayNights({ checkIn, checkOut }: StayRange): string[] {
  const nights: string[] = []
  for (const day = new Date(`${toKey(checkIn)}T00:00:00Z`); toKey(day) < toKey(checkOut); day.setUTCDate(day.getUTCDate() + 1)) {
    nights.push(toKey(day))
  }
  return nights
}

// Claim keys: "room_<id>_<night>" / "block_<id>_<night>"
const nightKeys = (kind: 'room' | 'block', ids: string[], range: StayRange) =>
  ids.flatMap((id) => stayNights(range).map((night) => `${kind}_${id}_${night}`))

/** Whether a booking still occupies the room/block night of a claim key */
async function bookingHolds(bookingId: string, key: string, now = new Date()) {
  const [kind, id, night] = key.split('_')
  const booking: BookingRefs | null = await Booking.findById(bookingId).lean()
  if (!booking) return 'unknown' as const
  const active = occupies(booking, now)
  const ids = kind === 'room' ? bookingRoomIds(booking) : bookingCampingBlockIds(booking)
  const inStay = !!booking.checkIn && !!booking.checkOut && night >= toKey(booking.checkIn) && night < toKey(booking.checkOut)
  return active && ids.includes(id) && inStay ? ('held' as const) : ('released' as const)
}

/**
 * Reserves the rooms/blocks for every night of the stay for `bookingId`, atomically, just before
 * the booking is saved. Two requests for the same room and night can pass `assertAvailable` at the
 * same moment; only one of them can claim it. Throws 409 for the other.
 */
export async function claimStay(bookingId: string, { rooms = [], campingBlocks = [] }: Inventory, range: StayRange) {
  const keys = [
    ...nightKeys('room', rooms.map((r) => String(r._id)), range),
    ...nightKeys('block', campingBlocks.map((b) => String(b._id)), range),
  ]
  const taken = await claimKeys(keys, String(bookingId), bookingHolds)
  if (!taken) return
  const [kind, id] = taken.split('_')
  const item = kind === 'room' ? rooms.find((r) => String(r._id) === id) : campingBlocks.find((b) => String(b._id) === id)
  throw conflict(`${kind === 'room' ? 'ห้องพัก' : 'บล็อคกางเต๊นท์'} ${item?.name ?? id} ไม่ว่างในวันที่เลือก`)
}

/** Day-by-day availability of one room ("YYYY-MM-DD" -> available/booked) for the availability calendar */
export async function getRoomAvailability(roomId: string, from: Date, to: Date) {
  const range = { checkIn: from, checkOut: to }
  const [bookings, locks] = await Promise.all([
    findOccupyingBookings(range),
    RoomBlock.find({
      roomId,
      isActive: true,
      $and: [{ startDate: { $lt: to } }, { endDate: { $gt: from } }],
    })
      .select('startDate endDate')
      .lean(),
  ])
  const roomBookings = bookings.filter((b) => bookingRoomIds(b).includes(roomId))

  const availability: Record<string, 'available' | 'booked'> = {}
  for (const day = new Date(from); day < to; day.setDate(day.getDate() + 1)) availability[toKey(day)] = 'available'

  const markBooked = (start: Date, end: Date) => {
    // Nights from start to end; the end (check-out) day stays available
    for (const day = new Date(start); day < new Date(end); day.setDate(day.getDate() + 1)) {
      const key = toKey(day)
      if (key in availability) availability[key] = 'booked'
    }
  }

  roomBookings.forEach((b) => markBooked(b.checkIn!, b.checkOut!))
  locks.forEach((l: { startDate: Date; endDate: Date }) => markBooked(l.startDate, l.endDate))

  return {
    availability,
    bookings: roomBookings.map((b) => ({ id: b._id, checkIn: b.checkIn, checkOut: b.checkOut, status: b.status })),
  }
}

/**
 * Confirmed (or completed) stays that haven't ended yet (dates and rooms/blocks only, no guest data),
 * used by the public room and site map pages to show availability.
 */
export async function listPublicStays() {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const bookings = await Booking.find({ status: { $in: OCCUPYING_STATUSES }, checkOut: { $gt: yesterday } })
    .select('roomId roomIds rooms campingBlockId campingBlockIds checkIn checkOut status')
    .lean()
  return bookings.map((booking: { _id: string }) => ({ ...booking, id: booking._id }))
}
