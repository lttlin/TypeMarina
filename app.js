'use strict'
const $ = (id) => document.getElementById(id)
const val = (id) => Number($(id).value)
let cn = navigator.language.toLowerCase().startsWith('zh')
const tr = (en, zh) => (cn ? zh : en)
function update() {
  document.documentElement.lang = tr('en', 'zh')
  $('lang').textContent = tr('中文', 'EN')
  document
    .querySelectorAll('input[type=range]')
    .forEach((el) => ($(el.id + 'Value').textContent = el.value))
  render()
}
function init() {
  $('lang').onclick = () => {
    cn = !cn
    update()
  }
  document.querySelector('main').addEventListener('input', (event) => {
    if (event.target.type !== 'file') update()
  })
  update()
}
function download(name, data, type) {
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function png(canvas, name) {
  canvas.toBlob((blob) => {
    if (blob) download(name + '.png', blob)
    else $('status').textContent = tr('PNG export failed', 'PNG 导出失败')
  })
}

const art = $('art'),
  g = art.getContext('2d')

function render(exporting = false) {
  const [paper, ink, accent] = [
    ['#ff532c', '#171719', '#fff0cf'],
    ['#1438bc', '#f7e7bc', '#ff7454'],
    ['#161719', '#fef6da', '#badb66'],
  ][val('color')]
  g.fillStyle = paper
  g.fillRect(0, 0, 1800, 2250)
  g.fillStyle = accent
  g.beginPath()
  g.arc(1360, 480, 330, 0, 7)
  g.fill()
  g.fillStyle = paper
  for (let i = 0; i < 16; i++) g.fillRect(1000, 465 + i * 22, 705, 5 + i * 0.85)
  g.fillStyle = ink
  g.font = 'bold 44px monospace'
  g.fillText('TYPE MARINA    /    0' + (val('color') + 1), 108, 145)
  const lines = $('words').value.replace(/\r/g, '').split('\n'),
    gap = val('space') / 100
  const face = 'px Helvetica Neue,Arial,PingFang SC,sans-serif'
  g.font = '900 100' + face
  const width = Math.max(...lines.map((l) => g.measureText(l).width)),
    sz = fitText(width, lines.length, gap, val('size'))
  g.font = '900 ' + sz + face
  lines.forEach((line, i) =>
    g.fillText(line, 108, 2098 - (lines.length - 1 - i) * sz * gap, 1580),
  )
  if (!exporting && $('guides').checked) {
    g.fillStyle = ink + '44'
    for (let i = 0; i <= 6; i++) g.fillRect(108 + i * 264, 0, 2, 2250)
    for (const y of [194, 2124]) g.fillRect(0, y, 1800, 2)
  }
  $('status').textContent =
    '1800 × 2250   /   ' +
    sz +
    ' px   /   ' +
    lines.length +
    tr(' lines', ' 行')
}
$('save').onclick = () => {
  render(true)
  png(art, 'type-marina')
  render()
}

init()
