import { useCallback, useEffect, useRef, useState } from 'react'
import { deleteLiveBoard, loadLiveBoards, loadOnlineLiveBoards } from './database'
import type { LiveBoard, OnlineLiveBoard } from './database'

export function useLiveBoards(intervalMs: number, enabled: boolean) {
  const [boards, setBoards] = useState<LiveBoard[]>([])
  const [onlineBoards, setOnlineBoards] = useState<OnlineLiveBoard[]>([])
  const [onlineLoadError, setOnlineLoadError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const refreshInProgress = useRef(false)
  const isMounted = useRef(true)

  const refresh = useCallback(async (manual = false) => {
    if (refreshInProgress.current) return
    refreshInProgress.current = true
    if (manual) setRefreshing(true)

    try {
      const [next, online] = await Promise.allSettled([loadLiveBoards(), loadOnlineLiveBoards()])
      if (next.status === 'rejected') console.error('Kunne ikke hente live-kamper:', next.reason)
      if (online.status === 'rejected') console.error('Kunne ikke hente nettkamper:', online.reason)
      if (isMounted.current) {
        if (next.status === 'fulfilled') setBoards(next.value)
        if (online.status === 'fulfilled') setOnlineBoards(online.value)
        setLoaded(true)
        setLastUpdated(new Date())
        setLoadError(next.status === 'rejected')
        setOnlineLoadError(online.status === 'rejected')
      }
    } finally {
      refreshInProgress.current = false
      if (isMounted.current) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    isMounted.current = true
    void refresh()
    if (!enabled) return () => { isMounted.current = false }
    const interval = window.setInterval(() => { void refresh() }, intervalMs)
    return () => {
      isMounted.current = false
      window.clearInterval(interval)
    }
  }, [enabled, intervalMs, refresh])

  return {
    boards, onlineBoards, onlineLoadError, loaded, lastUpdated, refreshing, loadError, refresh,
    forgetCourt: (court: number) => setBoards((current) => current.filter((item) => item.courtNumber !== court)),
  }
}

type LiveBoardsState = ReturnType<typeof useLiveBoards>

export function LiveBoards({ state, compact = false, canDelete = false }: { state: LiveBoardsState; compact?: boolean; canDelete?: boolean }) {
  const { boards, onlineBoards, onlineLoadError, loaded, lastUpdated, refreshing, loadError, refresh, forgetCourt } = state
  const [deletingCourt, setDeletingCourt] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  async function removeBoard(board: LiveBoard) {
    if (deletingCourt !== null) return
    if (!window.confirm(`Slette live-kampen på bane ${board.courtNumber}? Den forsvinner fra oversikten, men en kamp som fortsatt pågår kan dukke opp igjen ved neste poengføring.`)) return
    setDeletingCourt(board.courtNumber)
    setDeleteError('')
    try {
      await deleteLiveBoard(board.courtNumber)
      if (isMounted.current) forgetCourt(board.courtNumber)
    } catch (error) {
      if (isMounted.current) setDeleteError(error instanceof Error ? error.message : 'Kunne ikke slette live-kampen.')
    } finally {
      if (isMounted.current) setDeletingCourt(null)
    }
  }

  return <section id="live-kamper" className={compact ? 'live-boards is-compact' : 'live-boards'} aria-label="Live score" aria-busy={!loaded || refreshing}>
    <div className="live-boards-header">
      <div className="live-boards-heading"><p className="eyebrow"><span className="live-status-dot" aria-hidden="true" />LIVE</p><h2>Pågående kamper</h2></div>
      <div className="live-boards-controls">
        {loadError
          ? <p className="live-boards-error" role="alert">Kunne ikke oppdatere oversikten. Kontroller tilkoblingen.</p>
          : <p className="live-boards-updated">
            {!loaded ? 'Henter kamper …' : `${boards.length + onlineBoards.length} ${boards.length + onlineBoards.length === 1 ? 'kamp' : 'kamper'} · Oppdatert ${lastUpdated ? new Intl.DateTimeFormat('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(lastUpdated) : 'nå'}`}
          </p>}
        {!compact && <button className="live-refresh-button" type="button" onClick={() => void refresh(true)} disabled={refreshing}>
          <span aria-hidden="true">↻</span> {refreshing ? 'Oppdaterer …' : 'Oppdater'}
        </button>}
      </div>
    </div>
    {onlineLoadError && <p className="live-boards-error" role="alert">Kunne ikke oppdatere nettkamper i liveoversikten.</p>}
    {loaded && !loadError && !onlineLoadError && boards.length + onlineBoards.length === 0 && compact ? <p className="live-empty">Ingen kamper pågår akkurat nå.</p> : null}
    {loaded && !loadError && !onlineLoadError && boards.length + onlineBoards.length === 0 && !compact && <p className="live-empty">Ingen kamper pågår akkurat nå. Oversikten oppdateres automatisk.</p>}
    {deleteError && <p className="live-boards-error" role="alert">{deleteError}</p>}
    <div className="live-board-grid">
      {boards.map((board) => <article className="live-board" key={board.courtNumber}>
        <header><strong>BANE {board.courtNumber}</strong><span>{board.gameMode === 'cricket' ? 'CRICKET' : board.gameMode} · BEST AV {board.bestOfLegs} · {board.gameMode === '121' ? 'RUNDE' : 'LEGG'} {board.legNumber}</span></header>
        {board.refereeName && <p className="live-board-referee">Dommer: {board.refereeName}</p>}
        <ul>
          {board.players.map((player, index) => {
            const active = !board.finished && index === board.activeIndex
            const lastVisitIsTon = player.lastVisitIsTon ?? Number(player.lastVisit) >= 100
            return <li key={`${player.name}-${index}`} className={active ? 'is-active' : undefined}>
              <span className="live-player-name">{active && <i aria-label="Kaster nå">▶</i>}{player.name}</span>
              <span className="live-player-legs" aria-label="Vunnet legg">{player.legs}</span>
              <strong className="live-player-score">{player.score}</strong>
              <small>Snitt {player.average.toFixed(1)}{player.lastVisit && <> · Siste <span className={lastVisitIsTon ? 'ton-highlight' : undefined}>{player.lastVisit}</span></>}</small>
            </li>
          })}
        </ul>
        {board.finished && <p className="live-finished">Kampen er ferdig</p>}
        {canDelete && <button className="live-delete-button" type="button" disabled={deletingCourt !== null} onClick={() => void removeBoard(board)}>{deletingCourt === board.courtNumber ? 'Sletter …' : `Slett live-kamp på bane ${board.courtNumber}`}</button>}
      </article>)}
      {onlineBoards.map((board) => <article className="live-board" key={`online-${board.id}`}>
        <header><strong>NETTKAMP</strong><span>501 · BEST AV {board.bestOfLegs} · LEGG {board.legNumber}</span></header>
        <ul>{board.players.map((player, index) => {
          const active = !board.finished && index === board.activeIndex
          return <li key={index} className={active ? 'is-active' : undefined}>
            <span className="live-player-name">{active && <i aria-label="Kaster nå">▶</i>}{player.name}</span>
            <span className="live-player-legs" aria-label="Vunnet legg">{player.legs}</span>
            <strong className="live-player-score">{player.score}</strong>
            <small>Snitt {player.average.toFixed(1)}{player.lastVisit && <> · Siste <span className={Number(player.lastVisit) >= 100 ? 'ton-highlight' : undefined}>{player.lastVisit}</span></>}</small>
          </li>
        })}</ul>
        {board.bullOff && <p className="live-finished">Kaster mot bull for å avgjøre leggen</p>}
        {board.finished && <p className="live-finished">Venter på bekreftelse av resultatet</p>}
      </article>)}
    </div>
  </section>
}
