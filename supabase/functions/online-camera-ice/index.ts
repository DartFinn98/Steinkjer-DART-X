import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405, headers: corsHeaders })

  const authorization = request.headers.get('Authorization')
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!authorization || !url || !anonKey) return Response.json({ error: 'Authentication is required.' }, { status: 401, headers: corsHeaders })

  const client = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError || !user) return Response.json({ error: 'Authentication is required.' }, { status: 401, headers: corsHeaders })

  let matchId: unknown
  try {
    const body = await request.json()
    matchId = body?.matchId
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: corsHeaders })
  }
  if (typeof matchId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(matchId)) {
    return Response.json({ error: 'Invalid match.' }, { status: 400, headers: corsHeaders })
  }

  const { data: match, error: matchError } = await client.from('online_501_matches')
    .select('id, status').eq('id', matchId).maybeSingle()
  if (matchError) {
    console.error('Could not check online match:', matchError)
    return Response.json({ error: 'Could not check match.' }, { status: 500, headers: corsHeaders })
  }
  if (!match || !['active', 'bull_off', 'awaiting_confirmation'].includes(match.status)) {
    return Response.json({ error: 'An active match is required.' }, { status: 403, headers: corsHeaders })
  }

  const keyId = Deno.env.get('TURN_KEY_ID')
  const keySecret = Deno.env.get('TURN_KEY_API_TOKEN')
  if (!keyId || !keySecret) return Response.json({ error: 'Camera service is not configured.' }, { status: 503, headers: corsHeaders })

  let response: Response
  try {
    response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${keySecret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 14400 }),
    })
  } catch (error) {
    console.error('TURN request failed:', error)
    return Response.json({ error: 'Could not connect to camera service.' }, { status: 502, headers: corsHeaders })
  }
  if (!response.ok) {
    console.error('TURN service returned status', response.status)
    return Response.json({ error: 'Could not connect to camera service.' }, { status: 502, headers: corsHeaders })
  }
  let data: { iceServers?: unknown }
  try {
    data = await response.json()
  } catch (error) {
    console.error('TURN service returned invalid JSON:', error)
    return Response.json({ error: 'Invalid camera service response.' }, { status: 502, headers: corsHeaders })
  }
  if (!Array.isArray(data.iceServers) || data.iceServers.length === 0) {
    console.error('TURN service returned invalid ICE servers.')
    return Response.json({ error: 'Invalid camera service response.' }, { status: 502, headers: corsHeaders })
  }
  return Response.json({ iceServers: data.iceServers }, { headers: { ...corsHeaders, 'Cache-Control': 'no-store' } })
})
