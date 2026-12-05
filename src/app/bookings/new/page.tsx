'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import axios from 'axios'
import toast from 'react-hot-toast'
import Navbar from '@/components/Navbar'
import AddOnOptions from '@/components/booking/AddOnOptions'
import type { PaymentType } from '@/lib/bookingPrice'
import {
  priceBreakdown,
  selectionPayload,
  setAddOnQuantity,
  toggleAddOn,
  type AddOnOption,
  type SelectedAddOn,
} from '@/lib/bookingForm'
import BookingNotFound from './_components/BookingNotFound'
import BookingSummary from './_components/BookingSummary'
import GuestFields, { type GuestDetails } from './_components/GuestFields'
import PaymentTypeOptions from './_components/PaymentTypeOptions'
import SameStayNotice from './_components/SameStayNotice'
import { bookingQuery, parseBookingRequest, type BookingRequest } from './_lib/bookingRequest'
import { sameDates, separateBookings, unpaidBookingOf, withBooking, withoutItem, type StayBooking } from './_lib/sameStay'
import { useBookingItems } from './_lib/useBookingItems'
import { useHolidays } from '@/hooks/useHolidays'

/** Confirms what was picked on the rooms page, collects guest details and continues to payment */
function NewBooking() {
  useHolidays()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { data: session, status } = useSession()
  const parsed = useMemo(() => parseBookingRequest(new URLSearchParams(searchParams.toString())), [searchParams])
  const request = 'request' in parsed ? parsed.request : null
  const items = useBookingItems(status === 'authenticated' ? request : null)

  const [guest, setGuest] = useState<GuestDetails>({ guestName: '', guestEmail: '', guestPhone: '', specialRequests: '' })
  const [paymentType, setPaymentType] = useState<PaymentType>('FULL')
  const [addOnOptions, setAddOnOptions] = useState<AddOnOption[]>([])
  const [addOns, setAddOns] = useState<SelectedAddOn[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [myBookings, setMyBookings] = useState<StayBooking[]>([])
  // The guest's unpaid booking of this stay: this booking goes into it (more rooms, other rooms or dates)
  const unpaid = request ? unpaidBookingOf(myBookings, request) : null
  const separate = request ? separateBookings(myBookings, request, unpaid) : []
  const showRequest = (next: BookingRequest) => router.replace(`/bookings/new?${bookingQuery(next)}`)

  useEffect(() => {
    if (status === 'loading') return
    if (status === 'unauthenticated') return void router.push('/auth/signin')
    if ('error' in parsed) {
      toast.error(parsed.error)
      return void router.push('/rooms')
    }
  }, [status, parsed, router])

  useEffect(() => {
    if (!session?.user) return
    setGuest((g) => ({ ...g, guestName: g.guestName || session.user.name || '', guestEmail: g.guestEmail || session.user.email || '' }))
    axios
      .get('/api/addons?activeOnly=true')
      .then((res) => setAddOnOptions(res.data))
      .catch((error) => console.error('Error fetching add-ons:', error))
  }, [session?.user])

  useEffect(() => {
    if (items === false) toast.error('ไม่สามารถโหลดข้อมูลห้องพักหรือบล็อคกางเต๊นท์ได้')
  }, [items])

  // The guest's own bookings, to find other bookings of the same stay (staff list everyone's)
  useEffect(() => {
    if (session?.user?.role !== 'CUSTOMER') return
    axios
      .get('/api/bookings', { params: { limit: 100, sortBy: 'createdAt', sortOrder: 'desc' } })
      .then((res) => setMyBookings(res.data.bookings ?? []))
      .catch((error) => console.error('Error fetching bookings:', error))
  }, [session?.user?.role])

  // Booking more for the same dates: the unpaid booking's rooms/blocks stay in it, next to the new ones
  useEffect(() => {
    if (request && unpaid && !request.addTo && sameDates(unpaid, request)) showRequest(withBooking(request, unpaid))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the unpaid booking is known
  }, [unpaid?.id, request?.addTo])

  // Changing the unpaid booking: start from its guest details, add-ons and payment type
  useEffect(() => {
    if (!unpaid) return
    setGuest((g) => ({
      guestName: unpaid.guestName || g.guestName,
      guestEmail: unpaid.guestEmail || g.guestEmail,
      guestPhone: unpaid.guestPhone || g.guestPhone,
      specialRequests: unpaid.specialRequests || g.specialRequests,
    }))
    if (unpaid.addOns?.length) setAddOns(unpaid.addOns)
    if (unpaid.paymentType === 'PARTIAL' || unpaid.paymentType === 'FULL') setPaymentType(unpaid.paymentType)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per unpaid booking
  }, [unpaid?.id])

  if (!request || items === null) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex justify-center items-center h-64">
          <div className="flex flex-col items-center space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            <p className="text-gray-600">กำลังโหลดข้อมูล...</p>
          </div>
        </div>
      </div>
    )
  }

  if (items === false) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <BookingNotFound />
      </div>
    )
  }

  const pricing = { ...items, addOns, checkIn: request.checkIn, checkOut: request.checkOut, discount: 0, discountAmount: 0 }
  const price = priceBreakdown(pricing, { includeVat: true })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!guest.guestName || !guest.guestEmail || !guest.guestPhone) return void toast.error('กรุณากรอกข้อมูลให้ครบถ้วน')

    setSubmitting(true)
    try {
      // The server prices the booking itself
      const { roomIds, campingBlockIds, guestCounts, addOns: addOnPayload } = selectionPayload(pricing)
      const res = await axios.post('/api/bookings', {
        ...guest,
        checkIn: request.checkIn,
        checkOut: request.checkOut,
        paymentType,
        ...(roomIds.length && { roomIds }),
        ...(campingBlockIds.length && { campingBlockIds, guestCounts }),
        ...(addOnPayload.length && { addOns: addOnPayload }),
        ...(unpaid && { continueBookingId: unpaid.id }),
      })
      // An unpaid booking of the same stay is continued rather than a new one created
      toast.success(res.data.continued ? 'อัปเดตการจองเดิมที่ยังไม่ได้ชำระเงินแล้ว' : 'สร้างการจองสำเร็จ')
      // Stays disabled while the payment page opens, so the form can't be sent twice
      router.push(`/bookings/${res.data._id || res.data.id}/payment`)
    } catch (error: any) {
      console.error('Error creating booking:', error)
      toast.error(error.response?.data?.error || 'ไม่สามารถสร้างการจองได้')
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8 text-gray-900">ยืนยันการจอง</h1>

        <SameStayNotice request={request} unpaid={unpaid} separate={separate} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-md p-6">
              <h2 className="text-xl font-bold mb-6 text-gray-900">ข้อมูลผู้เข้าพัก</h2>

              <form onSubmit={handleSubmit}>
                <GuestFields value={guest} onChange={(patch) => setGuest((g) => ({ ...g, ...patch }))} />

                {addOnOptions.length > 0 && (
                  <div className="mb-6">
                    <label className="block text-gray-900 font-semibold mb-3">อ๊อฟชั่นเสริม</label>
                    <AddOnOptions
                      addOns={addOnOptions}
                      selected={addOns}
                      total={price.addOns}
                      nights={price.nights}
                      onToggle={(addOn) => setAddOns((list) => toggleAddOn(list, addOn))}
                      onQuantityChange={(id, quantity) => setAddOns((list) => setAddOnQuantity(list, id, quantity))}
                    />
                  </div>
                )}

                <PaymentTypeOptions value={paymentType} onChange={setPaymentType} />

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-primary-600 text-white py-3 rounded-lg font-semibold hover:bg-primary-700 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'กำลังดำเนินการ...' : 'ดำเนินการต่อ (ชำระเงิน)'}
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-1">
            <BookingSummary
              {...items}
              addOns={addOns}
              checkIn={request.checkIn}
              checkOut={request.checkOut}
              price={price}
              paymentType={paymentType}
              onRemove={(kind, id) => showRequest(withoutItem(request, kind, id))}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

// useSearchParams needs a Suspense boundary (Next.js 15), or the page can't be prerendered
export default function Page() {
  return (
    <Suspense>
      <NewBooking />
    </Suspense>
  )
}
