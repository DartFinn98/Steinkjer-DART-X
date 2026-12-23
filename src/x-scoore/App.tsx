import { useState } from 'react'
import { evaluateVisit, hitOptions } from './scoring.ts'
import type { Hit } from './scoring.ts'
import { Cameras } from './Cameras'
import './styles.css'

type Sample = { suggestion: string; x: number; y: number }
type SimulatedHit = Sample & { id: number; hit: Hit }

const samples: Sample[] = [
  { suggestion: 'T20', x: 0, y: -59 },
  { suggestion: 'S20', x: -3, y: -60 },
  { suggestion: 'D20', x: 4, y: -95 },
  { suggestion: 'S20', x: 1, y: -35 },
  { suggestion: 'D25', x: 1, y: 1 },
  { suggestion: 'S20', x: -2, y: -38 },
]

function optionFor(code: string): Hit {
  const hit = hitOptions.find((option) => option.code === code)
  if (!hit) throw new Error(`Ukjent treff: ${code}`)
  return hit
}

function SimulatedCamera({ number, hits }: { number: number; hits: SimulatedHit[] }) {
  return <section className="camera-card" aria-label={`Simulert kamera ${number}`}>
    <div className="camera-title"><strong>KAMERA {number}</strong><span>SIMULERT</span></div>
    <svg viewBox="-125 -125 250 250" role="img" aria-label={`Illustrasjon fra simulert kamera ${number}`}>
      <rect x="-125" y="-125" width="250" height="250" fill="#141414" />
      <circle r="105" fill="#101010" stroke="#ad9140" strokeWidth="2" />
      {Array.from({ length: 20 }, (_, index) => {
        const start = (index * 18 - 99) * Math.PI / 180
        const end = ((index + 1) * 18 - 99) * Math.PI / 180
        return <path key={index} d={`M 0 0 L ${100 * Math.cos(start)} ${100 * Math.sin(start)} A 100 100 0 0 1 ${100 * Math.cos(end)} ${100 * Math.sin(end)} Z`} fill={index % 2 ? '#20221f' : '#d8d1b3'} />
      })}
      <circle r="96" fill="none" stroke="#a73d32" strokeWidth="8" />
      <circle r="60" fill="none" stroke="#438057" strokeWidth="8" />
      <circle r="9" fill="#438057" />
      <circle r="4" fill="#a73d32" />
      <text x="0" y="-108" fill="#fff" textAnchor="middle" fontSize="12" fontWeight="bold">20</text>
      {hits.map((item, index) => <g key={item.id}>
        <circle cx={item.x} cy={item.y} r="5" fill="#ffdf73" stroke="#111" strokeWidth="2" />
        <text x={item.x + 8} y={item.y - 5} fill="#ffdf73" fontSize="11" fontWeight="bold">{index + 1}</text>
      </g>)}
    </svg>
  </section>
}

export default function App() {
  const [remaining, setRemaining] = useState(501)
  const [hits, setHits] = useState<SimulatedHit[]>([])
  const [sampleIndex, setSampleIndex] = useState(0)
  const [lastVisit, setLastVisit] = useState('')
  const result = evaluateVisit(remaining, hits.map((item) => item.hit))
  const canAdd = remaining > 0 && result.status === 'pending'
  const canConfirm = result.status === 'ready' || result.status === 'bust' || result.status === 'checkout'

  function simulateHit() {
    if (!canAdd) return
    const sample = samples[sampleIndex % samples.length]
    setHits((current) => [...current, { ...sample, id: sampleIndex, hit: optionFor(sample.suggestion) }])
    setSampleIndex((current) => current + 1)
  }

  function confirmVisit() {
    if (!canConfirm) return
    setRemaining(result.remaining)
    setLastVisit(result.status === 'bust' ? 'Bust – stillingen er uendret.' : result.status === 'checkout' ? `Utgang med ${result.total} poeng!` : `Forrige tur: ${result.total} poeng.`)
    setHits([])
  }

  function reset() {
    setRemaining(501)
    setHits([])
    setSampleIndex(0)
    setLastVisit('')
  }

  return <section className="x-scoore prototype" aria-label="X-Scoore">
    <header className="header">
      <div><p className="eyebrow">STEINKJER DART-X</p><h1>X-Scoore</h1><p>Lokal prototype for automatisk poengføring</p></div>
      <span className="badge">SIMULERING</span>
    </header>
    <div className="notice" role="note"><strong>Poenggjenkjenning er ikke utviklet ennå.</strong> Du kan vise ekte kameraer, men treffene nedenfor er simulerte. Prototypen sender ikke poeng til nettkamp og lagrer ingen kampdata.</div>
    <Cameras />
    <div className="layout">
      <section className="camera-panel">
        <div className="section-heading"><div><p className="eyebrow">KAMERAVISNING</p><h2>Tre simulerte kameraer</h2></div><span>Illustrasjoner</span></div>
        <div className="cameras">{[1, 2, 3].map((number) => <SimulatedCamera key={number} number={number} hits={hits} />)}</div>
        <p>Trykk på knappen for å legge til et simulert treff. Kameraene viser samme illustrasjon, ikke bilder fra virkelige kameraer.</p>
        <button className="primary" type="button" onClick={simulateHit} disabled={!canAdd}>Simuler neste pil</button>
      </section>
      <section className="review-panel">
        <p className="eyebrow">KONTROLLER FØR DU BEKREFTER</p>
        <div className="score-line"><h2>Igjen</h2><strong>{remaining}</strong></div>
        <div className="visits" aria-live="polite">
          {hits.length === 0 ? <p>Ingen piler registrert i denne turen.</p> : hits.map((item, index) => <div className="hit" key={item.id}>
            <label>Pil {index + 1}
              <select value={item.hit.code} onChange={(event) => {
                const hit = optionFor(event.target.value)
                setHits((current) => current.map((entry) => entry.id === item.id ? { ...entry, hit } : entry))
              }}>
                {hitOptions.map((option) => <option key={option.code} value={option.code}>{option.label} · {option.points} poeng</option>)}
              </select>
            </label>
            <button type="button" onClick={() => setHits((current) => current.filter((entry) => entry.id !== item.id))} aria-label={`Fjern pil ${index + 1}`}>Fjern</button>
          </div>)}
        </div>
        <div className="result" role="status">
          {remaining === 0 ? 'Simuleringen er fullført. Start på nytt for å prøve igjen.'
            : result.status === 'invalid' ? 'Turen sluttet før siste pil. Fjern de påfølgende pilene før du bekrefter.'
            : result.status === 'bust' ? 'Bust – stillingen fra før turen beholdes.'
              : result.status === 'checkout' ? `Dobbel ut! ${result.total} poeng.`
                : `Tur: ${result.total} poeng · ${result.remaining} igjen${result.status === 'pending' ? ' · legg til flere piler' : ''}`}
        </div>
        <button className="primary confirm" type="button" onClick={confirmVisit} disabled={!canConfirm}>Bekreft simulert tur</button>
        {lastVisit && <p className="last-visit" role="status">{lastVisit}</p>}
        <button className="reset" type="button" onClick={reset}>Start simuleringen på nytt</button>
      </section>
    </div>
  </section>
}
