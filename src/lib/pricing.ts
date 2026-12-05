import { IRoom } from '@/models/Room'
import { defaultHolidayDates } from '@/lib/holidays'

/**
 * Create a Date object from a date string (YYYY-MM-DD) in local time
 * Avoids timezone issues when parsing date strings
 */
export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number)
  // Create date in local timezone (month is 0-indexed)
  return new Date(year, month - 1, day)
}

/**
 * Check if a date is one of the given holidays ("YYYY-MM-DD")
 * Uses local date string to avoid timezone issues
 */
function isHoliday(date: Date, holidays: ReadonlySet<string>): boolean {
  // Use local date to avoid timezone conversion issues
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const dateStr = `${year}-${month}-${day}`
  return holidays.has(dateStr)
}

/**
 * Check if a date is weekend (Friday, Saturday, Sunday)
 */
function isWeekend(date: Date): boolean {
  const day = date.getDay()
  // 0 = Sunday, 6 = Saturday, 5 = Friday
  return day === 0 || day === 5 || day === 6
}

/**
 * Get day type for a date
 */
export type DayType = 'weekday' | 'weekend' | 'holiday'

/** `holidays`: the server passes the ones loaded from the database; the client defaults to those useHolidays() loaded */
export function getDayType(date: Date, holidays = defaultHolidayDates()): DayType {
  // Check holiday first (holidays take priority over weekends)
  if (isHoliday(date, holidays)) {
    return 'holiday'
  }
  if (isWeekend(date)) {
    return 'weekend'
  }
  return 'weekday'
}

/**
 * Check if a date falls within a seasonal pricing period
 */
function isDateInSeasonalPeriod(date: Date, startMonth: number, endMonth: number): boolean {
  const month = date.getMonth() + 1 // getMonth() returns 0-11, so add 1 to get 1-12
  
  // Handle case where period spans across year boundary (e.g., Dec-Feb: 12-2)
  if (startMonth > endMonth) {
    // Period spans across year boundary
    return month >= startMonth || month <= endMonth
  } else {
    // Normal period within same year
    return month >= startMonth && month <= endMonth
  }
}

/**
 * Get seasonal pricing for a specific date
 */
function getSeasonalPricing(room: IRoom, date: Date): { weekday: number; weekend: number; holiday: number } | null {
  if (!room.seasonalPricing || room.seasonalPricing.length === 0) {
    return null
  }
  
  // Find the first matching seasonal pricing period
  for (const season of room.seasonalPricing) {
    if (isDateInSeasonalPeriod(date, season.startMonth, season.endMonth)) {
      return {
        weekday: season.weekday,
        weekend: season.weekend,
        holiday: season.holiday
      }
    }
  }
  
  return null
}

/**
 * Get price for a room on a specific date
 */
export function getRoomPriceForDate(room: IRoom, date: Date, holidays = defaultHolidayDates()): number {
  const dayType = getDayType(date, holidays)
  
  // Check for seasonal pricing first
  const seasonalPricing = getSeasonalPricing(room, date)
  if (seasonalPricing) {
    return seasonalPricing[dayType] || room.price
  }
  
  // Fall back to regular pricing
  if (room.pricing) {
    return room.pricing[dayType] || room.price
  }
  
  // Fall back to base price
  return room.price
}

/**
 * Calculate total price for a room over a date range
 */
export function calculateRoomPriceRange(
  room: IRoom,
  checkIn: Date,
  checkOut: Date,
  holidays = defaultHolidayDates()
): { totalPrice: number; dailyPrices: Array<{ date: Date; price: number }> } {
  const dailyPrices: Array<{ date: Date; price: number }> = []
  let totalPrice = 0
  
  const currentDate = new Date(checkIn)
  const checkoutDate = new Date(checkOut)
  
  while (currentDate < checkoutDate) {
    const price = getRoomPriceForDate(room, currentDate, holidays)
    totalPrice += price
    dailyPrices.push({
      date: new Date(currentDate),
      price
    })
    
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1)
  }
  
  return { totalPrice, dailyPrices }
}

/**
 * Format price for display
 */
export function formatPrice(price: number): string {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    minimumFractionDigits: 0
  }).format(price)
}

/**
 * Get day type label in Thai
 */
export function getDayTypeLabel(dayType: DayType): string {
  const labels = {
    weekday: 'วันธรรมดา',
    weekend: 'วันหยุดสุดสัปดาห์',
    holiday: 'วันหยุดนักขัตฤกษ์'
  }
  return labels[dayType]
}
