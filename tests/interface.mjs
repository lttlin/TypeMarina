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
    const fills = []
    const ctx = {
      fills,
      fillRect(...args) { fills.push(args) },
      fillText() {}, drawImage() {}, beginPath() {}, arc() {}, fill() {},
      measureText() {
        return {
          actualBoundingBoxLeft: 0, actualBoundingBoxRight: 200,
          actualBoundingBoxAscent: 60, actualBoundingBoxDescent: 10,
        }
      },
    }
    return { getContext: () => ctx, fills }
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
