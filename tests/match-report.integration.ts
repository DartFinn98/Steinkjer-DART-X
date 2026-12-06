let handler: (request: Request) => Promise<Response>
Object.defineProperty(Deno, 'serve', { value: (callback: typeof handler) => { handler = callback } })
for (const [key, value] of Object.entries({
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service',
  RESEND_API_KEY: 'test-resend',
  RESEND_FROM_EMAIL: 'test@example.test',
})) Deno.env.set(key, value)

const sent: { to: string[]; key: string | null }[] = []
const userA = '00000000-0000-4000-8000-000000000001'
const userB = '00000000-0000-4000-8000-000000000002'
const userC = '00000000-0000-4000-8000-000000000003'
let failureAt = 0
globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const request = new Request(input, init)
  const url = new URL(request.url)
  const json = (body: unknown, status = 200) => Response.json(body, { status })
  if (url.hostname === 'api.resend.com') {
    const body = await request.json()
    sent.push({ to: body.to, key: request.headers.get('Idempotency-Key') })
    return sent.length === failureAt ? json({ error: 'test' }, 500) : json({ id: 'accepted' })
  }
  if (url.hostname !== 'supabase.test') throw new Error(`Unexpected request: ${url.hostname}`)
  if (url.pathname === '/auth/v1/user') return json({ id: 'admin', email: 'admin@example.test' })
  if (url.pathname.startsWith('/auth/v1/admin/users/')) {
    const id = url.pathname.split('/').pop()
    return json({ id, email: `${id}@example.test`, email_confirmed_at: '2026-01-01T00:00:00Z' })
  }
  if (url.pathname === '/rest/v1/rpc/is_club_admin') return json(true)
  if (url.pathname === '/rest/v1/club_tournaments') return json({
    participants: [{ signupId: 'a', playerName: 'Spiller A' }, { signupId: 'b', playerName: 'Spiller B' }],
    matches: [{ id: 'match', playerOneSignupId: 'a', playerTwoSignupId: 'b', playerOneLegs: 2, playerTwoLegs: 1, winnerSignupId: 'a', bestOfLegs: 3 }],
  })
  if (url.pathname === '/rest/v1/club_signups') return json([
    { id: 'a', signed_up_by: userA }, { id: 'b', signed_up_by: userB },
  ])
  if (url.pathname === '/rest/v1/member_player_profiles') return json([
    { user_id: userA }, { user_id: userC },
  ])
  throw new Error(`Unexpected request: ${url.pathname}`)
}

await import('../supabase/functions/send-match-report/index.ts')
const player = (name: string, legsWon: number) => ({
  name, legsWon, score: 0, average3: 50, pointsScored: 501, dartsThrown: 30,
  tons: 1, oneEighties: 0, highestVisit: 100, visits: [],
})
const report = {
  id: 'report-1', playedAt: '2026-01-01', winnerName: 'Spiller A', bestOfLegs: 3,
  players: [player('Spiller A', 2), player('Spiller B', 1)],
}
const tournament = { eventDate: '2026-01-01', matchId: 'match' }
const call = (body: unknown) => handler(new Request('https://function.test', {
  method: 'POST', headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
  body: JSON.stringify(body),
}))
function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

let response = await call({ ...report, tournament })
let result = await response.json()
assert(response.status === 200 && result.recipientCount === 3 && result.sent === true, 'Tournament recipients were not merged')
assert(sent.length === 3 && new Set(sent.map((item) => item.to[0])).size === 3, 'Recipients were duplicated or missing')
assert(sent.every((item) => item.key?.startsWith('tournament/report-1/')), 'Tournament idempotency key missing')
sent.length = 0
response = await call({ ...report, winnerName: 'Spiller B', tournament })
assert(response.status === 409 && sent.length === 0, 'Mismatched result must not send email')
response = await call(report)
result = await response.json()
assert(response.status === 200 && result.recipientCount === 2, 'Existing linked-profile delivery changed')
assert(sent.every((item) => item.key === null), 'Ordinary match idempotency behavior changed')
sent.length = 0
failureAt = 2
response = await call({ ...report, tournament })
assert(response.status === 502 && sent.length === 2, 'Partial provider failures must be reported')
const firstKey = sent[0].key
sent.length = 0
failureAt = 0
response = await call({ ...report, tournament })
assert(response.status === 200 && sent[0].key === firstKey, 'Retry must reuse the recipient idempotency key')
console.log('Edge Function integration checks passed')
