import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './supabase'
import { deleteChatMessage, loadChatMessages, sendChatMessage } from './clubChatApi'
import type { ChatMessage } from './clubChatApi'

type Props = { initialName?: string; isAdmin: boolean }

export function ClubChat({ initialName, isAdmin }: Props) {
  const [open, setOpen] = useState(false)
  return <section className="club-chat-section" aria-label="Klubbchat">
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Klubbchat <span>{open ? 'Lukk' : 'Åpne'}</span></summary>
      {open && <ChatContent initialName={initialName} isAdmin={isAdmin} />}
    </details>
  </section>
}

function ChatContent({ initialName = '', isAdmin }: Props) {
  const [name, setName] = useState(initialName)
  const [text, setText] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [loadError, setLoadError] = useState('')
  const refreshVersion = useRef(0)

  async function refresh() {
    const version = ++refreshVersion.current
    try {
      if (!supabase) throw new Error('Tjenesten er ikke konfigurert.')
      const result = await loadChatMessages(supabase)
      if (version === refreshVersion.current) {
        setMessages(result)
        setLoadError('')
      }
    } catch (error) {
      console.error('Kunne ikke hente klubbchat:', error)
      if (version === refreshVersion.current) setLoadError('Kunne ikke hente chatten. Kontroller forbindelsen.')
    } finally {
      if (version === refreshVersion.current) setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 15000)
    return () => {
      window.clearInterval(timer)
      refreshVersion.current += 1
    }
  }, [])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      if (!supabase) throw new Error('Tjenesten er ikke konfigurert.')
      await sendChatMessage(supabase, name, text)
      setText('')
      await refresh()
    } catch (error) {
      console.error('Kunne ikke sende chatmelding:', error)
      setNotice('Meldingen ble ikke sendt. Kontroller navn og melding, og prøv igjen litt senere.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(message: ChatMessage) {
    if (busy || !window.confirm('Vil du slette denne chatmeldingen?')) return
    setBusy(true)
    setNotice('')
    try {
      if (!supabase) throw new Error('Tjenesten er ikke konfigurert.')
      await deleteChatMessage(supabase, message.id)
      setMessages((current) => current.filter((entry) => entry.id !== message.id))
      await refresh()
    } catch (error) {
      console.error('Kunne ikke slette chatmelding:', error)
      setNotice('Meldingen kunne ikke slettes. Prøv igjen.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="club-chat-content">
    <p>Alle kan lese og skrive. Navn er ikke bekreftet. Meldinger skjules etter 7 dager og slettes kort tid etter. Ikke del sensitiv informasjon.</p>
    {loadError && <p role="alert">{loadError}</p>}
    {loading ? <p>Henter meldinger …</p> : messages.length === 0 && !loadError ? <p>Ingen meldinger ennå. Si hei!</p> : null}
    <ol className="club-chat-messages" aria-label="Siste chatmeldinger">
      {messages.map((message) => <li key={message.id}>
        <div className="club-chat-meta"><strong>{message.display_name}</strong><time dateTime={message.created_at}>{new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(message.created_at))}</time></div>
        <p>{message.message}</p>
        {isAdmin && <button type="button" disabled={busy} onClick={() => void remove(message)}>Slett melding</button>}
      </li>)}
    </ol>
    <form className="club-chat-form" onSubmit={(event) => void send(event)}>
      <label>Navn<input required maxLength={24} value={name} onChange={(event) => setName(event.target.value)} autoComplete="nickname" /></label>
      <label>Melding<textarea required maxLength={500} rows={2} value={text} onChange={(event) => setText(event.target.value)} /></label>
      {notice && <p role="alert">{notice}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Vent litt …' : 'Send melding'}</button>
    </form>
    <small>Viser de 50 nyeste meldingene og oppdateres omtrent hvert 15. sekund.</small>
  </div>
}
