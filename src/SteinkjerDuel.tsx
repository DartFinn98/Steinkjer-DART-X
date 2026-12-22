import { useState } from 'react'
import { chooseDuelTarget, getDuelHistory } from './duel'
import type { DuelScore } from './duel'
import type { SavedMatch } from './database'

type Props = {
  players: [string, string]
  matches: SavedMatch[]
  onFinish: (scores: [DuelScore, DuelScore]) => Promise<void>
  onExit: () => void
}

export function SteinkjerDuel({ players, matches, onFinish, onExit }: Props) {
  const [challenges] = useState(() => players.map((name) => {
    const history = getDuelHistory(matches, name)
    const target = chooseDuelTarget(history)
    return { target, previous: history.find((score) => score.target === target) }
  }))
  const [visits, setVisits] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')
  const currentPlayer = visits.length % 2
  const scores = players.map((_, index) => visits.filter((__, turn) => turn % 2 === index))
  const complete = visits.length === 6

  async function save() {
    if (!complete || saving || finished) return
    setSaving(true)
    setError('')
    try {
      await onFinish([
        { target: challenges[0].target, visits: [visits[0], visits[2], visits[4]] },
        { target: challenges[1].target, visits: [visits[1], visits[3], visits[5]] },
      ])
      setFinished(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Resultatet kunne ikke lagres. Prøv igjen.')
    } finally {
      setSaving(false)
    }
  }

  return <section className="duel-page">
    <header className="five-kamp-heading">
      <div><p className="eyebrow">PERSONLIG TRENING / 9 PILER</p><h1>Steinkjer-duellen<span className="title-period">.</span></h1><p className="intro">Kast tre piler annenhver gang mot din dobbel. Registrer antall treff etter hver tur.</p></div>
      <button className="text-button" type="button" disabled={saving} onClick={onExit}>Avslutt <span aria-hidden="true">↗</span></button>
    </header>
    <div className="duel-players">
      {players.map((name, index) => {
        const previous = challenges[index].previous
        const total = scores[index].reduce((sum, hits) => sum + hits, 0)
        const previousTotal = previous?.visits.reduce((sum, hits) => sum + hits, 0)
        const difference = previousTotal === undefined ? null : total - previousTotal
        return <article className={`duel-player${!complete && currentPlayer === index ? ' is-active' : ''}`} key={index}>
          <h2>{name}</h2><p>MÅL <strong>D{challenges[index].target}</strong></p>
          <div className="duel-score">{total} <span>/ {scores[index].length * 3} treff</span></div>
          <p>{previousTotal === undefined ? 'Første forsøk på denne dobbelen.' : `Forrige forsøk: ${previousTotal} av 9 treff.`}</p>
          <p>Turer: {scores[index].length ? scores[index].join(' · ') : 'Ingen registrert'}</p>
          {complete && difference !== null && <p className="duel-comparison">{difference > 0 ? `${difference} flere treff enn sist!` : difference < 0 ? `${Math.abs(difference)} færre treff enn sist.` : 'Samme antall treff som sist.'}</p>}
        </article>
      })}
    </div>
    {!complete ? <section className="duel-entry" aria-labelledby="duel-turn">
      <p className="eyebrow">TUR {Math.floor(visits.length / 2) + 1} AV 3</p>
      <h2 id="duel-turn">{players[currentPlayer]}: kast 3 piler mot D{challenges[currentPlayer].target}</h2>
      <p>Hvor mange piler traff dobbelen?</p>
      <div className="duel-hit-buttons">{[0, 1, 2, 3].map((hits) => <button type="button" key={hits} onClick={() => setVisits((current) => current.length < 6 ? [...current, hits] : current)}>{hits} <span>treff</span></button>)}</div>
    </section> : <section className="duel-entry" aria-live="polite">
      <h2>Duellen er ferdig</h2>
      <p>{scores[0].reduce((a, b) => a + b, 0) === scores[1].reduce((a, b) => a + b, 0) ? 'Det ble uavgjort!' : `${players[scores[0].reduce((a, b) => a + b, 0) > scores[1].reduce((a, b) => a + b, 0) ? 0 : 1]} fikk flest treff!`}</p>
      {finished ? <><p role="status">Resultatet er lagret. Synkronisering kan ta litt tid.</p><button className="primary-button" type="button" onClick={onExit}>Til poengtavlen</button></> : <button className="primary-button" type="button" disabled={saving} onClick={() => void save()}>{saving ? 'Lagrer …' : 'Lagre resultat'}</button>}
    </section>}
    {!finished && <button className="text-button" type="button" disabled={visits.length === 0 || saving} onClick={() => { setVisits((current) => current.slice(0, -1)); setError('') }}>↶ Angre siste tur</button>}
    {error && <p className="five-error" role="alert">{error}</p>}
  </section>
}
