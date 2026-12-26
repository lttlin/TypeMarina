'use strict'

const sheets = {
  '4:5': { width: 1800, height: 2250 },
  '1:1': { width: 1800, height: 1800 },
  '9:16': { width: 1800, height: 3200 },
}
const minimumSize = 12
const limit = 320
const marginDefaults = { x: 108, y: 126 }
const maxMargin = 720
const imprintClearance = 194
const languages = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es']

function detectLanguage(preferences, fallback) {
  for (const tag of preferences?.length ? preferences : [fallback]) {
    if (typeof tag !== 'string') continue
    const [base, ...parts] = tag.toLowerCase().split(/[-_]/)
    if (base === 'zh') {
      let region
      for (const part of parts) {
        if (part.length === 1) break // BCP 47 extension
        if (part === 'hans') return 'zh-Hans'
        if (part === 'hant') return 'zh-Hant'
        if (part.length === 2) region = part
      }
      return ['tw', 'hk', 'mo'].includes(region) ? 'zh-Hant' : 'zh-Hans'
    }
    if (languages.includes(base)) return base
  }
  return 'en'
}

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('en', { granularity: 'grapheme' })
  : null
const visible = /[^\s\p{Default_Ignorable_Code_Point}]/u

function readHeadline(value) {
  const text = value.replace(/\r\n?/g, '\n')
  let count = 0
  // Stop counting oversized pastes. Never cut a cluster or alter the textarea.
  for (const _ of segmenter ? segmenter.segment(text) : text) {
    if (++count > limit) return { count, error: 'tooLong' }
  }
  return { count, lines: text.split('\n'), error: visible.test(text) ? null : 'empty' }
}

// Margins are native pixels per edge. The edition mark stays on the paper,
// so even a zero vertical margin must keep the headline below the mark.
function margins({ width, height }, horizontal, vertical) {
  const bounded = (value, fallback) => Number.isFinite(value)
    ? Math.max(0, Math.min(maxMargin, Math.round(value)))
    : fallback
  const x = bounded(horizontal, marginDefaults.x)
  const y = bounded(vertical, marginDefaults.y)
  return { left: x, right: width - x, top: Math.max(imprintClearance, y), bottom: height - y }
}

// Use the proportional estimate as a first guess, never as the final ink bounds.
function fitText(widthAt100, lines, spacing, size, width = 1560, height = 1970) {
  return Math.max(1, Math.floor(Math.min(
    size,
    width * 100 / Math.max(widthAt100, 1),
    height / (lines * spacing),
  )))
}

// Measure whole lines at each candidate size. Font fallback, overhangs and
// bitmap emoji can all change the ink bounds as the font size changes.
function layoutText({ lines, sheet, box = margins(sheet), size, spacing, align }, measure) {
  const inset = 4
  const width = box.right - box.left - 2 * inset
  const height = box.bottom - box.top - 2 * inset
  const anchor = { left: 0, center: 0.5, right: 1 }[align]

  function trySize(px) {
    const step = Math.round(px * spacing / 100)
    const rows = []
    let top = Infinity, bottom = -Infinity, baseline = 0
    let inkBottom = -Infinity
    let adjusted = false
    for (const text of lines) {
      const metrics = visible.test(text) ? measure(text, px) : null
      const left = metrics ? -metrics.actualBoundingBoxLeft : 0
      const right = metrics ? metrics.actualBoundingBoxRight : 0
      if (right - left > width) return { error: 'tooWide', widthAt100: (right - left) * 100 / px }

      // A blank line occupies one line, even at the start or end.
      const ascent = metrics ? metrics.actualBoundingBoxAscent : px * 0.8
      const descent = metrics ? metrics.actualBoundingBoxDescent : px * 0.2
      if (rows.length) {
        baseline += step
        if (metrics && baseline - ascent <= inkBottom) {
          baseline = Math.ceil(inkBottom + ascent + 1)
          adjusted = true
        }
      }
      if (metrics) inkBottom = baseline + descent
      top = Math.min(top, baseline - ascent)
      bottom = Math.max(bottom, baseline + descent)
      if (bottom - top > height) return { error: 'tooTall' }
      const x = Math.round(box.left + inset + (width - (right - left)) * anchor - left)
      rows.push({ text, x, y: baseline })
    }
    const offset = Math.floor(box.bottom - inset - bottom)
    for (const row of rows) row.y += offset
    return { size: px, rows, adjusted }
  }

  const requested = trySize(size)
  if (!requested.error) return requested
  const estimate = fitText(requested.widthAt100 || 0, lines.length, spacing / 100, size, width, height)
  let low = minimumSize, high = size - 1
  let mid = Math.max(low, Math.min(high, estimate))
  let best, error = requested.error
  while (low <= high) {
    const result = trySize(mid)
    if (result.error) {
      error = result.error
      high = mid - 1
    } else {
      best = result
      low = mid + 1
    }
    mid = Math.floor((low + high) / 2)
  }
  return best ? { ...best, reduced: true } : { error }
}

if (typeof module !== 'undefined') {
  module.exports = {
    sheets, minimumSize, limit, marginDefaults, maxMargin, imprintClearance,
    languages, detectLanguage, readHeadline, margins, fitText, layoutText,
  }
}
