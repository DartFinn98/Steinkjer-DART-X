import { useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

type Signal = {
  userId: string
  sessionId: string
  target?: string
  type: 'ready' | 'offer' | 'answer' | 'candidate' | 'bye'
  description?: RTCSessionDescriptionInit
  candidate?: RTCIceCandidateInit
}

const channelCleanups = new Map<string, Promise<boolean>>()

function isSignal(value: unknown): value is Signal {
  if (!value || typeof value !== 'object') return false
  const signal = value as Partial<Signal>
  return typeof signal.userId === 'string' && typeof signal.sessionId === 'string'
    && ['ready', 'offer', 'answer', 'candidate', 'bye'].includes(signal.type ?? '')
    && (signal.target === undefined || typeof signal.target === 'string')
}

export function OnlineCamera({ matchId, userId, opponentId, initiator, activeCamera, playerOneName, playerTwoName }: {
  matchId: string
  userId: string
  opponentId: string
  initiator: boolean
  activeCamera: 'mine' | 'opponent' | 'both'
  playerOneName: string
  playerTwoName: string
}) {
  const [enabled, setEnabled] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [microphoneOn, setMicrophoneOn] = useState(false)
  const [microphoneBusy, setMicrophoneBusy] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [cameraId, setCameraId] = useState('')
  const [activeCameraId, setActiveCameraId] = useState('')
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [microphoneId, setMicrophoneId] = useState('')
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([])
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [zoom, setZoom] = useState(100)
  const [miniVisible, setMiniVisible] = useState(false)
  const localVideo = useRef<HTMLVideoElement>(null)
  const remoteVideo = useRef<HTMLVideoElement>(null)
  const miniLocalVideo = useRef<HTMLVideoElement>(null)
  const miniRemoteVideo = useRef<HTMLVideoElement>(null)
  const remoteAudio = useRef<HTMLAudioElement>(null)
  const microphone = useRef<MediaStream | null>(null)
  const audioSender = useRef<RTCRtpSender | null>(null)
  const generation = useRef(0)

  useEffect(() => {
    if (localVideo.current) localVideo.current.srcObject = localStream
    if (remoteVideo.current) remoteVideo.current.srcObject = remoteStream
    if (miniLocalVideo.current) miniLocalVideo.current.srcObject = localStream
    if (miniRemoteVideo.current) miniRemoteVideo.current.srcObject = remoteStream
    if (remoteAudio.current) {
      remoteAudio.current.srcObject = remoteStream
      if (remoteStream) void remoteAudio.current.play().then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true))
    }
  }, [enabled, localStream, remoteStream, miniVisible])

  useEffect(() => {
    const video = localVideo.current
    if (!enabled || !video || !window.IntersectionObserver) {
      setMiniVisible(false)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setMiniVisible(entry.intersectionRatio < 0.5), { threshold: 0.5 })
    const wideScreen = window.matchMedia('(min-width: 1100px)')
    const update = () => {
      observer.disconnect()
      if (wideScreen.matches) observer.observe(video)
      else setMiniVisible(false)
    }
    update()
    wideScreen.addEventListener('change', update)
    return () => {
      observer.disconnect()
      wideScreen.removeEventListener('change', update)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled || !localStream) return
    let closed = false
    async function updateDevices() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        if (!closed) {
          setCameras(devices.filter((device) => device.kind === 'videoinput'))
          setMicrophones(devices.filter((device) => device.kind === 'audioinput' && device.deviceId))
        }
      } catch (reason) {
        console.error('Kunne ikke hente kameraer og mikrofoner:', reason)
        if (!closed) {
          setCameras([])
          setMicrophones([])
          setError('Kunne ikke hente listen over kameraer og mikrofoner. Kontroller nettlesertillatelsene.')
        }
      }
    }
    void updateDevices()
    navigator.mediaDevices.addEventListener('devicechange', updateDevices)
    return () => {
      closed = true
      navigator.mediaDevices.removeEventListener('devicechange', updateDevices)
    }
  }, [enabled, localStream, microphoneOn])

  useEffect(() => {
    if (!enabled) return
    generation.current += 1
    let closed = false
    let stream: MediaStream | null = null
    let peer: RTCPeerConnection | null = null
    let remoteSession = ''
    let queuedCandidates: RTCIceCandidateInit[] = []
    let handling = Promise.resolve()
    let channel: RealtimeChannel | null = null
    const sessionId = crypto.randomUUID()
    const client = supabase
    if (!client) {
      setError('Nettkamp er ikke konfigurert.')
      setEnabled(false)
      return
    }
    const activeClient: NonNullable<typeof supabase> = client

    function fail(reason: unknown) {
      if (closed) return
      console.error('Kameraforbindelsen feilet:', reason)
      setError('Kameraforbindelsen feilet. Kontroller tilgang til kamera og internett, eller last siden på nytt.')
      setLocalStream(null)
      setRemoteStream(null)
      setMicrophoneOn(false)
      setMicrophoneBusy(false)
      setAudioBlocked(false)
      setEnabled(false)
    }

    async function send(signal: Omit<Signal, 'userId' | 'sessionId'>) {
      if (!channel) throw new Error('Kamerakanalen er ikke tilkoblet.')
      const result = await channel.send({ type: 'broadcast', event: 'camera', payload: { ...signal, userId, sessionId } })
      if (result !== 'ok') throw new Error(`Kamerasignal kunne ikke sendes: ${result}`)
    }

    function resetPeer() {
      if (peer) {
        peer.onicecandidate = null
        peer.ontrack = null
        peer.onconnectionstatechange = null
        peer.close()
      }
      peer = null
      audioSender.current = null
      remoteSession = ''
      queuedCandidates = []
      if (!closed) setRemoteStream(null)
    }

    function attachAudioSender(sender: RTCRtpSender, localMedia: MediaStream) {
      sender.setStreams(localMedia)
      audioSender.current = sender
      const audioTrack = microphone.current?.getAudioTracks()[0]
      if (audioTrack) void sender.replaceTrack(audioTrack).catch(fail)
    }

    function createPeer(iceServers: RTCIceServer[]) {
      const connection = new RTCPeerConnection({ iceServers })
      if (!stream) throw new Error('Kameraet er ikke klart.')
      const localMedia = stream
      localMedia.getTracks().forEach((track) => connection.addTrack(track, localMedia))
      if (initiator) attachAudioSender(connection.addTransceiver('audio', { direction: 'sendrecv', streams: [localMedia] }).sender, localMedia)
      connection.onicecandidate = (event) => {
        if (event.candidate && remoteSession && !closed) {
          void send({ type: 'candidate', target: remoteSession, candidate: event.candidate.toJSON() }).catch(fail)
        }
      }
      connection.ontrack = (event) => {
        if (!closed && event.streams[0]) setRemoteStream(event.streams[0])
      }
      connection.onconnectionstatechange = () => {
        if (closed) return
        if (connection.connectionState === 'connected') setStatus('Kameraene er koblet sammen.')
        if (connection.connectionState === 'connecting') setStatus('Kobler sammen kameraene …')
        if (connection.connectionState === 'disconnected') setStatus('Forbindelsen er avbrutt. Venter på at den kommer tilbake …')
        if (connection.connectionState === 'failed') fail(new Error('WebRTC-forbindelsen feilet.'))
      }
      peer = connection
      return connection
    }

    async function addQueuedCandidates(connection: RTCPeerConnection) {
      for (const candidate of queuedCandidates) await connection.addIceCandidate(candidate)
      queuedCandidates = []
    }

    async function receive(value: unknown, iceServers: RTCIceServer[]) {
      if (closed || !isSignal(value) || value.userId !== opponentId || value.sessionId === sessionId) return
      if (value.target && value.target !== sessionId) return
      if (remoteSession && value.sessionId !== remoteSession) return
      if (value.type === 'bye') {
        resetPeer()
        setStatus('Motstanderen har slått av kameraet.')
        return
      }
      remoteSession = value.sessionId
      if (value.type === 'ready') {
        if (initiator && !peer) {
          const connection = createPeer(iceServers)
          await connection.setLocalDescription(await connection.createOffer())
          if (!closed && connection.localDescription) {
            await send({ type: 'offer', target: remoteSession, description: connection.localDescription.toJSON() })
          }
        } else if (!initiator && !peer) {
          await send({ type: 'ready', target: remoteSession })
        }
      } else if (value.type === 'offer' && !initiator && value.description?.type === 'offer') {
        const connection = peer ?? createPeer(iceServers)
        await connection.setRemoteDescription(value.description)
        const audio = connection.getTransceivers().find((transceiver) => transceiver.receiver.track.kind === 'audio')
        if (!audio || !stream) throw new Error('Mikrofonkanalen mangler.')
        audio.direction = 'sendrecv'
        attachAudioSender(audio.sender, stream)
        await addQueuedCandidates(connection)
        await connection.setLocalDescription(await connection.createAnswer())
        if (!closed && connection.localDescription) {
          await send({ type: 'answer', target: remoteSession, description: connection.localDescription.toJSON() })
        }
      } else if (value.type === 'answer' && initiator && peer && value.description?.type === 'answer') {
        await peer.setRemoteDescription(value.description)
        await addQueuedCandidates(peer)
      } else if (value.type === 'candidate' && typeof value.candidate?.candidate === 'string') {
        if (peer?.remoteDescription) await peer.addIceCandidate(value.candidate)
        else queuedCandidates.push(value.candidate)
      }
    }

    async function start() {
      setError('')
      setStatus('Klargjør kamera …')
      const { data, error: iceError } = await activeClient.functions.invoke<{ iceServers: RTCIceServer[] }>('online-camera-ice', { body: { matchId } })
      if (iceError || !Array.isArray(data?.iceServers) || data.iceServers.length === 0) {
        console.error('Kameratjenesten er ikke tilgjengelig:', iceError ?? 'Ugyldig svar')
        if (!closed) {
          setError('Kameratjenesten er ikke tilgjengelig. Prøv igjen senere.')
          setEnabled(false)
        }
        return
      }
      if (closed) return
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Nettleseren støtter ikke kamera.')
      const video: MediaTrackConstraints = cameraId
        ? { deviceId: { exact: cameraId } }
        : { facingMode: { ideal: 'environment' } }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false })
      } catch (reason) {
        console.error('Kunne ikke åpne kameraet:', reason)
        if (!closed) {
          setCameraId('')
          setError('Kunne ikke åpne kameraet. Kontroller tilgang og prøv igjen.')
          setEnabled(false)
        }
        return
      }
      if (closed) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => fail(new Error('Kameraet ble avsluttet.'))
      })
      setActiveCameraId(stream.getVideoTracks()[0]?.getSettings().deviceId ?? '')
      setLocalStream(stream)
      await activeClient.realtime.setAuth()
      if (await channelCleanups.get(matchId) === false) throw new Error('Kamerakanalen ble ikke lukket. Last siden på nytt.')
      if (closed) return
      channel = activeClient.channel(`online-camera:${matchId}`, {
        config: { private: true, broadcast: { ack: true, self: false } },
      })
      channel.on('broadcast', { event: 'camera' }, ({ payload }) => {
        handling = handling.then(() => receive(payload, data.iceServers)).catch(fail)
      }).subscribe((channelStatus, reason) => {
        if (closed) return
        if (channelStatus === 'SUBSCRIBED') {
          setStatus('Venter på at motstanderen slår på kameraet …')
          void send({ type: 'ready' }).catch(fail)
        } else if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT' || channelStatus === 'CLOSED') {
          fail(reason ?? new Error('Kunne ikke koble til nettkampen.'))
        }
      })
    }

    void start().catch(fail)
    return () => {
      closed = true
      generation.current += 1
      const target = remoteSession
      resetPeer()
      stream?.getTracks().forEach((track) => track.stop())
      microphone.current?.getTracks().forEach((track) => track.stop())
      microphone.current = null
      const oldChannel = channel
      if (oldChannel) {
        const cleanup = (async () => {
          if (target) {
            try {
              await send({ type: 'bye', target })
            } catch (reason) {
              console.error('Kunne ikke varsle om avsluttet kamera:', reason)
            }
          }
          const result = await activeClient.removeChannel(oldChannel)
          if (result !== 'ok') console.error('Kunne ikke lukke kamerakanalen:', result)
          return result === 'ok'
        })().catch((reason) => {
          console.error('Kunne ikke lukke kamerakanalen:', reason)
          return false
        })
        channelCleanups.set(matchId, cleanup)
        void cleanup.then((success) => {
          if (success && channelCleanups.get(matchId) === cleanup) channelCleanups.delete(matchId)
        })
      }
    }
  }, [cameraId, enabled, initiator, matchId, opponentId, userId])

  function stop() {
    generation.current += 1
    localStream?.getTracks().forEach((track) => track.stop())
    microphone.current?.getTracks().forEach((track) => track.stop())
    microphone.current = null
    setEnabled(false)
    setLocalStream(null)
    setRemoteStream(null)
    setMicrophoneOn(false)
    setMicrophoneBusy(false)
    setAudioBlocked(false)
    setActiveCameraId('')
    setCameras([])
    setMicrophones([])
    setStatus('')
  }

  function changeCamera(nextCameraId: string) {
    if (nextCameraId === cameraId) return
    generation.current += 1
    microphone.current?.getTracks().forEach((track) => track.stop())
    microphone.current = null
    setLocalStream(null)
    setRemoteStream(null)
    setMicrophoneOn(false)
    setMicrophoneBusy(false)
    setAudioBlocked(false)
    setCameraId(nextCameraId)
  }

  async function startMicrophone(nextMicrophoneId: string) {
    if (microphoneBusy) return
    const currentGeneration = generation.current
    const previous = microphone.current
    let media: MediaStream | null = null
    setMicrophoneBusy(true)
    setError('')
    try {
      const audio: boolean | MediaTrackConstraints = nextMicrophoneId ? { deviceId: { exact: nextMicrophoneId } } : true
      media = await navigator.mediaDevices.getUserMedia({ video: false, audio })
      if (generation.current !== currentGeneration) return
      const track = media.getAudioTracks()[0]
      if (!track) throw new Error('Mikrofonen ga ikke et lydspor.')
      let sender = audioSender.current
      while (sender) {
        await sender.replaceTrack(track)
        if (sender === audioSender.current || generation.current !== currentGeneration) break
        sender = audioSender.current
      }
      if (generation.current !== currentGeneration) return
      const activeMedia = media
      track.onended = () => {
        if (generation.current === currentGeneration && microphone.current === activeMedia) {
          microphone.current = null
          setMicrophoneOn(false)
          setError('Mikrofonen ble avsluttet. Slå den på igjen hvis du vil snakke.')
        }
      }
      microphone.current = media
      media = null
      previous?.getTracks().forEach((oldTrack) => oldTrack.stop())
      setMicrophoneId(nextMicrophoneId)
      setMicrophoneOn(true)
    } catch (reason) {
      console.error('Kunne ikke endre mikrofon:', reason)
      if (generation.current === currentGeneration) setError('Kunne ikke bruke mikrofonen. Kontroller tilgang og prøv igjen.')
    } finally {
      media?.getTracks().forEach((track) => track.stop())
      if (generation.current === currentGeneration) setMicrophoneBusy(false)
    }
  }

  async function toggleMicrophone() {
    if (microphoneBusy) return
    if (!microphone.current) {
      await startMicrophone(microphoneId)
      return
    }
    const currentGeneration = generation.current
    setMicrophoneBusy(true)
    setError('')
    const media = microphone.current
    microphone.current = null
    media.getTracks().forEach((track) => track.stop())
    setMicrophoneOn(false)
    try {
      await audioSender.current?.replaceTrack(null)
    } catch (reason) {
      console.error('Kunne ikke slå av mikrofonen:', reason)
      if (generation.current === currentGeneration) setError('Kunne ikke oppdatere mikrofonforbindelsen. Prøv igjen.')
    } finally {
      if (generation.current === currentGeneration) setMicrophoneBusy(false)
    }
  }

  function changeMicrophone(nextMicrophoneId: string) {
    if (nextMicrophoneId === microphoneId) return
    if (microphone.current) void startMicrophone(nextMicrophoneId)
    else setMicrophoneId(nextMicrophoneId)
  }

  function enableAudio() {
    if (!remoteAudio.current) return
    void remoteAudio.current.play().then(() => setAudioBlocked(false)).catch(() => {
      setError('Kunne ikke spille av lyd. Kontroller lydinnstillingene og prøv igjen.')
    })
  }

  const videoStyle = {
    filter: `brightness(${brightness}%) contrast(${contrast}%)`,
    transform: `scale(${zoom / 100})`,
  }

  return <section className={`online-camera${enabled ? ' is-enabled' : ''}`} aria-label="Kamera i nettkamp">
    <div className="online-camera-heading"><div><h2>Kamera og mikrofon</h2>{!enabled && <p>Bare spillerne i kampen kan se og høre hverandre. Mikrofonen er av til du slår den på.</p>}</div>
      <div className="online-camera-controls">
        {enabled && <button className="online-microphone-button" type="button" disabled={!localStream || microphoneBusy} aria-pressed={microphoneOn} onClick={() => void toggleMicrophone()}>{microphoneBusy ? 'Klargjør mikrofon …' : microphoneOn ? 'Slå av mikrofon' : 'Slå på mikrofon'}</button>}
        {enabled ? <button type="button" onClick={stop}>Slå av kamera</button> : <button type="button" onClick={() => setEnabled(true)}>Slå på kamera</button>}
      </div>
    </div>
    {error && <p className="online-error" role="alert">{error}</p>}
    <div className={`online-camera-videos${initiator ? '' : ' is-reversed'}`}>
      <div className={`online-camera-feed${activeCamera === 'mine' ? ' is-turn' : ''}`}><h3>{initiator ? playerOneName : playerTwoName} · ditt kamera{activeCamera === 'mine' ? ' · din tur' : ''}</h3><div className="online-camera-frame"><video ref={localVideo} autoPlay muted playsInline aria-label="Ditt kamera" style={videoStyle} />{!enabled && <p className="online-camera-placeholder">Ditt kamera er av</p>}</div></div>
      <div className={`online-camera-feed${activeCamera === 'opponent' ? ' is-turn' : ''}`}><h3>{initiator ? playerTwoName : playerOneName}{activeCamera === 'opponent' ? ' · kaster' : ''}</h3><div className="online-camera-frame"><video ref={remoteVideo} autoPlay muted playsInline aria-label="Motstanderens kamera" style={videoStyle} />{!remoteStream && <p className="online-camera-placeholder">{enabled ? 'Venter på video …' : 'Slå på kamera for å koble til'}</p>}</div></div>
    </div>
    <p className="online-camera-status" role="status">{enabled ? `Kameraforbindelse: ${status || 'Klargjør kamera …'}` : 'Kamera er av.'}</p>
    {enabled && <>
    {miniVisible && <div className={`online-camera-mini${initiator ? '' : ' is-reversed'}`} aria-hidden="true">
      <div><span>{initiator ? playerOneName : playerTwoName}</span><video ref={miniLocalVideo} autoPlay muted playsInline style={videoStyle} /></div>
      <div><span>{initiator ? playerTwoName : playerOneName}</span><video ref={miniRemoteVideo} autoPlay muted playsInline style={videoStyle} /></div>
    </div>}
    {audioBlocked && <button className="online-microphone-button" type="button" onClick={enableAudio}>Aktiver lyd fra motstander</button>}
    <audio ref={remoteAudio} autoPlay aria-label="Lyd fra motstander" />
    <details className="online-camera-settings">
    <summary>Kamera- og lydinnstillinger</summary>
    <div className="online-camera-settings-content">
    <p>Bare spillerne i kampen kan se og høre hverandre. Mikrofonen er av til du slår den på.</p>
    {cameras.length > 0 && <div className="online-camera-selection">
      <label>Velg kamera
        <select value={cameraId} disabled={!localStream} onChange={(event) => changeCamera(event.target.value)}>
          <option value="">Automatisk (foretrekker bakkamera)</option>
          {cameraId && !cameras.some((camera) => camera.deviceId === cameraId) && <option value={cameraId}>Valgt kamera</option>}
          {cameras.map((camera, index) => <option key={camera.deviceId} value={camera.deviceId}>{camera.label || `Kamera ${index + 1}`}</option>)}
        </select>
      </label>
      {activeCameraId && <p>Aktivt kamera: {cameras.find((camera) => camera.deviceId === activeCameraId)?.label || 'Kamera'}</p>}
      <p>Ved kamerabytte kobles videoen til på nytt, og mikrofonen slås av.</p>
    </div>}
    <div className="online-camera-selection">
      <label>Velg mikrofon
        <select value={microphoneId} disabled={!localStream || microphoneBusy} onChange={(event) => changeMicrophone(event.target.value)}>
          <option value="">Standardmikrofon</option>
          {microphoneId && !microphones.some((device) => device.deviceId === microphoneId) && <option value={microphoneId}>Valgt mikrofon (ikke tilgjengelig)</option>}
          {microphones.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Mikrofon ${index + 1}`}</option>)}
        </select>
      </label>
      {!microphoneOn && <p>Slå på mikrofonen og gi tilgang for å se tilgjengelige mikrofoner.</p>}
    </div>
    <details className="online-camera-adjustments">
      <summary>Juster bildet</summary>
      <p>Justeringene gjelder bare det du ser på denne enheten.</p>
      <div className="online-camera-sliders">
        <label>Lysstyrke: {brightness} %
          <input type="range" min="50" max="150" step="5" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} />
        </label>
        <label>Kontrast: {contrast} %
          <input type="range" min="50" max="200" step="5" value={contrast} onChange={(event) => setContrast(Number(event.target.value))} />
        </label>
        <label>Zoom: {zoom} %
          <input type="range" min="100" max="300" step="10" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
        </label>
      </div>
      <button type="button" onClick={() => { setBrightness(100); setContrast(100); setZoom(100) }}>Tilbakestill bildet</button>
    </details>
    </div>
    </details>
    </>}
  </section>
}
