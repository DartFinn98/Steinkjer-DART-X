import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('samtidige turneringsendringer avvises uten å overskrive lagret kamp', async () => {
  const originalFetch = globalThis.fetch
  const originalUrl = process.env.VITE_SUPABASE_URL
  const originalKey = process.env.VITE_SUPABASE_ANON_KEY
  const onlineDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine')
  process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:39999'
  process.env.VITE_SUPABASE_ANON_KEY = 'test'
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true })
  let row = {
    event_date: '2026-01-01', participants: [], matches: [], pool_courts: {},
    cup_round: 0, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
  }
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input))
    assert.equal(url.origin, 'http://127.0.0.1:39999')
    assert.equal(init.method, 'PATCH')
    assert.equal(url.searchParams.get('event_date'), `eq.${row.event_date}`)
    if (url.searchParams.get('updated_at') !== `eq.${row.updated_at}`) {
      return Response.json([])
    }
    row = { ...row, ...JSON.parse(init.body) }
    return Response.json([row])
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' })
  try {
    const { saveTournamentChanges } = await vite.ssrLoadModule('/src/database.ts')
    const original = {
      eventDate: row.event_date, participants: [], matches: [], poolCourts: {},
      cupRound: 0, createdAt: row.created_at, updatedAt: row.updated_at,
    }
    const saved = await saveTournamentChanges(original, { ...original, matches: [{ id: 'walkover' }] })
    assert.equal(saved.matches[0].id, 'walkover')
    await assert.rejects(saveTournamentChanges(original, { ...original, matches: [] }), /annen bruker/)
    assert.equal(row.matches[0].id, 'walkover')
  } finally {
    await vite.close()
    globalThis.fetch = originalFetch
    if (originalUrl === undefined) delete process.env.VITE_SUPABASE_URL
    else process.env.VITE_SUPABASE_URL = originalUrl
    if (originalKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY
    else process.env.VITE_SUPABASE_ANON_KEY = originalKey
    if (onlineDescriptor) Object.defineProperty(globalThis.navigator, 'onLine', onlineDescriptor)
    else delete globalThis.navigator.onLine
  }
})
