import { useEffect, useRef, useState } from 'react'
import { Calibration } from './Calibration'

type CameraSlot = { id: number; deviceId: string; stream: MediaStream | null; busy: boolean }

function CameraVideo({ stream, number }: { stream: MediaStream; number: number }) {
  const video = useRef<HTMLVideoElement>(null)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [zoom, setZoom] = useState(100)
  useEffect(() => {
    const element = video.current
    if (element) element.srcObject = stream
    return () => { if (element) element.srcObject = null }
  }, [stream])
  return <>
    <div className="camera-frame"><video ref={video} autoPlay muted playsInline aria-label={`Direktebilde fra kamera ${number}`} style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)`, transform: `scale(${zoom / 100})` }} /></div>
    <details className="camera-adjustments">
      <summary>Juster bildet for kamera {number}</summary>
      <p>Justeringene gjelder bare forhåndsvisningen på denne enheten.</p>
      <div className="camera-sliders">
        <label>Lysstyrke: {brightness} %<input type="range" min="50" max="150" step="5" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} /></label>
        <label>Kontrast: {contrast} %<input type="range" min="50" max="200" step="5" value={contrast} onChange={(event) => setContrast(Number(event.target.value))} /></label>
        <label>Zoom: {zoom} %<input type="range" min="100" max="300" step="10" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      </div>
      <button type="button" onClick={() => { setBrightness(100); setContrast(100); setZoom(100) }}>Tilbakestill bildet</button>
    </details>
    <Calibration video={video} number={number} />
  </>
}

export function Cameras() {
  const [slots, setSlots] = useState<CameraSlot[]>([{ id: 1, deviceId: '', stream: null, busy: false }])
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [error, setError] = useState('')
  const [finding, setFinding] = useState(false)
  const streams = useRef(new Map<number, MediaStream>())
  const generation = useRef(0)
  const nextId = useRef(2)

  useEffect(() => {
    const currentGeneration = ++generation.current
    const mediaDevices = navigator.mediaDevices
    if (!mediaDevices?.enumerateDevices) {
      setError('Nettleseren støtter ikke kameravalg. Bruk en oppdatert nettleser på localhost eller HTTPS.')
      return
    }

    async function refresh() {
      try {
        const found = await mediaDevices.enumerateDevices()
        if (generation.current === currentGeneration) setDevices(found.filter((device) => device.kind === 'videoinput' && device.deviceId))
      } catch (reason) {
        console.error('Kunne ikke hente kameraer:', reason)
        if (generation.current === currentGeneration) setError('Kunne ikke hente kameraene. Kontroller nettlesertillatelsene.')
      }
    }

    void refresh()
    mediaDevices.addEventListener('devicechange', refresh)
    return () => {
      generation.current += 1
      mediaDevices.removeEventListener('devicechange', refresh)
      streams.current.forEach((stream) => stream.getTracks().forEach((track) => track.stop()))
      streams.current.clear()
    }
  }, [])

  async function findCameras() {
    if (finding) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Nettleseren støtter ikke kameratilgang. Bruk en oppdatert nettleser på localhost eller HTTPS.')
      return
    }
    const currentGeneration = generation.current
    let stream: MediaStream | null = null
    setFinding(true)
    setError('')
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      const found = await navigator.mediaDevices.enumerateDevices()
      if (generation.current === currentGeneration) {
        const cameras = found.filter((device) => device.kind === 'videoinput' && device.deviceId)
        setDevices(cameras)
        if (!cameras.length) {
          setError('Ingen kameraer ble funnet. Koble til et kamera og prøv igjen.')
        } else if (cameras.length === 1) {
          setSlots((current) => {
            if (current.some((slot) => slot.deviceId === cameras[0].deviceId)) return current
            const firstEmpty = current.findIndex((slot) => !slot.deviceId)
            return firstEmpty < 0
              ? current
              : current.map((slot, index) => index === firstEmpty ? { ...slot, deviceId: cameras[0].deviceId } : slot)
          })
        }
      }
    } catch (reason) {
      console.error('Kunne ikke finne kameraer:', reason)
      if (generation.current === currentGeneration) setError('Kunne ikke åpne kameraet. Kontroller tilgang og at et kamera er tilkoblet.')
    } finally {
      stream?.getTracks().forEach((track) => track.stop())
      if (generation.current === currentGeneration) setFinding(false)
    }
  }

  async function startCamera(slot: CameraSlot) {
    if (!slot.deviceId || slot.busy || slot.stream) return
    const currentGeneration = generation.current
    setError('')
    setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, busy: true } : item))
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: slot.deviceId } }, audio: false })
      if (generation.current !== currentGeneration) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const track = stream.getVideoTracks()[0]
      if (!track) {
        stream.getTracks().forEach((item) => item.stop())
        throw new Error('Kameraet ga ikke et videospor.')
      }
      streams.current.set(slot.id, stream)
      track.onended = () => {
        if (generation.current !== currentGeneration || streams.current.get(slot.id) !== stream) return
        streams.current.delete(slot.id)
        stream.getTracks().forEach((item) => item.stop())
        setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, stream: null } : item))
        setError('Et kamera ble avsluttet. Kontroller tilkoblingen og start det på nytt.')
      }
      setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, stream } : item))
    } catch (reason) {
      console.error('Kunne ikke starte kamera:', reason)
      if (generation.current === currentGeneration) setError('Kunne ikke starte kameraet. Kontroller tilgang, tilkobling og om kameraet brukes av et annet program.')
    } finally {
      if (generation.current === currentGeneration) setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, busy: false } : item))
    }
  }

  function stopCamera(id: number) {
    const stream = streams.current.get(id)
    streams.current.delete(id)
    stream?.getTracks().forEach((track) => track.stop())
    setSlots((current) => current.map((item) => item.id === id ? { ...item, stream: null } : item))
  }

  function removeCamera(id: number) {
    stopCamera(id)
    setSlots((current) => current.filter((item) => item.id !== id))
  }

  return <section className="camera-panel camera-setup" aria-labelledby="camera-setup-heading">
    <div className="section-heading"><div><p className="eyebrow">LOKALT KAMERAOPPSETT</p><h2 id="camera-setup-heading">Ekte kameraer</h2></div><span>{slots.length} av 4</span></div>
    <p>Ett kamera er nok. Kamera 1 er klart fra start, og velges automatisk hvis bare ett kamera finnes. Du kan legge til opptil fire ulike kameraer. Bildene vises bare på denne enheten og brukes ikke til poenggjenkjenning ennå. Kameraene stoppes når du forlater modusen.</p>
    <div className="camera-actions">
      <button type="button" onClick={() => void findCameras()} disabled={finding}>{finding ? 'Søker etter kameraer …' : 'Gi tilgang og finn kameraer'}</button>
      <button type="button" onClick={() => {
        const id = nextId.current++
        setSlots((current) => current.length >= 4 ? current : [...current, { id, deviceId: '', stream: null, busy: false }])
      }} disabled={slots.length >= 4}>Legg til kamera</button>
    </div>
    {error && <p className="camera-error" role="alert">{error}</p>}
    {slots.length === 0 && <p>Ingen kamerafelt lagt til ennå.</p>}
    <div className="camera-grid">
      {slots.map((slot, index) => <div className="camera-slot" key={slot.id}>
        <label>Kamera {index + 1}
          <select value={slot.deviceId} disabled={slot.busy || Boolean(slot.stream)} onChange={(event) => {
            const deviceId = event.target.value
            setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, deviceId } : item))
          }}>
            <option value="">Velg kamera</option>
            {slot.deviceId && !devices.some((device) => device.deviceId === slot.deviceId) && <option value={slot.deviceId}>Valgt kamera (ikke tilgjengelig)</option>}
            {devices.map((device, deviceIndex) => <option key={device.deviceId} value={device.deviceId} disabled={slots.some((item) => item.id !== slot.id && item.deviceId === device.deviceId)}>{device.label || `Kamera ${deviceIndex + 1}`}</option>)}
          </select>
        </label>
        {slot.stream ? <CameraVideo stream={slot.stream} number={index + 1} /> : <div className="camera-placeholder">Kameraet er ikke startet</div>}
        <div className="camera-actions">
          {slot.stream
            ? <button type="button" onClick={() => stopCamera(slot.id)}>Stopp kamera</button>
            : <button type="button" disabled={!slot.deviceId || slot.busy} onClick={() => void startCamera(slot)}>{slot.busy ? 'Starter …' : 'Start kamera'}</button>}
          <button type="button" disabled={slot.busy} onClick={() => removeCamera(slot.id)} aria-label={`Fjern kamera ${index + 1}`}>Fjern</button>
        </div>
      </div>)}
    </div>
  </section>
}
