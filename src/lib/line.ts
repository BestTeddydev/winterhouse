import { createHmac, timingSafeEqual } from 'crypto'
import axios from 'axios'
import { countNights } from '@/lib/bookingPrice'
import { bookingNumber } from '@/lib/bookingDisplay'

const LINE_MESSAGING_API_URL = 'https://api.line.me/v2/bot/message/push'
const LINE_REPLY_API_URL = 'https://api.line.me/v2/bot/message/reply'

export interface LineNotification {
  userId: string
  message: string
}

export async function sendLineNotification({ userId, message }: LineNotification) {
  // Local development / tests: skip instead of calling LINE without credentials
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) {
    console.warn('LINE_CHANNEL_ACCESS_TOKEN is not set; skipping LINE notification')
    return null
  }
  try {
    const response = await axios.post(
      LINE_MESSAGING_API_URL,
      {
        to: userId,
        messages: [
          {
            type: 'text',
            text: message,
          },
        ],
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
        },
      }
    )
    return response.data
  } catch (error) {
    console.error('Error sending LINE notification:', error)
    throw error
  }
}

/** Answers a webhook event with its reply token (free: replies don't count towards the OA's message quota) */
export async function replyLineMessage(replyToken: string, message: string) {
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) {
    console.warn('LINE_CHANNEL_ACCESS_TOKEN is not set; skipping LINE reply')
    return null
  }
  const response = await axios.post(
    LINE_REPLY_API_URL,
    { replyToken, messages: [{ type: 'text', text: message.slice(0, 5000) }] },
    { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` } }
  )
  return response.data
}

/** Whether `x-line-signature` is the base64 HMAC-SHA256 of the raw body with the Messaging API channel secret */
export function verifyLineSignature(rawBody: string, signature: string | null, channelSecret: string): boolean {
  if (!signature) return false
  const expected = createHmac('sha256', channelSecret).update(rawBody).digest()
  const given = Buffer.from(signature, 'base64')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export function formatBookingNotification(booking: any) {
  // Get room names (support both single and multiple rooms)
  let roomNames = ''
  if (booking.roomIds && booking.roomIds.length > 0) {
    roomNames = booking.roomIds.map((r: any) => r?.name || 'N/A').join(', ')
  } else if (booking.roomId) {
    roomNames = booking.roomId?.name || 'N/A'
  }
  
  // Get camping block names with guest counts (support both single and multiple blocks)
  let campingBlockNames = ''
  if (booking.campingBlockIds && booking.campingBlockIds.length > 0) {
    const blockNames = booking.campingBlockIds.map((block: any, index: number) => {
      const guestCount = booking.guestCounts && booking.guestCounts[index]
        ? booking.guestCounts[index]
        : booking.guestCount || block.minCapacity || 1
      return `${block?.name || 'N/A'} (${guestCount} คน)`
    })
    campingBlockNames = blockNames.join(', ')
  } else if (booking.campingBlockId) {
    const guestCount = booking.guestCount || booking.campingBlockId.minCapacity || 1
    campingBlockNames = `${booking.campingBlockId?.name || 'N/A'} (${guestCount} คน)`
  }
  
  // Determine booking type for header
  let bookingTypeHeader = '🏠 การจองห้องพักบ้านลมหนาวคาเฟ่ แอนด์ แคมป์ปิ้ง'
  if (roomNames && campingBlockNames) {
    bookingTypeHeader = '🏠 การจองห้องพักและบล็อคกางเต๊นท์ บ้านลมหนาวคาเฟ่ แอนด์ แคมป์ปิ้ง'
  } else if (campingBlockNames && !roomNames) {
    bookingTypeHeader = '🏕️ การจองบล็อคกางเต๊นท์บ้านลมหนาวคาเฟ่ แอนด์ แคมป์ปิ้ง'
  }
  
  const checkInDate = new Date(booking.checkIn).toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
  const checkOutDate = new Date(booking.checkOut).toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
  
  const nights = Math.ceil((new Date(booking.checkOut).getTime() - new Date(booking.checkIn).getTime()) / (1000 * 60 * 60 * 24))
  
  // Format payment type
  const paymentTypeText = booking.paymentType === 'PARTIAL' ? 'จ่ายบางส่วน(50%)' : 'จ่ายเต็มจำนวน'
  
  // Format booking source
  const bookingSource = booking.isManualBooking ? '📝 Admin สร้าง' : '🌐 ลูกค้าสร้าง'
  
  // Get addons details
  let addOnsDetails = ''
  if (booking.addOns && Array.isArray(booking.addOns) && booking.addOns.length > 0) {
    const addOnsList = booking.addOns.map((addOn: any) => {
      const quantity = addOn.quantity || 1
      const unit = addOn.unit ? ` ${addOn.unit}` : ''
      const perNight = addOn.pricing === 'PER_NIGHT' ? ` × ${countNights(new Date(booking.checkIn), new Date(booking.checkOut))} คืน` : ''
      return `  • ${addOn.name || 'N/A'} (${quantity}${unit}${perNight})`
    }).join('\n')
    addOnsDetails = `🎁 ออปชั่นเสริม:\n${addOnsList}\n`
  }
  
  // Build booking details section
  let bookingDetails = '📋 รายละเอียดการจอง:\n'
  if (roomNames) {
    bookingDetails += `🏠 ห้อง: ${roomNames}\n`
  }
  if (campingBlockNames) {
    bookingDetails += `🏕️ บล็อคกางเต๊นท์: ${campingBlockNames}\n`
  }
  
  return `
${bookingTypeHeader}

${bookingSource}

${bookingDetails}${addOnsDetails}ผู้จอง: ${booking.guestName}
📧 อีเมล: ${booking.guestEmail || 'N/A'}
📱 เบอร์โทร: ${booking.guestPhone || 'N/A'}

📅 วันที่เข้าพัก:
เช็คอิน: ${checkInDate} เวลา 14:00 น.
เช็คเอาท์: ${checkOutDate} เวลา 12:00 น.
จำนวนคืน: ${nights} คืน

💰 ราคา:
ราคารวม: ฿${booking.totalPrice?.toLocaleString() || '0'}
ประเภทการชำระ: ${paymentTypeText}
${booking.discount > 0 ? `ส่วนลด: ${booking.discount}%` : ''}
${booking.discountAmount > 0 ? `ส่วนลด: ฿${booking.discountAmount.toLocaleString()}` : ''}

📊 สถานะ: ${statusText(booking.status)}

🆔 เลขที่การจอง: ${bookingNumber(booking._id)}

นโยบายการยกเลิก / เปลี่ยนแปลง: 
- การเปลี่ยนวันเข้าพัก: ต้องแจ้งล่วงหน้าก่อนอย่างน้อย 15 วัน เพื่อขอเปลี่ยนวันเข้าพัก (สามารถเปลี่ยนได้เพียง 1 ครั้ง)
- การยกเลิกห้องพัก: หัก 15% เมื่อแจ้งก่อน 1 เดือนก่อนถึงวันเข้าพัก
- หัก 30% เมื่อแจ้งหลัง 1 เดือน แต่ไม่เกิน 15 วัน ก่อนถึงวันเข้าพัก
- หัก 50% เมื่อแจ้งหลัง 7 วัน หรือ 1 อาทิตย์ ก่อนถึงวันเข้าพัก

📞 หากมีคำถาม กรุณาติดต่อเราได้ที่:
📧 ${process.env.ADMIN_EMAIL || 'baanlomnowcafeandcamping@gmail.com'}
📱 ${process.env.ADMIN_PHONE || '064-553-5691, 064-554-6591'}
แผนที่: https://maps.app.goo.gl/EccRaurf7mzUpZJJ9

เราหวังว่าจะได้ต้อนรับคุณในเร็วๆ นี้! 🏡✨
  `.trim()
}

export function formatPaymentThankYouMessage(booking: any, payment: any) {
  const checkInDate = new Date(booking.checkIn).toLocaleDateString('th-TH')
  const checkOutDate = new Date(booking.checkOut).toLocaleDateString('th-TH')
  
  // Check if this is a partial payment booking
  const isPartialPayment = booking.paymentType === 'PARTIAL'
  const isRemainingPayment = payment.paymentType === 'REMAINING'
  
  let paymentInfo = ''
  let paymentStatus = ''
  
  if (isPartialPayment && !isRemainingPayment) {
    // Initial deposit payment
    paymentInfo = `มัดจำ: ฿${payment.amount.toLocaleString()}
ราคารวม: ฿${payment.totalAmount.toLocaleString()}
ส่วนที่เหลือ: ฿${payment.remainingAmount.toLocaleString()}`
    paymentStatus = 'ชำระมัดจำแล้ว ✅'
  } else if (isPartialPayment && isRemainingPayment) {
    // Remaining payment
    paymentInfo = `มัดจำ: ฿${(payment.totalAmount - payment.amount).toLocaleString()}
ส่วนที่เหลือ: ฿${payment.amount.toLocaleString()}
ราคารวม: ฿${payment.totalAmount.toLocaleString()}`
    paymentStatus = 'ชำระเงินครบแล้ว ✅'
  } else {
    // Full payment
    paymentInfo = `จำนวนเงิน: ฿${payment.totalAmount.toLocaleString()}`
    paymentStatus = 'ชำระเงินแล้ว ✅'
  }
  
  return `
🎉 ขอบคุณสำหรับการจอง บ้านลมหนาวคาเฟ่ แอนด์ แคมป์ปิ้ง!

✅ ${paymentStatus}
การจองของคุณได้รับการยืนยันแล้ว

🏠 รายละเอียดการจอง:
ห้อง: ${booking.roomId?.name || 'Room'}
เช็คอิน: ${checkInDate}
เช็คเอาท์: ${checkOutDate}
จำนวนคืน: ${Math.ceil((new Date(booking.checkOut).getTime() - new Date(booking.checkIn).getTime()) / (1000 * 60 * 60 * 24))} คืน
เลขที่การจอง: ${bookingNumber(booking._id)}

นโยบายการยกเลิก / เปลี่ยนแปลง: 
- การเปลี่ยนวันเข้าพัก: ต้องแจ้งล่วงหน้าก่อนอย่างน้อย 15 วัน เพื่อขอเปลี่ยนวันเข้าพัก (สามารถเปลี่ยนได้เพียง 1 ครั้ง)
- การยกเลิกห้องพัก: หัก 15% เมื่อแจ้งก่อน 1 เดือนก่อนถึงวันเข้าพัก
- หัก 30% เมื่อแจ้งหลัง 1 เดือน แต่ไม่เกิน 15 วัน ก่อนถึงวันเข้าพัก
- หัก 50% เมื่อแจ้งหลัง 7 วัน หรือ 1 อาทิตย์ ก่อนถึงวันเข้าพัก

💳 ข้อมูลการชำระเงิน:
${paymentInfo}
สถานะ: ${paymentStatus}

${isPartialPayment && !isRemainingPayment ? '📝 หมายเหตุ: กรุณาชำระส่วนที่เหลือก่อนเช็คเอาท์' : ''}

📞 หากมีคำถาม กรุณาติดต่อเราได้ที่:
📧 ${process.env.ADMIN_EMAIL || 'baanlomnowcafeandcamping@gmail.com'}
📱 ${process.env.ADMIN_PHONE || '064-553-5691, 064-554-6591'}

เราหวังว่าจะได้ต้อนรับคุณในเร็วๆ นี้! 🏡✨
  `.trim()
}


const STATUS_TEXT: Record<string, string> = {
  PENDING: '⏳ รอดำเนินการ',
  CONFIRMED: '✅ ยืนยันแล้ว',
  COMPLETED: '🏁 เสร็จสิ้น',
  CANCELLED: '❌ ยกเลิก',
}

const CUSTOMER_STATUS_NOTE: Record<string, string> = {
  PENDING: 'การจองของคุณถูกเปลี่ยนเป็นสถานะรอดำเนินการ',
  CONFIRMED: 'การจองของคุณได้รับการยืนยันแล้ว 🎉',
  COMPLETED: 'ขอบคุณที่มาพักกับเรา หวังว่าจะได้ต้อนรับคุณอีกครั้ง 🙏',
  CANCELLED: 'การจองของคุณถูกยกเลิกแล้ว',
}

export const statusText = (status: string) => STATUS_TEXT[status] ?? status

/** Owner note above the booking summary when staff change a booking's status */
export function formatStatusChangeNote(from: string, to: string) {
  return `🔔 มีการเปลี่ยนสถานะการจอง\n${statusText(from)} → ${statusText(to)}`
}

/** Short message for the customer when staff change the status of their booking */
export function formatCustomerStatusMessage(booking: any) {
  const items = [
    ...(booking.roomIds?.length ? booking.roomIds : booking.roomId ? [booking.roomId] : []),
    ...(booking.campingBlockIds?.length ? booking.campingBlockIds : booking.campingBlockId ? [booking.campingBlockId] : []),
  ]
    .map((item: any) => item?.name)
    .filter(Boolean)
    .join(', ')
  const date = (d: Date) => new Date(d).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })

  return `
🔔 อัพเดทสถานะการจอง บ้านลมหนาวคาเฟ่ แอนด์ แคมป์ปิ้ง

${CUSTOMER_STATUS_NOTE[booking.status] ?? ''}
📊 สถานะ: ${statusText(booking.status)}

📋 รายละเอียดการจอง:
${items ? `🏠 ${items}\n` : ''}เช็คอิน: ${date(booking.checkIn)}
เช็คเอาท์: ${date(booking.checkOut)}
🆔 เลขที่การจอง: ${bookingNumber(booking._id)}

📞 หากมีคำถาม กรุณาติดต่อเราได้ที่:
📧 ${process.env.ADMIN_EMAIL || 'baanlomnowcafeandcamping@gmail.com'}
📱 ${process.env.ADMIN_PHONE || '064-553-5691, 064-554-6591'}
  `.trim()
}
