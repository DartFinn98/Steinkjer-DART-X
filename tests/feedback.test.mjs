import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteFeedback, loadFeedback, submitFeedback } from '../src/feedbackApi.ts'

test('sender normalisert melding uten kontaktinformasjon', async () => {
  let call
  const client = { rpc: async (...args) => { call = args; return { error: null } } }
  await submitFeedback(client, 'suggestion', '  Et godt forslag  ', '  ')
  assert.deepEqual(call, ['submit_feedback', {
    feedback_category: 'suggestion', feedback_message: 'Et godt forslag', feedback_contact: null,
  }])
})

test('avviser ugyldig innhold og videreformidler lagringsfeil', async () => {
  let called = false
  const failure = new Error('database')
  const client = { rpc: async () => { called = true; return { error: failure } } }
  await assert.rejects(submitFeedback(client, 'problem', 'kort', ''), /10–2000/)
  assert.equal(called, false)
  await assert.rejects(submitFeedback(client, 'problem', 'En lang nok melding', 'x'.repeat(121)), /120/)
  await assert.rejects(submitFeedback(client, 'problem', 'En lang nok melding', ''), failure)
})

test('henter nyeste meldinger og melder fra når sletting ikke lykkes', async () => {
  let selected
  let order
  let limit
  const query = {
    select(value) { selected = value; return this },
    order(...args) { order = args; return this },
    limit(value) { limit = value; return Promise.resolve({ data: [{ id: '1' }], error: null }) },
    delete() { return this },
    eq() { return this },
    maybeSingle() { return Promise.resolve({ data: null, error: null }) },
  }
  const client = { from: () => query }
  assert.deepEqual(await loadFeedback(client), [{ id: '1' }])
  assert.equal(selected, 'id, category, message, contact, created_at')
  assert.deepEqual(order, ['created_at', { ascending: false }])
  assert.equal(limit, 100)
  await assert.rejects(deleteFeedback(client, '1'), /kunne ikke slettes/)
})
