import { STAFF_ROLES } from '@/server/auth'
import { apiRoute, created } from '@/server/http'
import { holidaySchema } from '@/server/schemas/holidays'
import { createHoliday, listHolidays } from '@/server/services/holidays'

export const dynamic = 'force-dynamic'

/** Public: room prices on every booking page depend on these */
export const GET = apiRoute({ access: 'public', errorMessage: 'ไม่สามารถโหลดข้อมูลวันหยุดได้' }, () => listHolidays())

export const POST = apiRoute(
  { access: STAFF_ROLES, body: holidaySchema, errorMessage: 'ไม่สามารถเพิ่มวันหยุดได้' },
  async ({ body }) => created(await createHoliday(body))
)
