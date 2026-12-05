'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { CalendarDays, Download, Plus } from 'lucide-react'
import Navbar from '@/components/Navbar'
import PageSpinner from '@/components/PageSpinner'
import { useIsStaff } from '@/hooks/useRequireRole'
import HolidayRow from './_components/HolidayRow'
import { holidaysByMonth, holidayYears, monthLabel, type AdminHoliday } from './_lib/holidayList'

interface HolidayList {
  /** Nothing managed yet: prices use the built-in list */
  builtIn: boolean
  holidays: AdminHoliday[]
}

const FIELD = 'px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-gray-900'

const apiError = (error: unknown, fallback: string) =>
  (axios.isAxiosError(error) && (error.response?.data as { error?: string } | undefined)?.error) || fallback

/** Staff: the days priced at the holiday rate */
export default function AdminHolidays() {
  const { status: sessionStatus, staff } = useIsStaff()
  const [list, setList] = useState<HolidayList | null>(null)
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [newDate, setNewDate] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      axios
        .get<HolidayList>('/api/holidays')
        .then((res) => setList(res.data))
        .catch((error) => {
          console.error('Error fetching holidays:', error)
          toast.error('ไม่สามารถโหลดข้อมูลวันหยุดได้')
          setList((l) => l ?? { builtIn: true, holidays: [] })
        }),
    []
  )

  useEffect(() => {
    if (staff) load()
  }, [staff, load])

  const importBuiltIn = async () => {
    setBusy(true)
    try {
      const res = await axios.post<{ imported: number }>('/api/holidays/import')
      toast.success(res.data.imported ? `นำเข้าวันหยุด ${res.data.imported} วัน` : 'มีวันหยุดตั้งต้นครบแล้ว')
      await load()
    } catch (error) {
      console.error('Error importing holidays:', error)
      toast.error(apiError(error, 'ไม่สามารถนำเข้าวันหยุดได้'))
    } finally {
      setBusy(false)
    }
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDate || !newName.trim()) return void toast.error('กรุณาระบุวันที่และชื่อวันหยุด')
    setBusy(true)
    try {
      await axios.post('/api/holidays', { date: newDate, name: newName })
      toast.success('เพิ่มวันหยุดสำเร็จ')
      setYear(Number(newDate.slice(0, 4)))
      setNewDate('')
      setNewName('')
      await load()
    } catch (error) {
      console.error('Error adding holiday:', error)
      toast.error(apiError(error, 'ไม่สามารถเพิ่มวันหยุดได้'))
    } finally {
      setBusy(false)
    }
  }

  const save = async (holiday: AdminHoliday, values: { date: string; name: string }) => {
    try {
      await axios.put(`/api/holidays/${holiday._id}`, values)
      toast.success('แก้ไขวันหยุดสำเร็จ')
      await load()
      return true
    } catch (error) {
      console.error('Error updating holiday:', error)
      toast.error(apiError(error, 'ไม่สามารถแก้ไขวันหยุดได้'))
      return false
    }
  }

  const remove = async (holiday: AdminHoliday) => {
    if (!confirm(`คุณต้องการลบวันหยุด "${holiday.name}" (${holiday.date}) ใช่หรือไม่?`)) return
    try {
      await axios.delete(`/api/holidays/${holiday._id}`)
      toast.success('ลบวันหยุดสำเร็จ')
      load()
    } catch (error) {
      console.error('Error deleting holiday:', error)
      toast.error(apiError(error, 'ไม่สามารถลบวันหยุดได้'))
    }
  }

  if (!list || !staff) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        {sessionStatus === 'loading' || staff ? <PageSpinner /> : null}
      </div>
    )
  }

  const years = holidayYears(list.holidays, new Date().getFullYear())
  const months = holidaysByMonth(list.holidays, year)
  const count = months.reduce((sum, [, days]) => sum + days.length, 0)

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-6">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">จัดการวันหยุด</h1>
          <p className="text-gray-700 text-lg">
            คืนของวันที่อยู่ในรายการนี้คิดราคาวันหยุดนักขัตฤกษ์ (เช่น วันหยุด 7 ธ.ค. = คืนวันที่ 7) ส่วนคืนวันศุกร์-อาทิตย์คิดราคาวันหยุดสุดสัปดาห์อยู่แล้ว
          </p>
          <p className="text-sm text-gray-500 mt-1">การเปลี่ยนแปลงมีผลกับการจองใหม่ ราคาของการจองที่มีอยู่แล้วไม่เปลี่ยน</p>
        </div>

        {list.builtIn && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1 text-sm text-amber-900">
              ตอนนี้ระบบใช้รายการวันหยุดตั้งต้น (แก้ไขไม่ได้) กดนำเข้าเพื่อแก้ไขหรือลบรายการ หรือเพิ่มวันหยุดใหม่ได้เลย ระบบจะนำเข้ารายการตั้งต้นให้อัตโนมัติ
            </p>
            <button
              type="button"
              onClick={importBuiltIn}
              disabled={busy}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 font-semibold"
            >
              <Download size={18} />
              นำเข้าเพื่อแก้ไข
            </button>
          </div>
        )}

        <form onSubmit={add} className="bg-white rounded-xl shadow-md p-6 mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">เพิ่มวันหยุด</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <input type="date" aria-label="วันที่" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={FIELD} required />
            <input
              type="text"
              aria-label="ชื่อวันหยุด"
              placeholder="ชื่อวันหยุด เช่น วันหยุดชดเชยวันพ่อแห่งชาติ"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className={`${FIELD} flex-1`}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="flex items-center justify-center gap-2 px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 font-semibold"
            >
              <Plus size={18} />
              เพิ่ม
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="ปี">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              role="tab"
              aria-selected={y === year}
              onClick={() => setYear(y)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                y === year ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {y + 543}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-xl shadow-md p-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-gray-900">วันหยุดปี {year + 543}</h2>
            <span className="text-sm text-gray-500">{count} วัน</span>
          </div>
          {months.length === 0 ? (
            <div className="py-12 text-center">
              <CalendarDays className="mx-auto text-gray-400 mb-4" size={48} />
              <p className="text-gray-500">ยังไม่มีวันหยุดในปีนี้</p>
            </div>
          ) : (
            months.map(([month, days]) => (
              <section key={month} className="mt-4">
                <h3 className="text-sm font-semibold text-primary-700 border-b border-gray-200 pb-1">{monthLabel(month)}</h3>
                <ul className="divide-y divide-gray-100">
                  {days.map((holiday) => (
                    <HolidayRow key={holiday._id ?? holiday.date} holiday={holiday} onSave={save} onDelete={remove} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  )
}
