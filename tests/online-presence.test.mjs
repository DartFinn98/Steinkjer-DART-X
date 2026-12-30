import { test } from 'node:test'
import assert from 'node:assert/strict'
import { watchOnlinePresence } from '../src/onlinePresence.ts'

const flush = () => new Promise((resolve) => setImmediate(resolve))

function createClient() {
  const channels = []
  const client = {
    channels,
    channel() {
      const channel = {
        state: {},
        on(_type, _filter, callback) {
          this.sync = callback
          return this
        },
        subscribe(callback) {
          this.status = callback
          return this
        },
        track() {
          return Promise.resolve('ok')
        },
        presenceState() {
          return this.state
        },
      }
      channels.push(channel)
      return channel
    },
    removeChannel() {
      return Promise.resolve('ok')
    },
  }
  return client
}

test('teller tilkoblinger og oppdaterer når de kommer og går', async () => {
  const client = createClient()
  const updates = []
  const stop = watchOnlinePresence(client, (value) => updates.push(value))
  await flush()
  const channel = client.channels[0]
  channel.state = { one: [{}], two: [{}, {}] }
  channel.sync()
  channel.status('SUBSCRIBED')
  await flush()
  assert.deepEqual(updates.at(-1), { status: 'connected', count: 3 })
  channel.state = { one: [{}] }
  channel.sync()
  assert.deepEqual(updates.at(-1), { status: 'connected', count: 1 })
  stop()
  channel.sync()
  assert.deepEqual(updates.at(-1), { status: 'connected', count: 1 })
})

test('viser feil og ignorerer et forsinket svar etter at forbindelsen er brutt', async () => {
  const client = createClient()
  const updates = []
  const stop = watchOnlinePresence(client, (value) => updates.push(value))
  await flush()
  const channel = client.channels[0]
  let finishTracking
  channel.track = () => new Promise((resolve) => { finishTracking = resolve })
  channel.status('SUBSCRIBED')
  channel.sync()
  channel.status('CHANNEL_ERROR', new Error('test'))
  finishTracking('ok')
  await flush()
  assert.deepEqual(updates.at(-1), { status: 'unavailable' })
  stop()
})

test('venter til forrige kanal er lukket før en ny åpnes', async () => {
  const client = createClient()
  let finishRemoval
  client.removeChannel = () => new Promise((resolve) => { finishRemoval = resolve })
  const stopFirst = watchOnlinePresence(client, () => {})
  await flush()
  stopFirst()
  const stopSecond = watchOnlinePresence(client, () => {})
  await flush()
  assert.equal(client.channels.length, 1)
  finishRemoval('ok')
  await flush()
  assert.equal(client.channels.length, 2)
  client.removeChannel = () => Promise.resolve('ok')
  stopSecond()
})
