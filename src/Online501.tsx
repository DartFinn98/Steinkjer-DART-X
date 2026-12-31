import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { needsCheckoutDeclaration, parseVisitTotal, previewVisit } from './scoreEntry'
import type { ColorPair } from './scoreboardColors'
import { summarizePlayer } from './stats'
import { checkoutOpportunities, isNewOwnTurn } from './onlineMatchStats'
import { supabase } from './supabase'
import { OnlineCamera } from './OnlineCamera'
import { OnlineTournaments } from './OnlineTournaments'
import { errorText } from './errorText'

type OnlinePlayer = { user_id: string; display_name: string }
type TournamentSignup = { signup_id: string; event_date: string; player_name: string; confirmed: boolean }
type TournamentCandidate = { event_date: string; match_id: string; player_one_name: string; player_two_name: string; best_of_legs: number }
type PlayerColor = { user_id: string; player_background: string; player_text: string }
type OnlineVisit = { submissionId: string; player: string; total: number; dartsThrown: number; legNumber: number; bust: boolean; checkout: boolean }
type PendingVisit = {
  match_id: string
  expected_revision: number
  submission_id: string
  visit_total: number
  darts_thrown: number
  double_out: boolean
  declared_bust: boolean
}
type CheckoutPrompt = { matchId: string; revision: number; total: number }
type OnlineMatch = {
  id: string
  player_one: string
  player_two: string
  invited_by: string
  player_one_name: string
  player_two_name: string
  tournament_event_date: string | null
  standalone_tournament_fixture_id?: string | null
  status: 'pending' | 'active' | 'bull_off' | 'awaiting_confirmation' | 'declined' | 'cancelled' | 'finished'
  best_of_legs: number
  player_one_score: number
  player_two_score: number
  player_one_legs: number
  player_two_legs: number
  player_one_darts: number
  player_two_darts: number
  player_one_bull_vote: string | null
  player_two_bull_vote: string | null
  current_player: string
  winner: string | null
  revision: number
  visits: OnlineVisit[]
  previous_state: object | null
}

export function Online501({ userId, boardColors }: { userId: string; boardColors: ColorPair | null }) {
  const [players, setPlayers] = useState<OnlinePlayer[]>([])
  const [tournamentSignups, setTournamentSignups] = useState<TournamentSignup[]>([])
  const [tournamentCandidates, setTournamentCandidates] = useState<TournamentCandidate[]>([])
  const [playerColors, setPlayerColors] = useState<PlayerColor[]>([])
  const [matches, setMatches] = useState<OnlineMatch[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [opponent, setOpponent] = useState('')
  const [format, setFormat] = useState(3)
  const [total, setTotal] = useState('')
  const [darts, setDarts] = useState(3)
  const [bust, setBust] = useState(false)
  const [checkoutPrompt, setCheckoutPrompt] = useState<CheckoutPrompt | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [lastSynced, setLastSynced] = useState<Date | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundBusy, setSoundBusy] = useState(false)
  const [soundError, setSoundError] = useState('')
  const [pendingVisit, setPendingVisit] = useState<PendingVisit | null>(null)
  const pendingVisitRef = useRef<PendingVisit | null>(null)
  const stageScoreInputRef = useRef<HTMLInputElement>(null)
  const scoreInputRef = useRef<HTMLInputElement>(null)
  const checkoutReturnFocus = useRef<HTMLInputElement | null>(null)
  const requestSequence = useRef(0)
  const mounted = useRef(false)
  const busyRef = useRef(false)
  const turnAudio = useRef<AudioContext | null>(null)
  const previousTurn = useRef<{ matchId: string; ownTurn: boolean } | null>(null)

  const refresh = useCallback(async () => {
    if (!supabase) throw new Error('Supabase er ikke konfigurert.')
    const sequence = ++requestSequence.current
    const [directory, games, hidden, signups, candidates, colors] = await Promise.all([
      supabase.rpc('online_501_players'),
      supabase.from('online_501_matches').select('*').order('created_at', { ascending: false }),
      supabase.from('online_501_hidden_matches').select('match_id'),
      supabase.rpc('online_501_my_tournament_signups'),
      supabase.rpc('online_501_tournament_candidates'),
      supabase.rpc('online_501_player_colors'),
    ])
    if (!mounted.current || sequence !== requestSequence.current) return
    if (directory.error) throw directory.error
    if (games.error) throw games.error
    if (hidden.error) throw hidden.error
    if (signups.error) throw signups.error
    if (candidates.error) throw candidates.error
    if (colors.error) throw colors.error
    setPlayers((directory.data ?? []) as OnlinePlayer[])
    setTournamentSignups((signups.data ?? []) as TournamentSignup[])
    setTournamentCandidates((candidates.data ?? []) as TournamentCandidate[])
    setPlayerColors((colors.data ?? []) as PlayerColor[])
    setMatches((current) => {
      const hiddenIds = new Set((hidden.data ?? []).map((item: { match_id: string }) => item.match_id))
      const received = ((games.data ?? []) as OnlineMatch[]).filter((game) => !hiddenIds.has(game.id))
      return received.map((game) => {
        const existing = current.find((item) => item.id === game.id)
        return existing && existing.revision > game.revision ? existing : game
      })
    })
    setRefreshError('')
    setLastSynced(new Date())
  }, [])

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
        if (active) setRefreshError(`Kunne ikke oppdatere nettkampene: ${errorText(reason)}`)
      } finally {
        polling = false
        if (active) setLoading(false)
      }
    }
    void update()
    const timer = window.setInterval(() => { void update() }, 5000)
    const handleOnline = () => { setIsOnline(true); void update() }
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      active = false
      mounted.current = false
      window.clearInterval(timer)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [refresh])

  useEffect(() => () => {
    const audio = turnAudio.current
    if (audio && audio.state !== 'closed') void audio.close().catch((reason: unknown) => console.error('Kunne ikke avslutte turlyden:', reason))
  }, [])

  useEffect(() => {
    const pending = pendingVisitRef.current
    if (!pending || !matches.some((match) => match.id === pending.match_id && match.visits.some((visit) => visit.submissionId === pending.submission_id))) return
    pendingVisitRef.current = null
    setPendingVisit(null)
    setTotal('')
    setDarts(3)
    setBust(false)
    setError('')
  }, [matches])

  const game = matches.find((item) => item.id === selectedId)
  const ownScore = game?.player_one === userId ? game.player_one_score : game?.player_two_score
  const ownDarts = game?.player_one === userId ? game.player_one_darts : game?.player_two_darts
  const visitPreview = ownScore === undefined ? null : previewVisit(total, ownScore, bust)
  const maxDarts = Math.min(3, 42 - (ownDarts ?? 0))
  const selectedDarts = Math.min(darts, maxDarts)
  const lastVisit = game?.visits.at(-1)

  useEffect(() => {
    if (!checkoutPrompt || (game?.id === checkoutPrompt.matchId && game.revision === checkoutPrompt.revision
      && game.status === 'active' && game.current_player === userId)) return
    setCheckoutPrompt(null)
    setError('Kampen har endret seg. Kontroller stillingen før du fører turen.')
  }, [checkoutPrompt, game?.id, game?.revision, game?.status, game?.current_player, userId])

  useEffect(() => {
    if (!game) {
      previousTurn.current = null
      return
    }
    const current = { matchId: game.id, ownTurn: game.status === 'active' && game.current_player === userId }
    if (soundEnabled && isNewOwnTurn(previousTurn.current, current)) {
      const audio = turnAudio.current
      try {
        if (!audio || audio.state !== 'running') throw new Error('Lydavspilling er satt på pause.')
        const oscillator = audio.createOscillator()
        const volume = audio.createGain()
        oscillator.frequency.value = 660
        volume.gain.setValueAtTime(0.08, audio.currentTime)
        volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25)
        oscillator.connect(volume)
        volume.connect(audio.destination)
        oscillator.start()
        oscillator.stop(audio.currentTime + 0.25)
      } catch (reason) {
        console.error('Kunne ikke spille turvarsel:', reason)
        setSoundEnabled(false)
        setSoundError('Turlyden kunne ikke spilles. Slå den på igjen for å prøve på nytt.')
      }
    }
    previousTurn.current = current
  }, [game?.id, game?.status, game?.current_player, soundEnabled, userId])

  async function enableTurnSound() {
    setSoundBusy(true)
    setSoundError('')
    try {
      if (!window.AudioContext) throw new Error('Nettleseren støtter ikke turlyd.')
      const audio = turnAudio.current ?? new AudioContext()
      turnAudio.current = audio
      await audio.resume()
      if (audio.state !== 'running') throw new Error('Lydavspilling kunne ikke startes.')
      if (mounted.current) setSoundEnabled(true)
    } catch (reason) {
      console.error('Kunne ikke aktivere turlyd:', reason)
      if (mounted.current) setSoundError('Kunne ikke aktivere turlyd. Kontroller lydinnstillingene og prøv igjen.')
    } finally {
      if (mounted.current) setSoundBusy(false)
    }
  }

  async function act(name: string, args: Record<string, unknown>, after?: () => void, onRejected?: () => void) {
    if (busyRef.current) return
    if (pendingVisitRef.current && name !== 'online_501_throw') {
      setError('Avklar turen som venter før du gjør noe annet.')
      return
    }
    if (!supabase) {
      setError('Supabase er ikke konfigurert.')
      return
    }
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const { error: rpcError } = await supabase.rpc(name, args)
      if (rpcError) {
        if (rpcError.code === 'P0001') onRejected?.()
        throw rpcError
      }
      if (mounted.current) after?.()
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

  function submitVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!game || busyRef.current || checkoutPrompt) return
    if (pendingVisitRef.current) {
      void act('online_501_throw', pendingVisitRef.current, clearVisit, clearPendingVisit)
      return
    }
    const parsed = parseVisitTotal(total)
    if (parsed === null) {
      setError('Skriv inn en totalsum fra 0 til 180.')
      return
    }
    if (needsCheckoutDeclaration(total, ownScore, bust)) {
      checkoutReturnFocus.current = event.currentTarget.querySelector('input')
      setError('')
      setCheckoutPrompt({ matchId: game.id, revision: game.revision, total: parsed })
      return
    }
    sendVisit(parsed, false, bust)
  }

  function sendVisit(visitTotal: number, isDoubleOut: boolean, isBust: boolean, dartsThrown = selectedDarts) {
    if (!game || busyRef.current || pendingVisitRef.current) return
    const pending: PendingVisit = {
      match_id: game.id, expected_revision: game.revision, submission_id: crypto.randomUUID(),
      visit_total: visitTotal, darts_thrown: dartsThrown, double_out: isDoubleOut, declared_bust: isBust,
    }
    pendingVisitRef.current = pending
    setPendingVisit(pending)
    void act('online_501_throw', pending, clearVisit, clearPendingVisit)
  }

  function cancelCheckout() {
    setCheckoutPrompt(null)
    checkoutReturnFocus.current?.focus()
  }

  function confirmCheckout(count: number) {
    if (!checkoutPrompt || !game || game.id !== checkoutPrompt.matchId || game.revision !== checkoutPrompt.revision
      || game.status !== 'active' || game.current_player !== userId || count > maxDarts || busyRef.current || pendingVisitRef.current) {
      setCheckoutPrompt(null)
      setError('Kampen har endret seg. Kontroller stillingen før du fører turen.')
      return
    }
    setCheckoutPrompt(null)
    sendVisit(checkoutPrompt.total, true, false, count)
  }

  function handleCheckoutKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      cancelCheckout()
    } else if (event.key === 'Tab') {
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
  }

  function clearPendingVisit() {
    pendingVisitRef.current = null
    if (mounted.current) setPendingVisit(null)
  }

  function clearVisit() {
    clearPendingVisit()
    setTotal('')
    setDarts(3)
    setBust(false)
    setCheckoutPrompt(null)
  }

  function editTotal(value: string) {
    setTotal(value)
    setError('')
  }

  useEffect(() => {
    if (!game || game.status !== 'active' || game.current_player !== userId || maxDarts <= 0) return
    function onKeyDown(event: KeyboardEvent) {
      if (!/^[0-9]$/.test(event.key) || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey
        || event.isComposing || busyRef.current || pendingVisitRef.current
        || document.querySelector('[role="dialog"][aria-modal="true"]')
        || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="slider"], [role="spinbutton"], [role="combobox"]'))) return
      const input = [stageScoreInputRef.current, scoreInputRef.current].find((item) => item && item.getClientRects().length > 0)
      if (!input || input.disabled) return
      event.preventDefault()
      input.focus({ preventScroll: true })
      setTotal((value) => value + event.key)
      setError('')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    if (!game || game.status !== 'active' || game.current_player !== userId || !isOnline || maxDarts <= 0) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== ' ' || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey
        || event.isComposing || busyRef.current || pendingVisitRef.current
        || document.querySelector('[role="dialog"][aria-modal="true"]')
        || (event.target !== document.body && event.target !== stageScoreInputRef.current && event.target !== scoreInputRef.current)) return
      event.preventDefault()
      sendVisit(0, false, true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const boardStyle = boardColors
    ? { '--online-board-background': boardColors.background, '--online-board-text': boardColors.text } as CSSProperties
    : undefined

  return <section className={`online-page${boardColors ? ' is-custom' : ''}${game ? ' has-selected-match' : ''}`} style={boardStyle}>
    {!game && <>
    <div className="online-heading">
      <div className="online-lobby-brand" aria-hidden="true"><img src="/logo.png" alt="" /><span>STEINKJER DART-X</span></div>
      <p className="eyebrow">SPILL SAMMEN PÅ NETT</p><h1>Nettkamp<span className="title-period">.</span></h1><p>Inviter en spiller til 501. Begge må være innlogget, og hver spiller fører bare sin egen tur. Pågående kamper vises med navn og stilling under Live, også for besøkende.</p>
    </div>
    <details className="online-panel">
      <summary>Slik spiller dere på nett</summary>
      <ol>
        <li>Logg inn på hver deres enhet. Inviter motstanderen og be vedkommende godta invitasjonen.</li>
        <li>Den som inviterer starter. Før totalsum og antall piler på din tur. Ved utgang velger du antall piler i turen, eller markerer bust ved behov.</li>
        <li>For turnering må begge først melde på seg selv og bekrefte påmeldingen her. Motstanderen bekrefter sluttresultatet før det lagres.</li>
      </ol>
      <p>En tur kan angres før motstanderen har ført eller bekreftet resultatet. Ved 42 piler hver kaster dere mot bull og velger samme vinner.</p>
    </details>
    {error && <p className="online-error" role="alert">{error}</p>}
    {refreshError && <p className="online-error" role="alert">{refreshError}</p>}
    {loading && <p role="status">Laster nettkamper …</p>}
    <OnlineTournaments userId={userId} onGameInvited={(matchId) => {
      setSelectedId(matchId)
      void refresh().catch((reason: unknown) => setRefreshError(`Invitasjonen ble sendt, men kampene kunne ikke oppdateres: ${errorText(reason)}`))
    }} />
    <section className="online-panel">
      <h2>Inviter til treningskamp</h2>
      <div className="online-invite">
        <label>Motstander<select disabled={busy} value={opponent} onChange={(event) => setOpponent(event.target.value)}><option value="">Velg spiller</option>{players.map((player) => <option key={player.user_id} value={player.user_id}>{player.display_name} · {player.user_id.slice(0, 8)}</option>)}</select></label>
        <label>Kampformat<select disabled={busy} value={format} onChange={(event) => setFormat(Number(event.target.value))}>{[3, 5, 7, 9].map((value) => <option key={value} value={value}>Best av {value}</option>)}</select></label>
        <button className="primary-button" type="button" disabled={!opponent || busy} onClick={() => void act('online_501_invite', { opponent, match_format: format }, () => setOpponent(''))}>Send invitasjon</button>
      </div>
    </section>
    <section className="online-panel">
      <h2>Dine nettkamper</h2>
      {matches.length === 0 ? <p>Ingen invitasjoner eller kamper ennå.</p> : <ul className="online-match-list">{matches.map((item) => <li key={item.id} className="online-match-list-item"><button type="button" disabled={busy || pendingVisit !== null} aria-pressed={selectedId === item.id} onClick={() => { setSelectedId(item.id); editTotal('') }}><strong>{item.player_one_name} – {item.player_two_name}</strong><span>{item.tournament_event_date || item.standalone_tournament_fixture_id ? 'Turnering · ' : 'Trening · '}{item.status === 'pending' ? item.invited_by !== userId ? 'Invitasjon til deg' : 'Venter på svar' : item.status === 'finished' ? 'Ferdig' : item.status === 'declined' ? 'Avslått' : item.status === 'cancelled' ? 'Avbrutt' : item.status === 'awaiting_confirmation' ? 'Venter på bekreftelse' : 'Pågår'} · Best av {item.best_of_legs}</span></button>{['finished', 'cancelled', 'declined'].includes(item.status) && <button className="online-hide-match" type="button" disabled={busy || pendingVisit !== null} aria-label={`Fjern ${item.player_one_name} mot ${item.player_two_name} fra min liste`} onClick={() => {
        if (window.confirm('Fjerne kampen fra din liste? Motstanderen og resultater påvirkes ikke.')) {
          void act('online_501_hide_match', { target_match_id: item.id }, () => setMatches((current) => current.filter((match) => match.id !== item.id)))
        }
      }}>Fjern fra listen</button>}</li>)}</ul>}
    </section>
    {tournamentSignups.length > 0 && <section className="online-panel">
      <h2>Påmelding til netturnering</h2>
      <p>Bekreft bare påmeldinger som gjelder deg selv. Hvis påmeldingen endres, må du bekrefte på nytt.</p>
      <ul className="online-match-list">{tournamentSignups.map((signup) => <li key={signup.signup_id}>
        <button type="button" disabled={busy || signup.confirmed} onClick={() => void act('online_501_confirm_tournament_signup', { target_signup_id: signup.signup_id })}>
          <strong>{signup.player_name} · {signup.event_date.split('-').reverse().join('.')}</strong>
          <span>{signup.confirmed ? 'Bekreftet av deg' : 'Bekreft at denne påmeldingen gjelder deg'}</span>
        </button>
      </li>)}</ul>
    </section>}
    {tournamentSignups.some((signup) => signup.confirmed) && <section className="online-panel">
      <h2>Inviter til turneringskamp</h2>
      {tournamentCandidates.length === 0 ? <p>Ingen kamper er klare for invitasjon. Begge spillerne må ha bekreftet påmeldingen.</p>
        : <ul className="online-match-list">{tournamentCandidates.map((candidate) => <li key={`${candidate.event_date}:${candidate.match_id}`}>
          <button type="button" disabled={busy} onClick={() => void act('online_501_invite_tournament', { target_event_date: candidate.event_date, target_match_id: candidate.match_id })}>
            <strong>{candidate.player_one_name} – {candidate.player_two_name}</strong>
            <span>{candidate.event_date.split('-').reverse().join('.')} · Best av {candidate.best_of_legs} · Send invitasjon</span>
          </button>
        </li>)}</ul>}
    </section>}
    </>}
    {game && <>
    <div className="online-match-heading">
      <div className="online-match-brand"><img src="/logo.png" alt="" /><div><p className="eyebrow">STEINKJER DART-X / {game.tournament_event_date || game.standalone_tournament_fixture_id ? 'TURNERING' : 'TRENING'}</p><h1>NETTKAMP 501</h1><p>BEST AV {game.best_of_legs}</p></div></div>
      <div className="tournament-legs-score" aria-label={`Legg ${game.player_one_legs} mot ${game.player_two_legs}`}><span>LEGG</span><strong>{game.player_one_legs} <i>–</i> {game.player_two_legs}</strong></div>
      <button type="button" className="online-back-button" disabled={busy || pendingVisit !== null} onClick={() => { setSelectedId(''); clearVisit(); setError('') }}>← Tilbake til nettkamper</button>
    </div>
    {error && <p className="online-error" role="alert">{error}</p>}
    {refreshError && <p className="online-error" role="alert">{refreshError}</p>}
    <div className="online-match-status">
      <p role="status">{!isOnline ? 'Ingen nettforbindelse. Stillingen oppdateres når nettet er tilbake.' : refreshError ? 'Kampen kunne ikke oppdateres. Prøver igjen automatisk.' : lastSynced ? 'Kampoppdatering er aktiv.' : 'Kobler til kampen …'}</p>
      {lastSynced && <time dateTime={lastSynced.toISOString()}>Sist oppdatert kl. {lastSynced.toLocaleTimeString('nb-NO')}.</time>}
      {game.status === 'active' && <><p role="status">{game.current_player === userId ? 'Det er din tur.' : 'Det er motstanderens tur.'}</p>
        <button type="button" disabled={soundBusy} aria-pressed={soundEnabled} onClick={() => soundEnabled ? setSoundEnabled(false) : void enableTurnSound()}>{soundBusy ? 'Aktiverer turlyd …' : soundEnabled ? 'Slå av turlyd' : 'Slå på turlyd'}</button></>}
      {soundError && <p role="alert">{soundError}</p>}
    </div>
    <section className="online-panel online-match-panel" aria-label="Valgt nettkamp">
      {pendingVisit && <div role="status"><p>Turen kan allerede være lagret. Vent på oppdatering eller send den samme turen på nytt.</p><button type="button" disabled={busy} onClick={() => void act('online_501_throw', pendingVisit, clearVisit, clearPendingVisit)}>Send samme tur på nytt</button></div>}
      {game.status === 'pending' ? <div><h2>Invitasjon</h2><p>{game.invited_by === game.player_one ? game.player_one_name : game.player_two_name} inviterer til {game.tournament_event_date || game.standalone_tournament_fixture_id ? 'turneringskamp' : 'treningskamp'}. Når kampen starter, vises navn og stilling offentlig under Live.</p>{game.invited_by !== userId && <div className="online-actions"><button className="primary-button" type="button" disabled={busy} onClick={() => void act('online_501_respond', { match_id: game.id, accept_invitation: true })}>Godta</button><button type="button" disabled={busy} onClick={() => void act('online_501_respond', { match_id: game.id, accept_invitation: false })}>Avslå</button></div>}</div>
        : game.status === 'declined' || game.status === 'cancelled' ? <p>{game.status === 'declined' ? 'Invitasjonen ble avslått.' : 'Kampen ble avbrutt.'}</p>
          : <><div className="online-scoreboard tournament-scoreboard">
            <div className="online-stage">
            {['active', 'bull_off', 'awaiting_confirmation'].includes(game.status) && <OnlineCamera
              key={game.id}
              matchId={game.id}
              userId={userId}
              opponentId={game.player_one === userId ? game.player_two : game.player_one}
              initiator={game.player_one === userId}
              activeCamera={game.status === 'active' ? game.current_player === userId ? 'mine' : 'opponent' : 'both'}
              playerOneName={game.player_one_name}
              playerTwoName={game.player_two_name}
            />}
            {game.status === 'finished' && <div className="online-stage-no-camera" aria-hidden="true"><span>Kamera er av</span><span>Kamera er av</span><span>Kamera er av</span><span>Kamera er av</span></div>}
            {([1, 2] as const).map((number) => {
            const id = number === 1 ? game.player_one : game.player_two
            const name = number === 1 ? game.player_one_name : game.player_two_name
            const score = number === 1 ? game.player_one_score : game.player_two_score
            const legs = number === 1 ? game.player_one_legs : game.player_two_legs
            const dartsUsed = number === 1 ? game.player_one_darts : game.player_two_darts
            const colors = playerColors.find((item) => item.user_id === id)
            const playerStyle = colors ? { '--player-background': colors.player_background, '--player-text': colors.player_text } as CSSProperties : undefined
            const visits = game.visits.filter((visit) => visit.player === id)
            const stats = summarizePlayer({ id, name, score, visits: visits.map((visit) => ({ ...visit, darts: null })) }, legs)
            const legNumber = game.player_one_legs + game.player_two_legs + (game.status === 'finished' || game.status === 'awaiting_confirmation' ? 0 : 1)
            const playerLastVisit = visits.filter((visit) => visit.legNumber === legNumber).at(-1)
            const legsToWin = Math.floor(game.best_of_legs / 2) + 1
            const active = game.status === 'active' && game.current_player === id
            return <article className={`player-card online-score-card online-player-${number}${active ? ' is-active' : ''}${colors ? ' has-custom-colors' : ''}`} key={id} style={playerStyle}>
              <div className="player-card-top"><div className="player-name-wrap"><span className="player-number">{String(number).padStart(2, '0')}</span><h2>{name}{id === userId ? ' · deg' : ''}</h2></div>{active && <span className="turn-tag">{id === userId ? 'DIN TUR' : 'KASTER'}</span>}</div>
              <div className="score-display" aria-label={`${score} poeng`}>{score}</div>
              <div className="online-stage-highlights"><span>SNITT: {stats.average3.toFixed(1)}</span><span>180: {stats.oneEighties}</span><span>HØYESTE: {stats.highestVisit}</span></div>
              <div className="legs-progress" aria-label={`${legs} av ${legsToWin} legg`}><div>{Array.from({ length: legsToWin }, (_, index) => <span key={index} className={index < legs ? 'leg-pip earned' : 'leg-pip'} />)}</div><span>{legs} / {legsToWin} LEGG</span></div>
              <div className="player-stats">
                <div><strong>{stats.average3.toFixed(1)}</strong><span>3-PILSSNITT</span></div>
                <div><strong>{(stats.first9Average ?? 0).toFixed(1)}</strong><span>FØRSTE 9</span></div>
                <div><strong>{stats.tons}</strong><span>100+</span></div>
                <div><strong>{stats.tons140 ?? 0}</strong><span>140+</span></div>
                <div><strong>{stats.oneEighties}</strong><span>180</span></div>
                <div><strong>{stats.highestVisit}</strong><span>HØYESTE</span></div>
                <div><strong>{stats.highestCheckout || '—'}</strong><span>HØYESTE UT</span></div>
                <div><strong>{stats.fastestCheckoutDarts ?? '—'}</strong><span>RASK 501</span></div>
              </div>
              <div className="player-card-bottom"><span>{dartsUsed} PILER</span><span className="last-visit">SISTE TUR: <strong>{playerLastVisit ? playerLastVisit.bust ? 'BUST' : `${playerLastVisit.total}${playerLastVisit.checkout ? ' · UTGANG' : ''}` : '—'}</strong></span></div>
            </article>
          })}
            <section className="online-match-center" aria-label="Kampoversikt">
              <div><span>LEGG</span><strong>{game.player_one_legs} – {game.player_two_legs}</strong><small>BEST AV {game.best_of_legs}</small></div>
              <div><span>SISTE TUR</span><strong>{lastVisit ? lastVisit.bust ? 'BUST' : lastVisit.total : '—'}</strong>{lastVisit && <small>{lastVisit.player === game.player_one ? game.player_one_name : game.player_two_name}</small>}</div>
              <div><span>HØYESTE UTGANG</span><strong>{Math.max(0, ...game.visits.filter((visit) => visit.checkout && !visit.bust).map((visit) => visit.total)) || '—'}</strong></div>
            </section>
            <div className="online-stage-entry">
              {game.status === 'active' && game.current_player === userId && !pendingVisit
                ? <form onSubmit={submitVisit}>
                  <label className="online-stage-entry-label">Totalsum · mellomrom = bust<input ref={stageScoreInputRef} disabled={busy} value={total} onChange={(event) => editTotal(event.target.value)} inputMode="numeric" autoComplete="off" placeholder="0–180" aria-describedby="online-stage-score-preview" required /></label>
                  <button type="submit" disabled={busy || maxDarts <= 0}>Før poeng</button>
                  <p id="online-stage-score-preview" className="online-stage-preview" aria-live="polite">{visitPreview}</p>
                </form>
                : <p>{game.status === 'active' ? 'Venter på neste tur' : game.status === 'finished' ? 'Kampen er ferdig' : 'Se kampstatus nedenfor'}</p>}
            </div>
            </div>
            <div className="online-score-action">
            {game.status === 'finished' ? <p role="status">{game.winner === game.player_one ? game.player_one_name : game.player_two_name} vant kampen.</p>
              : game.status === 'awaiting_confirmation' ? <div><p role="status">{game.winner === game.player_one ? game.player_one_name : game.player_two_name} vant. Sluttresultatet må bekreftes av motstanderen før det lagres i turneringen.</p>{game.winner !== userId && <button className="primary-button" type="button" disabled={busy} onClick={() => void act(game.standalone_tournament_fixture_id ? 'online_tournament_confirm_result' : 'online_501_confirm_result', { match_id: game.id, expected_revision: game.revision })}>Bekreft sluttresultatet</button>}</div>
              : game.status === 'bull_off' ? <div><p>Begge har brukt 42 piler. Kast mot bull og velg hvem som kom nærmest. Begge må velge samme spiller.</p><div className="online-actions">{([game.player_one, game.player_two]).map((id) => <button key={id} type="button" disabled={busy} aria-pressed={(userId === game.player_one ? game.player_one_bull_vote : game.player_two_bull_vote) === id} onClick={() => void act('online_501_bull_vote', { match_id: game.id, expected_revision: game.revision, selected_winner: id })}>{id === game.player_one ? game.player_one_name : game.player_two_name}</button>)}</div></div>
                : pendingVisit ? null : game.current_player === userId ? <><form className="online-entry" onSubmit={submitVisit}>
                  <p className="eyebrow">REGISTRER POENG</p><h2>Din tur</h2>
                  <label>Totalsum · 0–180<input ref={scoreInputRef} disabled={busy} value={total} onChange={(event) => editTotal(event.target.value)} inputMode="numeric" autoComplete="off" placeholder="0" required /></label>
                  <p aria-live="polite">{visitPreview}</p>
                  <small>Mellomrom registrerer bust med valgt antall piler.</small>
                  <button className="primary-button" type="submit" disabled={busy || maxDarts <= 0}>Før poeng</button>
                  <div className="online-keypad" role="group" aria-label="Talltastatur for poeng">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => <button key={digit} type="button" disabled={busy} onClick={() => editTotal(`${total}${digit}`)}>{digit}</button>)}
                    <button type="button" disabled={busy} onClick={() => editTotal('')}>Tøm</button><button type="button" disabled={busy} onClick={() => editTotal(`${total}0`)}>0</button><button type="button" disabled={busy} aria-label="Slett siste siffer" onClick={() => editTotal(total.slice(0, -1))}>⌫</button>
                  </div>
                  <label>Piler brukt<select disabled={busy} value={selectedDarts} onChange={(event) => setDarts(Number(event.target.value))}>{[1, 2, 3].filter((count) => count <= maxDarts).map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
                  <label><input disabled={busy} type="checkbox" checked={bust} onChange={(event) => setBust(event.target.checked)} /> Registrer bust</label>
                </form>
                <details className="online-quick-options">
                  <summary>Valg for piler og bust</summary>
                  <div>
                    <label>Piler brukt<select disabled={busy} value={selectedDarts} onChange={(event) => setDarts(Number(event.target.value))}>{[1, 2, 3].filter((count) => count <= maxDarts).map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
                    <label><input disabled={busy} type="checkbox" checked={bust} onChange={(event) => setBust(event.target.checked)} /> Registrer bust</label>
                  </div>
                </details></>
                  : <p className="online-waiting" role="status">Venter på {game.current_player === game.player_one ? game.player_one_name : game.player_two_name}.</p>}
            </div>
            </div>
            {(game.status === 'finished' || game.status === 'awaiting_confirmation') && <section className="online-result-stats" aria-label="Kampstatistikk">
              <h2>Kampstatistikk</h2>
              <p>Utganger per utgangsmulighet er andelen turer som startet med en mulig utgang og endte i utgang. Dette er ikke treffprosent på dobbelpiler.</p>
              <div className="online-result-table"><table>
                <thead><tr><th scope="col">Spiller</th><th scope="col">3-pilssnitt</th><th scope="col">Beste tur</th><th scope="col">Utganger per utgangsmulighet</th></tr></thead>
                <tbody>{([1, 2] as const).map((number) => {
                  const id = number === 1 ? game.player_one : game.player_two
                  const name = number === 1 ? game.player_one_name : game.player_two_name
                  const score = number === 1 ? game.player_one_score : game.player_two_score
                  const legs = number === 1 ? game.player_one_legs : game.player_two_legs
                  const visits = game.visits.filter((visit) => visit.player === id).map((visit) => ({ ...visit, darts: null }))
                  const stats = summarizePlayer({ id, name, score, visits }, legs)
                  const { checkouts, opportunities } = checkoutOpportunities(visits)
                  return <tr key={id}><th scope="row">{name}</th><td>{stats.average3.toFixed(1)}</td><td>{stats.highestVisit}</td><td>{opportunities ? `${checkouts} av ${opportunities} (${(checkouts / opportunities * 100).toFixed(1)} %)` : 'Ingen utgangsmuligheter'}</td></tr>
                })}</tbody>
              </table></div>
            </section>}
            {game.previous_state && lastVisit?.player === userId && !game.player_one_bull_vote && !game.player_two_bull_vote && <button type="button" disabled={busy} onClick={() => void act('online_501_undo', { match_id: game.id, expected_revision: game.revision })}>Angre min siste tur</button>}
          </>}
      {['pending', 'active', 'bull_off', 'awaiting_confirmation'].includes(game.status) && <button type="button" disabled={busy} onClick={() => {
        if (window.confirm('Avbryte nettkampen? En pågående turneringskamp åpnes for ny start uten resultat.')) {
          void act('online_501_cancel', { match_id: game.id, expected_revision: game.revision })
        }
      }}>Avbryt nettkampen</button>}
    </section></>}
    {checkoutPrompt && game?.id === checkoutPrompt.matchId && game.revision === checkoutPrompt.revision && game.status === 'active' && game.current_player === userId
      && <div className="score-edit-backdrop"><section className="score-edit-dialog checkout-prompt" role="dialog" aria-modal="true" aria-labelledby="online-checkout-prompt-title" onKeyDown={handleCheckoutKeyDown}>
        <p className="eyebrow">UTGANG</p>
        <h2 id="online-checkout-prompt-title">Hvor mange piler brukte du?</h2>
        <p className="score-edit-note">Du sjekket ut på {checkoutPrompt.total}. Velg antall piler som ble brukt i turen, med siste pil på dobbel.</p>
        <div className="checkout-prompt-options">{([1, 2, 3] as const).filter((count) => count <= maxDarts).map((count) => <button key={count} className="primary-button" type="button" autoFocus={count === 1} onClick={() => confirmCheckout(count)}>{count} {count === 1 ? 'pil' : 'piler'}</button>)}</div>
        <div className="score-edit-actions"><button className="text-button" type="button" onClick={cancelCheckout}>Avbryt</button></div>
      </section></div>}
  </section>
}
