import { STAFF_ROLES } from '@/server/auth'
import { apiRoute } from '@/server/http'
import { importBuiltInHolidays } from '@/server/services/holidays'

export const dynamic = 'force-dynamic'

/** Staff: copy the built-in Thai holidays into the managed list (dates already there are kept) */
export const POST = apiRoute({ access: STAFF_ROLES, errorMessage: 'ไม่สามารถนำเข้าวันหยุดได้' }, () => importBuiltInHolidays())
