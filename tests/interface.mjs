import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import core from '../core.js'
import messages from '../locales.js'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const html = read('index.html')
const app = read('app.js')

test('language detection follows browser order, then script before region', () => {
  for (const [preference, result] of [
    ['zh-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'], ['zh_TW', 'zh-Hant'],
    ['zh-Hant-CN', 'zh-Hant'], ['zh-Hans-HK', 'zh-Hans'], ['ZH-hans-TW', 'zh-Hans'],
    ['zh-SG', 'zh-Hans'], ['zh', 'zh-Hans'], ['zh-CN-u-ca-chinese', 'zh-Hans'],
    ['ko-KR', 'ko'], ['ja-JP', 'ja'], ['es-419', 'es'], ['es-MX', 'es'],
    ['en-AU', 'en'], ['fr', 'en'], ['esoteric', 'en'],
  ]) {
    assert.equal(core.detectLanguage(['de', preference]), result, preference)
  }
  assert.equal(core.detectLanguage(['ja', 'zh-HK']), 'ja')
  assert.equal(core.detectLanguage([], 'zh-Hant'), 'zh-Hant')
  assert.equal(core.detectLanguage(undefined, 'ko'), 'ko')
  assert.equal(core.detectLanguage(), 'en')
})

test('native language options, UI labels and dynamic placeholders agree across locales', () => {
  const select = html.match(/<select id="lang"[^>]*>([\s\S]*?)<\/select>/)[1]
  const values = [...select.matchAll(/<option value="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(values, ['auto', 'en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es'])
  assert.deepEqual(values.slice(1), core.languages)
  for (const key of html.matchAll(/data-(?:label|i18n)="([^"]+)"/g)) {
    assert.ok(messages.en[key[1]], key[1])
  }
  for (const lang of core.languages) {
    const dictionary = messages[lang]
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(messages.en).sort())
    for (const [key, value] of Object.entries(dictionary)) {
      assert.ok(value.trim(), lang + ' ' + key)
      assert.deepEqual(value.match(/{\w+}/g), messages.en[key].match(/{\w+}/g), lang + ' ' + key)
    }
  }
})

// Exercise the actual event handlers without a browser or a DOM dependency.
function editor(storage) {
  const events = () => ({
    addEventListener(type, handler) { this[type] = handler },
    setAttribute(name, value) { this[name] = value },
    classList: { toggle() {} },
  })
  const nodes = {}
  for (const match of html.matchAll(/ id="(\w+)"/g)) nodes[match[1]] = events()
  const canvas = () => {
    const fills = [], frames = [], texts = [], copies = []
    const ctx = {
      fills,
      fillRect(...args) { fills.push(args) },
      strokeRect(...args) { frames.push(args) },
      fillText(...args) { texts.push(args) },
      drawImage(source) { copies.push(source) },
      beginPath() {}, arc() {}, fill() {},
      measureText(text) {
        const size = Number(this.font.match(/(\d+)px/)[1])
        return {
          actualBoundingBoxLeft: 0, actualBoundingBoxRight: Array.from(text).length * size * 0.8,
          actualBoundingBoxAscent: size * 0.8, actualBoundingBoxDescent: size * 0.2,
        }
      },
    }
    return { getContext: () => ctx, fills, frames, texts, copies }
  }
  const clean = canvas(), window = events(), main = events()
  const downloads = []
  const navigator = { languages: ['zh-TW'] }
  Object.assign(nodes.art, canvas())
  nodes.words.value = '海\n\n🌊'
  nodes.ratio.value = '4:5'
  nodes.color.value = '0'
  nodes.guides.checked = true
  nodes.size.value = '300'
  nodes.space.value = '108'
  nodes.marginX.value = '108'
  nodes.marginY.value = '126'
  nodes.linkMargins.checked = false
  const document = {
    documentElement: {},
    getElementById: id => nodes[id],
    querySelectorAll: () => [],
    querySelector: selector => selector === '.tools' ? main : { value: 'right' },
    createElement: name => name === 'canvas' ? clean : { click() { downloads.push(this.download) } },
  }
  runInNewContext(app, {
    ...core, messages, document, window, navigator, localStorage: storage,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    setTimeout: callback => callback(),
  })
  function choose(language) {
    nodes.lang.value = language
    nodes.lang.change()
  }
  return { nodes, root: document.documentElement, window, navigator, main, clean, choose, downloads }
}

test('manual preference survives reload, auto clears only this app’s key and follows changes', () => {
  const entries = new Map([['other', 'ja']])
  const storage = {
    getItem: key => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  }
  const first = editor(storage)
  assert.equal(first.root.lang, 'zh-Hant')
  first.choose('es')
  assert.equal(entries.get('typemarina.language.v1'), 'es')
  const next = editor(storage)
  assert.equal(next.root.lang, 'es')
  next.navigator.languages = ['ko-KR']
  next.window.languagechange()
  assert.equal(next.root.lang, 'es')
  next.choose('auto')
  assert.equal(next.root.lang, 'ko')
  assert.deepEqual([...entries], [['other', 'ja']])
  next.navigator.languages = ['ja-JP']
  next.window.languagechange()
  assert.equal(next.root.lang, 'ja')
  assert.equal(next.nodes.words.value, '海\n\n🌊')
  assert.equal(next.nodes.lineCount.textContent, '3 行')
})

test('storage can be unavailable, errors translate and a valid edit restores download', () => {
  const { nodes, choose, main, root } = editor()
  nodes.words.value = '\n '
  main.input({ target: nodes.words })
  assert.equal(nodes.save.disabled, true)
  choose('ko')
  assert.equal(root.lang, 'ko')
  assert.equal(nodes.problem.textContent, messages.ko.empty)
  assert.equal(nodes.words.value, '\n ')
  nodes.words.value = '🌊'
  main.input({ target: nodes.words })
  assert.equal(nodes.save.disabled, false)
  assert.equal(nodes.problem.textContent, '')
  assert.equal(nodes.lineCount.textContent, messages.ko.oneLine)
})

test('grid stays on preview, PNG uses the native sheet and a failed encode can be retried', () => {
  const { nodes, clean, main, choose, downloads } = editor()
  const grid = ([x, y, w, h]) => x === 0 && w === 1800 && h < 100
  for (const [ratio, format] of Object.entries(core.sheets)) {
    nodes.ratio.value = ratio
    main.input({ target: nodes.ratio })
    assert.equal(clean.width, format.width)
    assert.equal(clean.height, format.height)
    assert.ok(nodes.art.fills.some(grid))
    assert.ok(!clean.fills.some(grid))
    assert.match(nodes.dimensions.textContent, new RegExp(format.width + ' × ' + format.height))
  }
  let attempts = 0, finish
  clean.toBlob = (cb, type) => {
    assert.equal(type, 'image/png')
    attempts++
    finish = cb
  }
  nodes.save.click()
  nodes.save.click()
  assert.equal(attempts, 1)
  choose('ja')
  assert.equal(nodes.saveLabel.textContent, messages.ja.busy)
  finish(null)
  assert.equal(nodes.feedback.textContent, messages.ja.failed)
  assert.equal(nodes.save['aria-disabled'], 'false')
  nodes.save.click()
  assert.equal(attempts, 2)
  finish(new Blob(['test'], { type: 'image/png' }))
  assert.deepEqual(downloads, ['type-marina.png'])
  assert.equal(nodes.saveLabel.textContent, messages.ja.save)
})

test('both native margin sliders have accessible labels and match reset values and limits', () => {
  for (const [axis, value] of Object.entries(core.marginDefaults)) {
    const id = 'margin' + axis.toUpperCase()
    const input = html.match(new RegExp('<input [^>]*id="' + id + '"[^>]*>'))[0]
    assert.match(input, /type="range"/)
    assert.match(input, /min="0"/)
    assert.match(input, /step="1"/)
    assert.ok(input.includes('max="' + core.maxMargin + '"'))
    assert.ok(input.includes('value="' + value + '"'))
    assert.ok(html.includes('<label for="' + id + '"'))
  }
  assert.match(html, /<button type="button" id="resetMargins"/)
  assert.match(html, /<input type="checkbox" id="linkMargins"/)
})

test('independent margins, linking either way, changing format and resetting keep the artwork', () => {
  const { nodes, main, choose } = editor()
  const input = target => main.input({ target })
  choose('en')
  assert.equal(nodes.safeSize.textContent, '1584 × 1930 px')
  assert.deepEqual(nodes.art.frames.at(-1), [108, 194, 1584, 1930])
  nodes.marginX.value = '360'
  input(nodes.marginX)
  assert.equal(nodes.safeSize.textContent, '1080 × 1930 px')
  assert.equal(nodes.marginY.value, '126')
  // Right alignment and bottom anchoring use the very same box as the frame.
  assert.deepEqual(nodes.art.frames.at(-1), [360, 194, 1080, 1930])
  assert.deepEqual(nodes.art.copies.at(-1).texts.at(-1), ['🌊', 1196, 2060])

  nodes.linkMargins.checked = true
  input(nodes.linkMargins)
  assert.equal(nodes.marginY.value, '360')
  assert.equal(nodes.safeSize.textContent, '1080 × 1530 px')
  nodes.marginY.value = '540'
  input(nodes.marginY)
  assert.equal(nodes.marginX.value, '540')
  assert.equal(nodes.marginX['aria-valuetext'], '540 px')
  assert.equal(nodes.safeSize.textContent, '720 × 1170 px')
  nodes.marginX.value = '720'
  input(nodes.marginX)
  assert.equal(nodes.marginY.value, '720')
  nodes.ratio.value = '1:1'
  input(nodes.ratio)
  assert.equal(nodes.safeSize.textContent, '360 × 360 px')
  assert.equal(nodes.actualSize.textContent, 'Actual size 111 px')
  assert.equal(nodes.feedback.textContent, messages.en.reduced)

  nodes.linkMargins.checked = false
  input(nodes.linkMargins)
  nodes.marginX.value = '200'
  input(nodes.marginX)
  assert.equal(nodes.marginY.value, '720')
  assert.equal(nodes.safeSize.textContent, '1400 × 360 px')
  nodes.linkMargins.checked = true
  input(nodes.linkMargins)
  nodes.color.value = '2'
  nodes.space.value = '125'
  nodes.size.value = '250'
  nodes.guides.checked = false
  input(nodes.guides)
  nodes.resetMargins.click()
  assert.equal(nodes.linkMargins.checked, false)
  assert.equal(nodes.marginXValue.textContent, '108 px')
  assert.equal(nodes.marginYValue.textContent, '126 px')
  assert.equal(nodes.safeSize.textContent, '1584 × 1480 px')
  assert.equal(nodes.actualSize.textContent, 'Actual size 250 px')
  assert.deepEqual([nodes.words.value, nodes.size.value, nodes.space.value, nodes.ratio.value,
    nodes.color.value, nodes.guides.checked], ['海\n\n🌊', '250', '125', '1:1', '2', false])
})

test('width and height errors, language changes and recovery are reversible without losing text', () => {
  const { nodes, main, choose, clean } = editor()
  const word = 'W'.repeat(60)
  nodes.words.value = word
  nodes.marginX.value = '720'
  main.input({ target: nodes.marginX })
  for (const lang of core.languages) {
    choose(lang)
    const t = messages[lang]
    const pixels = n => t.pixels.replace('{n}', n)
    assert.equal(nodes.marginX['aria-valuetext'], pixels(720))
    assert.equal(nodes.clearance.textContent, t.clearance.replace('{n}', pixels(194)))
    assert.equal(nodes.safeSize.textContent, pixels('360 × 1930'))
    assert.equal(nodes.problem.textContent, t.tooWide.replace('{n}', pixels(12)))
    assert.equal(nodes.words.value, word)
    assert.equal(nodes.save.disabled, true)
    assert.ok(nodes.actualSize.textContent.includes('—'))
  }
  clean.toBlob = () => assert.fail('an invalid layout must not be encoded')
  nodes.save.click()
  nodes.resetMargins.click()
  assert.equal(nodes.words.value, word)
  assert.equal(nodes.save.disabled, false)
  assert.equal(nodes.problem.textContent, '')

  choose('en')
  nodes.ratio.value = '1:1'
  nodes.words.value = '潮' + '\n'.repeat(40)
  nodes.marginY.value = '720'
  main.input({ target: nodes.marginY })
  assert.equal(nodes.problem.textContent, messages.en.tooTall.replace('{n}', '12 px'))
  assert.equal(nodes.save.disabled, true)
  nodes.ratio.value = '9:16'
  main.input({ target: nodes.ratio })
  assert.equal(nodes.safeSize.textContent, '1584 × 1760 px')
  assert.equal(nodes.problem.textContent, '')
  assert.equal(nodes.save.disabled, false)
  assert.equal(nodes.lineCount.textContent, '41 lines')
})

test('the guides toggle only redraws the preview, including after a hidden margin edit', () => {
  const { nodes, clean, main } = editor()
  const { art } = nodes
  const input = target => main.input({ target })
  const rendered = clean.texts.slice()
  const fills = art.fills.length
  nodes.guides.checked = false
  input(nodes.guides)
  assert.equal(art.copies.at(-1), clean)
  assert.deepEqual(clean.texts, rendered)
  nodes.marginY.value = '412'
  input(nodes.marginY)
  assert.equal(art.frames.length, 1)
  assert.equal(art.fills.length, fills)
  assert.deepEqual(clean.texts.at(-1), ['🌊', 1448, 1774])
  nodes.guides.checked = true
  input(nodes.guides)
  assert.equal(art.copies.at(-1), clean)
  assert.deepEqual(art.frames.at(-1), [108, 412, 1584, 1426])
  assert.equal(clean.frames.length, 0)
  assert.equal(clean.texts.length, rendered.length * 2)
})
