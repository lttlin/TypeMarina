'use strict'

const $ = (id) => document.getElementById(id)
const val = (id) => Number($(id).value)
const languageKey = 'typemarina.language.v1'
const art = $('art')
const preview = art.getContext('2d')
// Only the clean sheet is encoded. Keep its font fallback independent of UI language.
const sheet = document.createElement('canvas')
sheet.lang = 'zh-Hans'
const printCtx = sheet.getContext('2d')
const inks = [
  ['#ff532c', '#171719', '#fff0cf'],
  ['#1438bc', '#f7e7bc', '#ff7454'],
  ['#161719', '#fef6da', '#badb66'],
]

let strings, headline, layout, safeBox
let saving = false, failed = false

function translate(key, value) {
  return strings[key].replace('{n}', value)
}

// Avoid repeating identical announcements on every keystroke.
function setText(id, text) {
  const el = $(id)
  if (el.textContent !== text) el.textContent = text
}

function updateLanguage() {
  const choice = $('lang').value
  const language = choice === 'auto'
    ? detectLanguage(navigator.languages, navigator.language)
    : choice
  document.documentElement.lang = language
  strings = messages[language]
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = strings[el.dataset.i18n]
  }
  for (const el of document.querySelectorAll('[data-label]')) {
    el.setAttribute('aria-label', strings[el.dataset.label])
  }
  if (layout) updateStatus()
}

function initLanguage() {
  let preference
  try {
    preference = localStorage.getItem(languageKey)
  } catch { /* Storage is optional, including on file: URLs. */ }
  $('lang').value = languages.includes(preference) ? preference : 'auto'
  $('lang').addEventListener('change', () => {
    const choice = $('lang').value
    try {
      if (choice === 'auto') localStorage.removeItem(languageKey)
      else localStorage.setItem(languageKey, choice)
    } catch { /* Keep this session's selection in the control. */ }
    updateLanguage()
  })
  window.addEventListener('languagechange', () => {
    if ($('lang').value === 'auto') updateLanguage()
  })
  updateLanguage()
}

function updateStatus() {
  const pixels = (n) => translate('pixels', n)
  for (const id of ['size', 'space', 'marginX', 'marginY']) {
    const value = id === 'space' ? translate('percent', val(id)) : pixels(val(id))
    setText(id + 'Value', value)
    $(id).setAttribute('aria-valuetext', value)
  }
  const { left, top, right, bottom } = safeBox
  setText('safeSize', pixels((right - left) + ' × ' + (bottom - top)))
  setText('clearance', translate('clearance', pixels(imprintClearance)))
  $('count').textContent = headline.count > limit
    ? translate('over', limit)
    : headline.count + ' / ' + limit
  setText('dimensions', pixels(art.width + ' × ' + art.height))
  setText('actualSize', translate('actual', layout.size ? pixels(layout.size) : '—'))
  const lines = headline.lines?.length
  setText('lineCount', lines ? translate(lines === 1 ? 'oneLine' : 'lines', lines) : '')
  $('words').setAttribute('aria-invalid', String(!!layout.error && layout.error !== 'unavailable'))
  $('save').disabled = !!layout.error
  $('save').setAttribute('aria-busy', String(saving))
  $('save').setAttribute('aria-disabled', String(saving || !!layout.error))
  $('saveLabel').textContent = saving ? strings.busy : strings.save

  const bound = layout.error === 'tooLong' ? limit : pixels(minimumSize)
  setText('problem', layout.error ? translate(layout.error, bound) : '')
  const note = layout.reduced ? 'reduced' : layout.adjusted ? 'adjusted' : 'local'
  $('feedback').classList.toggle('problem', failed)
  setText('feedback', failed ? strings.failed : strings[note])
}

function drawPaper(paper, ink, accent) {
  printCtx.fillStyle = paper
  printCtx.fillRect(0, 0, sheet.width, sheet.height)
  printCtx.fillStyle = accent
  printCtx.beginPath()
  printCtx.arc(1360, 480, 330, 0, Math.PI * 2)
  printCtx.fill()
  printCtx.fillStyle = paper
  for (let i = 0; i < 16; i++) printCtx.fillRect(1000, 465 + i * 22, 705, 5 + i * 0.85)
  printCtx.fillStyle = ink
  printCtx.font = 'bold 44px monospace'
  printCtx.fillText('TYPE MARINA    /    0' + (val('color') + 1), 108, 145)
}

function showPreview() {
  if (!preview || !printCtx) return
  preview.drawImage(sheet, 0, 0)
  if (!$('guides').checked) return
  const { left, right, top, bottom } = safeBox
  // Keep each guide about one CSS pixel wide even on a small phone.
  const stroke = Math.ceil(art.width / (art.clientWidth || 450))
  const half = Math.floor(stroke / 2)
  const ink = inks[val('color')][1]
  preview.fillStyle = ink + '22'
  for (let i = 0; i <= 6; i++) {
    preview.fillRect(left + i * (right - left) / 6 - half, 0, stroke, art.height)
  }
  for (const y of [top, bottom]) preview.fillRect(0, y - half, art.width, stroke)
  preview.lineWidth = stroke
  preview.strokeStyle = ink + '80'
  preview.strokeRect(left, top, right - left, bottom - top)
}

function typeface(size) {
  return '900 ' + size + 'px "Helvetica Neue", Arial, "PingFang SC", sans-serif'
}

function render() {
  failed = false
  headline = readHeadline($('words').value)
  const format = sheets[$('ratio').value]
  safeBox = margins(format, val('marginX'), val('marginY'))
  for (const canvas of [art, sheet]) {
    if (canvas.width !== format.width) canvas.width = format.width
    if (canvas.height !== format.height) canvas.height = format.height
  }
  if (!preview || !printCtx) {
    layout = { error: 'unavailable' }
    updateStatus()
    return
  }

  drawPaper(...inks[val('color')])
  layout = headline.error ? { error: headline.error } : layoutText({
    lines: headline.lines,
    box: safeBox,
    size: val('size'),
    spacing: val('space'),
    align: document.querySelector('[name="align"]:checked').value,
  }, (text, size) => {
    printCtx.font = typeface(size)
    return printCtx.measureText(text)
  })
  if (layout.size) {
    printCtx.font = typeface(layout.size)
    for (const { text, x, y } of layout.rows) printCtx.fillText(text, x, y)
  }
  showPreview()
  updateStatus()
}

function finishDownload(blob) {
  try {
    if (!blob) throw new Error()
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = 'type-marina.png'
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    link.click()
  } catch {
    failed = true
  } finally {
    saving = false
    updateStatus()
  }
}

$('save').addEventListener('click', () => {
  if (saving || layout.error) return
  saving = true
  failed = false
  updateStatus()
  try {
    sheet.toBlob(finishDownload, 'image/png')
  } catch {
    finishDownload(null)
  }
})

$('resetMargins').addEventListener('click', () => {
  $('linkMargins').checked = false
  $('marginX').value = marginDefaults.x
  $('marginY').value = marginDefaults.y
  render()
})

document.querySelector('.tools').addEventListener('input', ({ target }) => {
  if (target === $('guides')) return showPreview()
  if ($('linkMargins').checked) {
    if (target === $('marginY')) $('marginX').value = target.value
    if (target === $('marginX') || target === $('linkMargins')) $('marginY').value = $('marginX').value
  }
  render()
})

initLanguage()
render()
if ('ResizeObserver' in window) new ResizeObserver(showPreview).observe(art)
