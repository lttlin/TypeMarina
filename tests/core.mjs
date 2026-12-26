import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../core.js'
const { fitText } = core
test('TypeMarina · fitText', () => {
  assert.equal(fitText(100, 2, 1, 320), 320)
  assert.ok(fitText(1200, 2, 1, 320) < 320)
  assert.ok(fitText(100, 30, 1, 320) * 30 <= 1970)
})

const { sheets, margins, readHeadline, layoutText, minimumSize, limit } = core
const defaults = { sheet: sheets['4:5'], size: 300, spacing: 108, align: 'left' }

// Deliberately give the first glyph a left overhang and the last a descender.
function measure(text, px) {
  return {
    actualBoundingBoxLeft: px * 0.1,
    actualBoundingBoxRight: Array.from(text).length * px * 0.7,
    actualBoundingBoxAscent: px * 0.8,
    actualBoundingBoxDescent: px * 0.2,
  }
}
function layout(lines, options = {}) {
  return layoutText({ ...defaults, lines, ...options }, measure)
}

test('preserves manual line breaks, blank lines and emoji sequences', () => {
  const family = '👨‍👩‍👧‍👦'
  const headline = readHeadline('\r\n海' + family + 'e\u0301\r\n\rT\n')
  assert.equal(headline.count, 8)
  assert.deepEqual(headline.lines, ['', '海' + family + 'e\u0301', '', 'T', ''])
  assert.equal(readHeadline(' \t\n\u200b\ufe0f').error, 'empty')
  assert.equal(readHeadline(family.repeat(limit)).error, null)
  assert.equal(readHeadline(family.repeat(limit) + '字').error, 'tooLong')
})

test('a hard break restores the shared size and every row uses the same baseline step', () => {
  const joined = layout(['AFTER THE TIDE', '潮落之后'])
  const split = layout(['AFTER', 'THE TIDE', '潮落之后'])
  assert.ok(joined.size < split.size && split.size <= defaults.size)
  assert.equal(split.rows[1].y - split.rows[0].y, Math.round(split.size * 1.08))
  assert.equal(split.rows[2].y - split.rows[1].y, Math.round(split.size * 1.08))
  assert.equal(layout(['TIDE']).size, defaults.size)
})

test('the entire ink box stays inside the guides at each alignment on each sheet', () => {
  assert.deepEqual(Object.values(sheets).map(s => [s.width, s.height]),
    [[1800, 2250], [1800, 1800], [1800, 3200]])
  for (const sheet of Object.values(sheets)) {
    const box = margins(sheet)
    for (const align of ['left', 'center', 'right']) {
      for (const spacing of [90, 108, 160]) {
        const lines = ['Á', '中文🌊', 'g', 'TIDE', 'after', '字', 'T']
        const { rows, size } = layout(lines, { sheet, align, spacing, size: 420 })
        let bottom = box.top
        for (const { text, x, y } of rows) {
          const m = measure(text, size)
          const left = x - m.actualBoundingBoxLeft
          const right = x + m.actualBoundingBoxRight
          assert.ok(left >= box.left && right <= box.right)
          assert.ok(y - m.actualBoundingBoxAscent > bottom)
          bottom = y + m.actualBoundingBoxDescent
          assert.ok(bottom <= box.bottom)
          if (align === 'left') assert.ok(left - box.left < 5)
          if (align === 'right') assert.ok(box.right - right < 5)
          if (align === 'center') assert.ok(Math.abs(left + right - sheet.width) <= 1)
        }
      }
    }
  }
})

test('empty rows consume height, including at the edges', () => {
  const one = layout(['A'])
  const trailing = layout(['A', ''])
  assert.equal(one.rows[0].y - trailing.rows[0].y, 324)
  const lines = ['', '', 'A', '', '', '', '🌊', '']
  const square = layout(lines, { sheet: sheets['1:1'] })
  const tall = layout(lines, { sheet: sheets['9:16'] })
  assert.ok(square.size < tall.size)
  assert.ok(layout(lines, { spacing: 160 }).size < layout(lines).size)
  assert.equal(layout(['g', 'Á'], { spacing: 90 }).adjusted, true)
})

test('rejects impossible widths and heights, fits the last valid pixel and recovers', () => {
  assert.equal(layout(['W'.repeat(188)]).error, 'tooWide')
  assert.equal(layout(['W'.repeat(187)]).size, minimumSize)
  const long = layout(['W'.repeat(100)])
  assert.equal(long.size, 22)
  assert.ok(long.reduced)
  const lines = ['A', ...Array(100).fill('')]
  assert.equal(layout(lines, { sheet: sheets['1:1'], spacing: 160 }).error, 'tooTall')
  assert.ok(layout(lines, { sheet: sheets['9:16'], spacing: 160 }).size >= minimumSize)
  assert.equal(layout(['T'], { size: 50 }).size, 50)
})

test('margins preserve the original layout and protect the imprint on every format', () => {
  for (const sheet of Object.values(sheets)) {
    const { width, height } = sheet
    assert.deepEqual(margins(sheet), { left: 108, right: 1692, top: 194, bottom: height - 126 })
    assert.deepEqual(margins(sheet, 0, 0), { left: 0, right: width, top: 194, bottom: height })
    assert.deepEqual(margins(sheet, 360, 360), {
      left: 360, right: 1440, top: 360, bottom: height - 360,
    })
    assert.deepEqual(margins(sheet, NaN, Infinity), margins(sheet))
    assert.deepEqual(margins(sheet, -1, 9999), margins(sheet, 0, 720))
    for (const y of [193, 194, 195, 720]) {
      assert.equal(margins(sheet, 0, y).top, Math.max(y, 194))
      assert.equal(margins(sheet, 0, y).bottom, height - y)
    }
  }
})

test('ink, diacritics and blank rows fit the same custom box at all alignments', () => {
  const lines = ['', '潮落之后', 'AFTER', '', '👩🏽‍🚀', 'Été', '']
  for (const sheet of Object.values(sheets)) {
    for (const [x, y] of [[0, 0], [720, 0], [0, 720], [347, 221], [720, 720]]) {
      const box = margins(sheet, x, y)
      for (const align of ['left', 'center', 'right']) {
        const result = layout(lines, { box, align, spacing: 160, size: 420 })
        assert.ok(result.size >= minimumSize)
        assert.deepEqual(result.rows.map(row => row.text), lines)
        for (const row of result.rows) {
          const m = measure(row.text, result.size)
          assert.ok(row.y - m.actualBoundingBoxAscent >= box.top)
          assert.ok(row.y + m.actualBoundingBoxDescent <= box.bottom)
          if (!row.text) continue
          const left = row.x - m.actualBoundingBoxLeft
          const right = row.x + m.actualBoundingBoxRight
          assert.ok(left >= box.left && right <= box.right)
          if (align === 'left') assert.ok(left - box.left < 5)
          if (align === 'center') assert.ok(Math.abs(left + right - sheet.width) <= 1)
          if (align === 'right') assert.ok(box.right - right < 5)
        }
      }
    }
  }
})

test('tight spacing preserves empty line steps but separates adjacent visible lines', () => {
  const { rows, adjusted } = layout(['', 'A', ' ', '字', ''], { size: 100, spacing: 90 })
  assert.equal(adjusted, false)
  assert.deepEqual(rows.map(row => row.y - rows[0].y), [0, 90, 180, 270, 360])
  const pair = layout(['A', '字'], { size: 100, spacing: 90 })
  assert.equal(pair.adjusted, true)
  assert.ok(pair.rows[1].y - pair.rows[0].y > 100)
})

test('both margins constrain type, with explicit errors at the last fitting pixel', () => {
  const square = sheets['1:1']
  const narrow = margins(square, 720, 0)
  const short = margins(square, 0, 720)
  const word = 'W'.repeat(42)
  assert.equal(layout([word], { box: narrow }).error, 'tooWide')
  assert.equal(layout([word.slice(1)], { box: narrow }).size, minimumSize)
  assert.ok(layout([word], { box: short }).size > minimumSize)
  const lines = ['潮', ...Array(27).fill('')]
  assert.equal(layout(lines, { box: short }).error, 'tooTall')
  assert.equal(layout(lines.slice(0, -1), { box: short }).size, minimumSize)
  assert.ok(layout(lines, { box: narrow }).size > minimumSize)
})
