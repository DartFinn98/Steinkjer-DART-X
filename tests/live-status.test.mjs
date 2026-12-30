import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getLiveStatus } from '../src/liveStatus.ts'

test('viser aktive kamper, men ikke avsluttede eller kamper som venter på bekreftelse', () => {
  assert.deepEqual(getLiveStatus([{ finished: false }, { finished: true }], [{ finished: false }], true, false, false), {
    activeCount: 2, unavailable: false,
  })
  assert.deepEqual(getLiveStatus([{ finished: true }], [{ finished: true }], true, false, false), {
    activeCount: 0, unavailable: false,
  })
})

test('ignorerer utdaterte kamper ved feil, men viser fortsatt aktive kamper fra fungerende kilde', () => {
  assert.deepEqual(getLiveStatus([{ finished: false }], [{ finished: false }], true, true, false), {
    activeCount: 1, unavailable: true,
  })
  assert.deepEqual(getLiveStatus([{ finished: false }], [], true, true, false), {
    activeCount: 0, unavailable: true,
  })
})
