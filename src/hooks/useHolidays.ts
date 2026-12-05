'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { setDefaultHolidayDates } from '@/lib/holidays'

/**
 * Loads the managed holidays and makes them the default for room pricing on this page
 * (until then, and if loading fails, prices use the built-in list). Re-renders once loaded.
 */
export function useHolidays(): boolean {
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let cancelled = false
    axios
      .get<{ holidays: Array<{ date: string }> }>('/api/holidays')
      .then((res) => setDefaultHolidayDates(new Set(res.data.holidays.map((h) => h.date))))
      .catch((error) => console.error('Error fetching holidays:', error))
      .finally(() => !cancelled && setLoaded(true))
    return () => {
      cancelled = true
    }
  }, [])
  return loaded
}
