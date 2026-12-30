import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'

export type OnlinePresence =
  | { status: 'connecting' | 'unavailable' }
  | { status: 'connected'; count: number }

let previousCleanup: Promise<void> = Promise.resolve()

export function watchOnlinePresence(
  client: Pick<SupabaseClient, 'channel' | 'removeChannel'>,
  onChange: (presence: OnlinePresence) => void,
): () => void {
  let stopped = false
  let channel: RealtimeChannel | undefined
  let tracked = false
  let synced = false
  let generation = 0

  function reportError(error: unknown) {
    if (stopped) return
    generation += 1
    tracked = false
    synced = false
    console.error('Kunne ikke oppdatere antall tilkoblinger:', error)
    onChange({ status: 'unavailable' })
  }

  function updateCount() {
    if (stopped || !tracked || !synced || !channel) return
    const count = Object.values(channel.presenceState()).reduce((total, connections) => total + connections.length, 0)
    onChange({ status: 'connected', count })
  }

  async function connect() {
    await previousCleanup
    if (stopped) return
    channel = client.channel('site-online-connections')
    const activeChannel = channel
    activeChannel.on('presence', { event: 'sync' }, () => {
      synced = true
      updateCount()
    }).subscribe((status, error) => {
      if (stopped) return
      if (status === 'SUBSCRIBED') {
        const currentGeneration = ++generation
        tracked = false
        onChange({ status: 'connecting' })
        void activeChannel.track({}).then((result) => {
          if (stopped || currentGeneration !== generation) return
          if (result !== 'ok') throw new Error(`Tilstedeværelse kunne ikke registreres: ${result}`)
          tracked = true
          updateCount()
        }).catch((reason: unknown) => {
          if (currentGeneration === generation) reportError(reason)
        })
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        reportError(error ?? new Error(`Tilkoblingen ble avsluttet: ${status}`))
      }
    })
  }

  onChange({ status: 'connecting' })
  void connect().catch(reportError)

  return () => {
    stopped = true
    if (!channel) return
    previousCleanup = client.removeChannel(channel).then((result) => {
      if (result !== 'ok') throw new Error(`Kanalen kunne ikke lukkes: ${result}`)
    })
    void previousCleanup.catch((error: unknown) => {
      console.error('Kunne ikke lukke kanalen for antall tilkoblinger:', error)
    })
  }
}
