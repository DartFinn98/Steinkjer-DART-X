import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './supabase'
import { deleteFeedback, loadFeedback, submitFeedback } from './feedbackApi'
import type { Feedback, FeedbackCategory } from './feedbackApi'

export function FeedbackButton() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [category, setCategory] = useState<FeedbackCategory>('suggestion')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      if (!supabase) throw new Error('Tjenesten er ikke konfigurert.')
      await submitFeedback(supabase, category, message, contact)
      setMessage('')
      setContact('')
      setSent(true)
    } catch (error) {
      console.error('Kunne ikke sende tilbakemelding:', error)
      setStatus('Kunne ikke sende tilbakemeldingen. Sjekk forbindelsen og prøv igjen.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button className="feedback-open-button" type="button" onClick={() => { setSent(false); setStatus(''); dialog.current?.showModal() }}>Gi tilbakemelding</button>
    <dialog ref={dialog} className="feedback-dialog" aria-labelledby="feedback-title">
      <div className="feedback-heading"><h2 id="feedback-title">Gi tilbakemelding</h2><button type="button" onClick={() => dialog.current?.close()} aria-label="Lukk">×</button></div>
      {sent ? <p role="status">Takk for tilbakemeldingen!</p> : <form onSubmit={(event) => void submit(event)}>
        <p>Har du et forslag eller har du funnet en feil? Klubbens administratorer kan lese meldingen.</p>
        <label>Type<select value={category} onChange={(event) => setCategory(event.target.value === 'problem' ? 'problem' : 'suggestion')}><option value="suggestion">Forslag</option><option value="problem">Meld fra om et problem</option></select></label>
        <label>Melding<textarea required minLength={10} maxLength={2000} rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Beskriv forslaget eller problemet" /></label>
        <label>Navn eller kontaktinformasjon (valgfritt)<input maxLength={120} value={contact} onChange={(event) => setContact(event.target.value)} /></label>
        <small>Ikke skriv passord eller sensitive personopplysninger. Meldingen lagres til en administrator sletter den.</small>
        {status && <p role="alert">{status}</p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Sender …' : 'Send tilbakemelding'}</button>
      </form>}
    </dialog>
  </>
}

export function FeedbackAdmin() {
  const [items, setItems] = useState<Feedback[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!supabase) {
      setLoading(false)
      setError('Tjenesten er ikke konfigurert.')
      return
    }
    loadFeedback(supabase).then((result) => {
      if (active) setItems(result)
    }).catch((reason: unknown) => {
      console.error('Kunne ikke hente tilbakemeldinger:', reason)
      if (active) setError('Kunne ikke hente tilbakemeldinger. Prøv å åpne administrasjonssiden på nytt.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  async function remove(item: Feedback) {
    if (busy || !window.confirm('Vil du slette denne tilbakemeldingen?')) return
    setBusy(true)
    setError('')
    try {
      if (!supabase) throw new Error('Tjenesten er ikke konfigurert.')
      await deleteFeedback(supabase, item.id)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      try {
        setItems(await loadFeedback(supabase))
      } catch (reason) {
        console.error('Kunne ikke oppdatere tilbakemeldingene:', reason)
        setError('Tilbakemeldingen ble slettet, men listen kunne ikke oppdateres. Åpne administrasjonssiden på nytt.')
      }
    } catch (reason) {
      console.error('Kunne ikke slette tilbakemelding:', reason)
      setError('Kunne ikke slette tilbakemeldingen. Prøv igjen.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="admin-panel feedback-admin" aria-labelledby="feedback-admin-title" aria-busy={loading}>
    <div className="admin-section-heading"><div><p className="eyebrow">FRA SPILLERE OG BESØKENDE</p><h2 id="feedback-admin-title">Tilbakemeldinger</h2></div></div>
    <p>Viser de 100 nyeste. Slett behandlede meldinger for å se eldre meldinger.</p>
    {error && <p role="alert">{error}</p>}
    {loading ? <p>Henter tilbakemeldinger …</p> : !error && items.length === 0 ? <p>Ingen tilbakemeldinger ennå.</p> : null}
    <ul className="feedback-list">{items.map((item) => <li key={item.id}>
      <div><strong>{item.category === 'problem' ? 'Problem' : 'Forslag'}</strong> · <time dateTime={item.created_at}>{new Intl.DateTimeFormat('nb-NO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at))}</time></div>
      {item.contact && <p>Kontakt: {item.contact}</p>}
      <p className="feedback-message">{item.message}</p>
      <button className="admin-delete-button" type="button" disabled={busy} onClick={() => void remove(item)}>Slett tilbakemelding</button>
    </li>)}</ul>
  </section>
}
