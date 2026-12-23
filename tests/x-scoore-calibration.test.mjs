import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pointFromImagePosition } from '../src/x-scoore/calibrationMath.ts'

test('beregner kalibreringspunkt i prosent av det viste kamerabildet', () => {
  const bounds = { left: 100, top: 50, width: 400, height: 200 }
  assert.deepEqual(pointFromImagePosition(200, 150, bounds), { x: 25, y: 50 })
  assert.deepEqual(pointFromImagePosition(80, 300, bounds), { x: 0, y: 100 })
})

test('avviser et ugyldig eller usynlig kalibreringsbilde', () => {
  assert.throws(() => pointFromImagePosition(0, 0, { left: 0, top: 0, width: 0, height: 10 }), RangeError)
  assert.throws(() => pointFromImagePosition(NaN, 0, { left: 0, top: 0, width: 10, height: 10 }), RangeError)
})
