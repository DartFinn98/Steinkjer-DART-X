import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawFiveKampPlayer, fiveKampOrderFromStarter, leadingPlayerIndexes, nextFiveKampTurn } from '../src/stein5kamp.ts'

test('starter med bullvinneren og følger deretter spillerlisten', () => {
  assert.deepEqual(fiveKampOrderFromStarter(4, 2), [2, 3, 0, 1])
  assert.deepEqual(fiveKampOrderFromStarter(3, 0), [0, 1, 2])
})

test('hjulet trekker hver spiller én gang og gir siste plass automatisk', () => {
  const first = drawFiveKampPlayer([], [0, 1, 2, 3], 2)
  assert.deepEqual(first.order, [2])
  const second = drawFiveKampPlayer(first.order, [0, 1, 3], 0)
  assert.deepEqual(second.order, [2, 0])
  const last = drawFiveKampPlayer(second.order, [1, 3], 1)
  assert.deepEqual(last.order, [2, 0, 3, 1])
  assert.deepEqual(drawFiveKampPlayer([], [0, 1], 1).order, [1, 0])
})

test('hjulets peker lander på spilleren som trekkes', () => {
  for (const count of [2, 3, 4]) {
    const players = Array.from({ length: count }, (_, index) => index)
    for (const position of players) {
      const { rotation } = drawFiveKampPlayer([], players, position)
      const pointerAngle = ((360 - rotation % 360) % 360)
      assert.equal(Math.floor(pointerAngle / (360 / count)), position)
    }
  }
})

test('finner vinneren blant tre eller fire spillere', () => {
  assert.deepEqual(leadingPlayerIndexes([10, 15, 20]), [2])
  assert.deepEqual(leadingPlayerIndexes([10, 25, 20, 30]), [3])
})

test('behandler bare delt høyeste poengsum som uavgjort', () => {
  assert.deepEqual(leadingPlayerIndexes([25, 10, 25]), [0, 2])
  assert.deepEqual(leadingPlayerIndexes([30, 20, 20, 10]), [0])
  assert.deepEqual(leadingPlayerIndexes([0, 0, 0, 0]), [0, 1, 2, 3])
})

test('går til neste spiller og deretter første spiller i neste runde', () => {
  const available = [[true, true], [true, true], [true, true]]
  assert.deepEqual(nextFiveKampTurn(available, 0, 0), { player: 1, round: 0 })
  assert.deepEqual(nextFiveKampTurn(available, 2, 0), { player: 0, round: 1 })
  assert.equal(nextFiveKampTurn(available, 2, 1), null)
})

test('hopper over runder som er låst etter utgang', () => {
  const available = [[true, false, false, true], [true, true, true, true], [true, false, false, true]]
  assert.deepEqual(nextFiveKampTurn(available, 2, 0), { player: 1, round: 1 })
  assert.deepEqual(nextFiveKampTurn(available, 1, 1), { player: 1, round: 2 })
  assert.deepEqual(nextFiveKampTurn(available, 1, 2), { player: 0, round: 3 })
})
