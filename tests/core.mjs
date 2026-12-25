import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../core.js'
const { fitText } = core
test('TypeMarina · fitText', () => {
  assert.equal(fitText(100, 2, 1, 320), 320)
  assert.ok(fitText(1200, 2, 1, 320) < 320)
  assert.ok(fitText(100, 30, 1, 320) * 30 <= 1970)
})
