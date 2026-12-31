import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './supabase'
import { errorText } from './errorText'

type Tournament = {
  id: string
  title: string
  organizer_id: string
  starts_at: string
  best_of_legs: number
  status: 'registration' | 'pool' | 'cup' | 'finished' | 'cancelled'
  cup_round: number
  winner_id: string | null
}
type Player = { user_id: string; display_name: string; pool_number: number | null }
type Fixture = {
  id: string
  phase: 'pool' | 'cup'
  round_number: number
  position: number
  pool_number: number | null
  player_one: string
  player_two: string | null
  winner: string | null
  player_one_legs: number | null
  player_two_legs: number | null
  walkover: boolean
  game_id: string | null
}
type Standing = { user_id: string; display_name: string; pool_number: number; wins: number; leg_difference: number; place: number }

function localDateTime() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const statusNames: Record<Tournament['status'], string> = {
  registration: 'Påmelding åpen', pool: 'Puljespill', cup: 'Cup', finished: 'Ferdig', cancelled: 'Avlyst',
}

export function OnlineTournaments({ userId, onGameInvited }: { userId: string; onGameInvited: (matchId: string) => void }) {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const [fixtures, setFixtures] = useState<Fixture[]>([])
  const [standings, setStandings] = useState<Standing[]>([])
  const [title, setTitle] = useState('')
  const [startTime, setStartTime] = useState(localDateTime)
  const [format, setFormat] = useState(3)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const mounted = useRef(false)
  const sequence = useRef(0)
  const busyRef = useRef(false)

  const refresh = useCallback(async () => {
    if (!supabase) throw new Error('Supabase er ikke konfigurert.')
    const request = ++sequence.current
    const [events, entries, games, results] = await Promise.all([
      supabase.from('online_tournaments').select('id, title, organizer_id, starts_at, best_of_legs, status, cup_round, winner_id').neq('status', 'cancelled').order('created_at', { ascending: false }).limit(50),
      selectedId ? supabase.from('online_tournament_players').select('user_id, display_name, pool_number').eq('tournament_id', selectedId).order('joined_at') : Promise.resolve({ data: [], error: null }),
      selectedId ? supabase.from('online_tournament_fixtures').select('id, phase, round_number, position, pool_number, player_one, player_two, winner, player_one_legs, player_two_legs, walkover, game_id').eq('tournament_id', selectedId).order('position') : Promise.resolve({ data: [], error: null }),
      selectedId ? supabase.rpc('online_tournament_standings', { target_tournament: selectedId }) : Promise.resolve({ data: [], error: null }),
    ])
    if (events.error) throw events.error
    if (entries.error) throw entries.error
    if (games.error) throw games.error
    if (results.error) throw results.error
    if (!mounted.current || request !== sequence.current) return
    setTournaments((events.data ?? []) as Tournament[])
    setPlayers((entries.data ?? []) as Player[])
    setFixtures((games.data ?? []) as Fixture[])
    setStandings((results.data ?? []) as Standing[])
    setRefreshError('')
  }, [selectedId])

  useEffect(() => {
    let active = true
    let polling = false
    mounted.current = true
    async function update() {
      if (polling) return
      polling = true
      try {
        await refresh()
      } catch (reason) {
        if (active) setRefreshError(`Kunne ikke hente netturneringer: ${errorText(reason)}`)
      } finally {
        polling = false
        if (active) setLoading(false)
      }
    }
    void update()
    const timer = window.setInterval(() => { void update() }, 5000)
    return () => {
      active = false
      mounted.current = false
      sequence.current += 1
      window.clearInterval(timer)
    }
  }, [refresh])

  async function act(name: string, args: Record<string, unknown>, after?: (data: unknown) => void) {
    if (!supabase || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const { data, error: actionError } = await supabase.rpc(name, args)
      if (actionError) throw actionError
      if (mounted.current) after?.(data)
      try {
        await refresh()
      } catch (reason) {
        if (mounted.current) setRefreshError(`Handlingen ble lagret, men visningen kunne ikke oppdateres: ${errorText(reason)}`)
      }
    } catch (reason) {
      if (mounted.current) setError(errorText(reason))
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }

  function create(event: FormEvent) {
    event.preventDefault()
    const date = new Date(startTime)
    if (!title.trim() || Number.isNaN(date.getTime())) {
      setError('Skriv inn turneringsnavn og en gyldig starttid.')
      return
    }
    void act('online_tournament_create', {
      tournament_title: title.trim(), tournament_start: date.toISOString(), match_format: format,
    }, (data) => {
      if (typeof data !== 'string') {
        setError('Turneringen ble opprettet, men svaret manglet ID. Oppdater listen.')
        return
      }
      setTitle('')
      setSelectedId(data)
    })
  }

  const selected = tournaments.find((tournament) => tournament.id === selectedId)
  const organizer = selected?.organizer_id === userId
  const joined = players.some((player) => player.user_id === userId)
  const names = new Map(players.map((player) => [player.user_id, player.display_name]))
  const nameOf = (id: string | null) => id ? names.get(id) ?? 'Ukjent spiller' : 'Walkover'
  const poolNumbers = Array.from(new Set(standings.map((standing) => standing.pool_number))).sort((a, b) => a - b)

  return <section className="online-panel online-tournaments" aria-labelledby="online-tournaments-title">
    <h2 id="online-tournaments-title">Egen netturnering</h2>
    <p>Opprett en 501-turnering for opptil 32 spillere. Alle kampene spilles på nett samme kveld.</p>
    <details>
      <summary>Opprett netturnering</summary>
      <form className="online-invite" onSubmit={create}>
        <label>Turneringsnavn<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Starttid<input type="datetime-local" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
        <label>Kampformat<select value={format} onChange={(event) => setFormat(Number(event.target.value))}>{[3, 5, 7, 9].map((value) => <option key={value} value={value}>Best av {value}</option>)}</select></label>
        <button className="primary-button" type="submit" disabled={busy}>Opprett</button>
      </form>
    </details>
    {error && <p className="online-error" role="alert">{error}</p>}
    {refreshError && <p className="online-error" role="alert">{refreshError}</p>}
    {loading ? <p role="status">Henter turneringer …</p> : tournaments.length === 0 && !refreshError ? <p>Ingen netturneringer ennå.</p> : null}
    {tournaments.length > 0 && <ul className="online-match-list">{tournaments.map((tournament) => <li key={tournament.id}>
      <button type="button" aria-pressed={selectedId === tournament.id} onClick={() => { setSelectedId(tournament.id); setPlayers([]); setFixtures([]); setStandings([]); setError('') }}>
        <strong>{tournament.title}</strong><span>{statusNames[tournament.status]} · {new Intl.DateTimeFormat('nb-NO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(tournament.starts_at))}</span>
      </button>
    </li>)}</ul>}
    {selected && <div className="online-tournament-detail">
      <h3>{selected.title}</h3>
      <p>{statusNames[selected.status]} · Best av {selected.best_of_legs} · {players.length}/32 påmeldte{organizer ? ' · Du er arrangør' : ''}</p>
      {selected.status === 'registration' && <div className="online-actions">
        <button type="button" disabled={busy} onClick={() => void act(joined ? 'online_tournament_leave' : 'online_tournament_join', { target_tournament: selected.id })}>{joined ? 'Meld meg av' : 'Meld meg på'}</button>
        {organizer && <><button type="button" disabled={busy || players.length < 4} onClick={() => {
          if (window.confirm('Starte turneringen og trekke puljer? Påmeldingen stenges.')) void act('online_tournament_start', { target_tournament: selected.id })
        }}>Trekk puljer og start</button><button type="button" disabled={busy} onClick={() => {
          if (window.confirm('Avlyse denne turneringen?')) void act('online_tournament_cancel', { target_tournament: selected.id }, () => setSelectedId(''))
        }}>Avlys turnering</button></>}
      </div>}
      {selected.status === 'registration' && <p>{players.length < 4 ? 'Minst fire spillere må melde seg på før start.' : 'Arrangøren kan starte turneringen.'}</p>}
      {players.length > 0 && selected.status === 'registration' && <p>Påmeldte: {players.map((player) => player.display_name).join(', ')}</p>}
      {poolNumbers.map((pool) => <div key={pool} className="online-tournament-group">
        <h4>Pulje {pool}</h4>
        <ol>{standings.filter((standing) => standing.pool_number === pool).sort((a, b) => a.place - b.place).map((standing) => <li key={standing.user_id}>{standing.display_name} – {standing.wins} seire, leggdifferanse {standing.leg_difference > 0 ? '+' : ''}{standing.leg_difference}</li>)}</ol>
      </div>)}
      {selected.status === 'finished' && <p role="status">Vinner: <strong>{nameOf(selected.winner_id)}</strong></p>}
      {fixtures.length > 0 && <><h4>Kamper</h4><ul className="online-tournament-fixtures">{fixtures.map((fixture) => {
        const currentPhase = selected.status === fixture.phase && (fixture.phase === 'pool' || fixture.round_number === selected.cup_round)
        const available = currentPhase && !fixture.winner && fixture.player_two !== null
        const ownGame = userId === fixture.player_one || userId === fixture.player_two
        return <li key={fixture.id}>
          <strong>{fixture.phase === 'pool' ? `Pulje ${fixture.pool_number}` : `Cup runde ${fixture.round_number}`}:</strong> {nameOf(fixture.player_one)} – {nameOf(fixture.player_two)}
          {fixture.winner ? <span> · {fixture.player_two ? `${fixture.player_one_legs ?? 0}–${fixture.player_two_legs ?? 0}${fixture.walkover ? ' (walkover)' : ''}` : 'videre på walkover'}</span> : fixture.game_id ? <span> · Invitasjon eller kamp pågår</span> : <span> · Klar</span>}
          {available && <div className="online-actions">
            {ownGame && !fixture.game_id && <button type="button" disabled={busy} onClick={() => void act('online_tournament_invite', { target_fixture: fixture.id }, (data) => {
              if (typeof data === 'string') onGameInvited(data)
              else setError('Invitasjonen ble sendt, men kampen kunne ikke åpnes. Se Dine nettkamper.')
            })}>Inviter til kamp</button>}
            {organizer && <details><summary>Gi walkover</summary><p>Velg spilleren som skal vinne kampen:</p>
              <button type="button" disabled={busy} onClick={() => {
                if (window.confirm(`Gi ${nameOf(fixture.player_one)} seier på walkover?${fixture.game_id ? ' Den åpne nettkampen blir avbrutt.' : ''}`)) void act('online_tournament_walkover', { target_fixture: fixture.id, selected_winner: fixture.player_one })
              }}>{nameOf(fixture.player_one)}</button>
              {fixture.player_two && <button type="button" disabled={busy} onClick={() => {
                if (window.confirm(`Gi ${nameOf(fixture.player_two)} seier på walkover?${fixture.game_id ? ' Den åpne nettkampen blir avbrutt.' : ''}`)) void act('online_tournament_walkover', { target_fixture: fixture.id, selected_winner: fixture.player_two })
              }}>{nameOf(fixture.player_two)}</button>}
            </details>}
          </div>}
        </li>
      })}</ul></>}
      <p>Alle i puljen møter hverandre én gang. Med færre enn 16 deltakere går alle videre til cup; ellers går de to beste i hver pulje videre. Ved likt antall seire og lik leggdifferanse avgjør innbyrdes oppgjør; hvis det fortsatt er likt, avgjør navn og deretter spiller-ID. Neste cuprunde trekkes automatisk.</p>
      {organizer && <p>Walkover avbryter en eventuell åpen kamp eller invitasjon.</p>}
    </div>}
  </section>
}
