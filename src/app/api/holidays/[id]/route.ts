import { STAFF_ROLES } from '@/server/auth'
import { apiRoute } from '@/server/http'
import { holidayUpdateSchema } from '@/server/schemas/holidays'
import { deleteHoliday, updateHoliday } from '@/server/services/holidays'

export const dynamic = 'force-dynamic'

type Params = { id: string }

export const PUT = apiRoute<Params, typeof holidayUpdateSchema>(
  { access: STAFF_ROLES, body: holidayUpdateSchema, errorMessage: 'ไม่สามารถแก้ไขวันหยุดได้' },
  ({ params, body }) => updateHoliday(params.id, body)
)

export const DELETE = apiRoute<Params>({ access: STAFF_ROLES, errorMessage: 'ไม่สามารถลบวันหยุดได้' }, async ({ params }) => {
  await deleteHoliday(params.id)
  return { message: 'ลบวันหยุดสำเร็จ' }
})
