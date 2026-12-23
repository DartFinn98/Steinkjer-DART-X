import { useState } from 'react'
import type { RefObject } from 'react'
import { pointFromImagePosition } from './calibrationMath.ts'
import type { Point } from './calibrationMath.ts'

const landmarks = ['Midten av bull', 'Ytterkant over 20', 'Ytterkant ved 6', 'Ytterkant under 3', 'Ytterkant ved 11']

export function Calibration({ video, number }: { video: RefObject<HTMLVideoElement | null>; number: number }) {
  const [image, setImage] = useState('')
  const [points, setPoints] = useState<(Point | null)[]>(landmarks.map(() => null))
  const [selected, setSelected] = useState(0)
  const [error, setError] = useState('')

  function capture() {
    const element = video.current
    if (!element || !element.videoWidth || !element.videoHeight) {
      setError('Kamerabildet er ikke klart ennå. Prøv igjen.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = element.videoWidth
    canvas.height = element.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setError('Kunne ikke lage et kalibreringsbilde i denne nettleseren.')
      return
    }
    try {
      context.drawImage(element, 0, 0)
      setImage(canvas.toDataURL('image/jpeg', 0.8))
      setPoints(landmarks.map(() => null))
      setSelected(0)
      setError('')
    } catch (reason) {
      console.error('Kunne ikke ta kalibreringsbilde:', reason)
      setError('Kunne ikke ta stillbilde fra kameraet. Prøv igjen.')
    }
  }

  function setPoint(point: Point) {
    setPoints((current) => current.map((item, index) => index === selected ? point : item))
  }

  const point = points[selected]
  return <details className="calibration">
    <summary>Forbered kalibrering for kamera {number}</summary>
    <p>Ta et stillbilde og marker midten og ytterkantene. Dette er foreløpige punkter for testing, ikke ferdig kalibrering eller treffgjenkjenning. Punktene lagres bare til kameraet stoppes.</p>
    <p>Stillbildet bruker originalbildet uten justeringene av lys, kontrast og zoom.</p>
    <button type="button" onClick={capture}>{image ? 'Ta nytt stillbilde og nullstill punktene' : 'Ta stillbilde'}</button>
    {error && <p className="camera-error" role="alert">{error}</p>}
    {image && <>
      <label>Velg punkt
        <select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
          {landmarks.map((label, index) => <option key={label} value={index}>{label}{points[index] ? ' ✓' : ''}</option>)}
        </select>
      </label>
      <div className="calibration-image">
        <img src={image} alt={`Stillbilde fra kamera ${number}. Velg punkt og klikk på bildet, eller bruk glidebryterne nedenfor.`} onClick={(event) => {
          try {
            setPoint(pointFromImagePosition(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()))
            setError('')
          } catch (reason) {
            console.error('Kunne ikke markere kalibreringspunkt:', reason)
            setError('Kunne ikke markere punktet. Ta et nytt stillbilde og prøv igjen.')
          }
        }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {points.map((item, index) => item && <g key={landmarks[index]}>
            <circle cx={item.x} cy={item.y} r="1.5" fill="#ffdf73" stroke="#111" strokeWidth=".5" vectorEffect="non-scaling-stroke" />
            <text x={item.x + 2} y={item.y - 2} fill="#ffdf73" fontSize="5">{index + 1}</text>
          </g>)}
        </svg>
      </div>
      <div className="camera-sliders">
        <label>Vannrett plassering: {Math.round(point?.x ?? 50)} %
          <input type="range" min="0" max="100" step="1" value={point?.x ?? 50} onChange={(event) => setPoint({ x: Number(event.target.value), y: point?.y ?? 50 })} />
        </label>
        <label>Loddrett plassering: {Math.round(point?.y ?? 50)} %
          <input type="range" min="0" max="100" step="1" value={point?.y ?? 50} onChange={(event) => setPoint({ x: point?.x ?? 50, y: Number(event.target.value) })} />
        </label>
      </div>
      <p role="status">{points.filter(Boolean).length} av {landmarks.length} punkter markert.</p>
    </>}
  </details>
}
