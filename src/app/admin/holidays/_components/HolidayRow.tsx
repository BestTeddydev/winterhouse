'use client'

import { useState } from 'react'
import { Check, Edit, Trash2, X } from 'lucide-react'
import { fallsOnWeekend, holidayDayLabel, type AdminHoliday } from '../_lib/holidayList'

interface Props {
  holiday: AdminHoliday
  /** Resolves true when saved, so the row leaves edit mode */
  onSave: (holiday: AdminHoliday, values: { date: string; name: string }) => Promise<boolean>
  onDelete: (holiday: AdminHoliday) => void
}

const ICON_BUTTON = 'p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed'
const FIELD = 'px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-gray-900'

export default function HolidayRow({ holiday, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState(holiday.date)
  const [name, setName] = useState(holiday.name)
  const [saving, setSaving] = useState(false)
  // Built-in holidays have no id until they are imported
  const editable = Boolean(holiday._id)

  const save = async () => {
    setSaving(true)
    if (await onSave(holiday, { date, name })) setEditing(false)
    setSaving(false)
  }

  if (editing) {
    return (
      <li className="flex flex-col sm:flex-row sm:items-center gap-2 py-3">
        <input type="date" aria-label="วันที่" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} />
        <input
          type="text"
          aria-label="ชื่อวันหยุด"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          className={`${FIELD} flex-1`}
        />
        <div className="flex gap-1 self-end sm:self-auto">
          <button type="button" aria-label="บันทึก" onClick={save} disabled={saving || !date || !name.trim()} className={`${ICON_BUTTON} text-green-700 hover:bg-green-50`}>
            <Check size={18} />
          </button>
          <button
            type="button"
            aria-label="ยกเลิก"
            onClick={() => {
              setDate(holiday.date)
              setName(holiday.name)
              setEditing(false)
            }}
            className={`${ICON_BUTTON} text-gray-600 hover:bg-gray-100`}
          >
            <X size={18} />
          </button>
        </div>
      </li>
    )
  }

  return (
    <li className="flex items-center gap-3 py-3">
      <div className="w-40 shrink-0 text-sm font-semibold text-gray-900">{holidayDayLabel(holiday.date)}</div>
      <div className="flex-1 min-w-0">
        <span className="text-sm text-gray-800">{holiday.name}</span>
        {fallsOnWeekend(holiday.date) && (
          <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">ตรงเสาร์-อาทิตย์ มีวันชดเชยไหม?</span>
        )}
      </div>
      <div className="flex gap-1 shrink-0">
        <button
          type="button"
          aria-label={`แก้ไข ${holiday.name}`}
          onClick={() => setEditing(true)}
          disabled={!editable}
          className={`${ICON_BUTTON} text-primary-600 hover:bg-primary-50`}
        >
          <Edit size={18} />
        </button>
        <button
          type="button"
          aria-label={`ลบ ${holiday.name}`}
          onClick={() => onDelete(holiday)}
          disabled={!editable}
          className={`${ICON_BUTTON} text-red-600 hover:bg-red-50`}
        >
          <Trash2 size={18} />
        </button>
      </div>
    </li>
  )
}
