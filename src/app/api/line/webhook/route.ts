import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import { verifyLineSignature } from '@/lib/line'
import { handleLineEvents, type LineEvent } from '@/server/services/lineBot'

export const dynamic = 'force-dynamic'

/** LINE Messaging API webhook (signature-verified): staff ask "ห้องว่าง ..." in their group */
export async function POST(request: NextRequest) {
  const secret = process.env.LINE_MESSAGING_CHANNEL_SECRET
  if (!secret) {
    console.error('LINE webhook: LINE_MESSAGING_CHANNEL_SECRET is not set')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  // The raw body is required for signature verification
  const rawBody = await request.text()
  if (!verifyLineSignature(rawBody, request.headers.get('x-line-signature'), secret)) {
    // Usually LINE_MESSAGING_CHANNEL_SECRET is the LINE Login channel's secret instead of the Messaging API one
    console.error('LINE webhook: signature verification failed')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let events: LineEvent[]
  try {
    events = (JSON.parse(rawBody) as { events?: LineEvent[] }).events ?? []
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  // The console's "Verify" button sends no events. Always 200 once verified, so LINE doesn't retry.
  if (events.length) {
    await connectDB()
    await handleLineEvents(events)
  }
  return NextResponse.json({ received: true })
}
