import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteChatMessage, loadChatMessages, sendChatMessage } from '../src/clubChatApi.ts'

test('sender normalisert navn og melding og avviser ugyldige verdier', async () => {
  let call
  const client = { rpc: async (...args) => { call = args; return { error: null } } }
  await sendChatMessage(client, '  Dart   spiller ', ' Hei! ')
  assert.deepEqual(call, ['send_site_chat_message', { sender_name: 'Dart spiller', message_text: 'Hei!' }])
  await assert.rejects(sendChatMessage(client, ' ', 'Hei'), /1–24/)
  await assert.rejects(sendChatMessage(client, 'Navn', 'x'.repeat(501)), /1–500/)
})

test('viser siste meldinger kronologisk og melder fra om mislykket sletting', async () => {
  const query = {
    select() { return this },
    order() { return this },
    limit(count) {
      assert.equal(count, 50)
      return Promise.resolve({ data: [{ id: 'new' }, { id: 'old' }], error: null })
    },
    delete() { return this },
    eq() { return this },
    maybeSingle() { return Promise.resolve({ data: null, error: null }) },
  }
  const client = { from: () => query }
  assert.deepEqual(await loadChatMessages(client), [{ id: 'old' }, { id: 'new' }])
  await assert.rejects(deleteChatMessage(client, 'old'), /kunne ikke slettes/)
})

test('videreformidler feil ved sending og henting', async () => {
  const failure = new Error('testfeil')
  const client = {
    rpc: async () => ({ error: failure }),
    from: () => ({ select() { return this }, order() { return this }, limit: async () => ({ error: failure }) }),
  }
  await assert.rejects(sendChatMessage(client, 'Navn', 'Hei'), failure)
  await assert.rejects(loadChatMessages(client), failure)
})
