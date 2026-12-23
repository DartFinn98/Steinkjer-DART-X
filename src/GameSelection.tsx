export type GameMode = '501' | 'cricket' | '121' | 'stein5kamp' | 'steinkjerduell'

const GAMES: { id: GameMode; label: string; shortLabel: string; description: string; players: string; position: string }[] = [
  { id: '501', label: '501', shortLabel: '501', description: 'Klassisk dartspill. Først til null med dobbel ut.', players: '1–4 spillere', position: 'top-left' },
  { id: 'cricket', label: 'Cricket', shortLabel: 'CRICKET', description: 'Lukk feltene fra 15 til 20 og bull.', players: '2–4 spillere', position: 'top-right' },
  { id: '121', label: '121 utgang', shortLabel: '121', description: 'Start på 121 og avslutt med en dobbel.', players: '1–4 spillere', position: 'right' },
  { id: 'stein5kamp', label: 'Steins 5-kamp', shortLabel: '5-KAMP', description: 'Fem dartspill og én sammenlagt vinner.', players: '2–4 spillere', position: 'bottom' },
  { id: 'steinkjerduell', label: 'Steinkjer-duellen', shortLabel: 'DUELLEN', description: 'Ni piler mot din egen dobbelutfordring.', players: '2 spillere', position: 'left' },
]

const BOARD_NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

function point(radius: number, degrees: number) {
  const radians = degrees * Math.PI / 180
  return [240 + radius * Math.cos(radians), 240 + radius * Math.sin(radians)]
}

function sector(inner: number, outer: number, start: number, end: number) {
  const [x1, y1] = point(outer, start)
  const [x2, y2] = point(outer, end)
  const [x3, y3] = point(inner, end)
  const [x4, y4] = point(inner, start)
  return `M ${x1} ${y1} A ${outer} ${outer} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${inner} ${inner} 0 0 0 ${x4} ${y4} Z`
}

function Dartboard() {
  return <svg className="game-home-board-art" viewBox="0 0 480 480" aria-hidden="true" focusable="false">
    <circle cx="240" cy="240" r="236" fill="#080909" stroke="#d3a842" strokeWidth="5" />
    <circle cx="240" cy="240" r="197" fill="#151714" stroke="#b79a5b" strokeWidth="2" />
    {BOARD_NUMBERS.map((number, index) => {
      const start = -99 + index * 18
      const end = start + 18
      const single = index % 2 === 0 ? '#292b26' : '#e5d5a5'
      const ring = index % 2 === 0 ? '#b2392c' : '#2d7a4d'
      const [x, y] = point(216, start + 9)
      return <g key={number} stroke="#aaa28a" strokeWidth=".8">
        <path d={sector(16, 105, start, end)} fill={single} />
        <path d={sector(105, 117, start, end)} fill={ring} />
        <path d={sector(117, 184, start, end)} fill={single} />
        <path d={sector(184, 197, start, end)} fill={ring} />
        <text x={x} y={y} fill="#fffdf3" stroke="none" textAnchor="middle" dominantBaseline="central" fontSize="18" fontFamily="Arial, sans-serif">{number}</text>
      </g>
    })}
    <circle cx="240" cy="240" r="16" fill="#2d7a4d" stroke="#d5c7a6" strokeWidth="1.5" />
    <circle cx="240" cy="240" r="7" fill="#bd3025" stroke="#d5c7a6" strokeWidth="1" />
  </svg>
}

type Props = {
  selected: GameMode
  onSelect: (mode: GameMode) => void
  onContinue: () => void
}

export function GameSelection({ selected, onSelect, onContinue }: Props) {
  const game = GAMES.find((item) => item.id === selected) ?? GAMES[0]
  return <section className="game-home" aria-labelledby="game-home-title">
    <div className="game-home-stage">
      <div className="game-home-intro">
        <p className="game-home-kicker">STEINKJER DART-X</p>
        <h1 id="game-home-title">Mer enn<br />bare dart<span>.</span></h1>
        <p>Samhold <span>·</span> Utfordring <span>·</span> Dartglede</p>
      </div>
      <div className="game-home-center">
        <div className="game-home-board">
          <Dartboard />
          <div className="game-home-choices" role="group" aria-label="Velg spilltype">
            {GAMES.map((item) => <button
              key={item.id}
              className={`game-home-choice game-home-choice-${item.position}`}
              type="button"
              aria-label={item.label}
              aria-pressed={selected === item.id}
              onClick={() => onSelect(item.id)}
            ><span>{item.shortLabel}</span></button>)}
          </div>
        </div>
        <p className="game-home-instruction">Velg spill på dartskiven</p>
        <div className="game-home-selected">
          <div><p className="game-home-kicker">VALGT SPILL</p><h2>{game.label}</h2><p>{game.description}</p><small>{game.players}</small></div>
          <button type="button" className="game-home-continue" onClick={onContinue}>Fortsett <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div className="game-home-glow" aria-hidden="true" />
    </div>
    <div className="game-home-footer" aria-hidden="true">STEINKJER DART-X <span>✦</span> DARTGLEDE</div>
  </section>
}
