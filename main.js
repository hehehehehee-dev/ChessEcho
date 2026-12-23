import { Chess } from 'chess.js'
import { search, lesson } from './model'
import { explain } from './learning.js'
import { analyze, importPgn } from './profile.mjs'
import {
  createIcons,
  CircleHelp,
  Swords,
  History,
  Search,
  ArrowRight,
  Crosshair,
  Shuffle,
  X,
  Volume2,
  VolumeX,
  Bot,
  UserRound,
  ArrowDownUp,
  ChevronRight,
  BadgeCheck,
  Undo2,
  Flag,
  ChartNoAxesColumn,
} from 'lucide'
const icons = () =>
  createIcons({
    icons: {
      CircleHelp,
      Swords,
      History,
      Search,
      ArrowRight,
      Crosshair,
      Shuffle,
      X,
      Volume2,
      VolumeX,
      Bot,
      UserRound,
      ArrowDownUp,
      ChevronRight,
      BadgeCheck,
      Undo2,
      Flag,
      ChartNoAxesColumn,
    },
  })
const $ = (s) => document.querySelector(s),
  icon = (n) => '<i data-lucide="' + n + '"></i>'
const board = $('#board'),
  modal = $('dialog'),
  g = new Chess()
function learn(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./trainer.js', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = ({ data }) => {
      worker.terminate()
      data.error ? reject(Error(data.error)) : resolve(data)
    }
    worker.onerror = () => {
      worker.terminate()
      reject(Error('Không thể khởi động bộ phân tích.'))
    }
    worker.postMessage(data)
  })
}
let p = import.meta.env.PROD
    ? await (await fetch(import.meta.env.BASE_URL + 'demo.json')).json()
    : await learn(
        await (await fetch(import.meta.env.BASE_URL + 'sample.json')).json(),
      ),
  anti = false,
  side = 0,
  me = 'w',
  flip = false,
  active = false,
  thinking = false,
  selected = '',
  last = '',
  ended = '',
  error = '',
  sound = true,
  ctx,
  busy = false,
  version = 0
const mode = () => (anti ? 'Khắc chế' : 'Bản sao')
const date = (time) => new Date(time * 1000).toLocaleDateString('vi-VN')
function dialog(html) {
  $('article').innerHTML = html
  modal.showModal()
  icons()
}
$('#close').onclick = () => modal.close()
modal.onclick = (e) => {
  if (e.target === modal) modal.close()
}
function audio() {
  if (!sound) return
  ctx ??= new AudioContext()
  const osc = ctx.createOscillator(),
    gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.frequency.value = 490
  osc.frequency.exponentialRampToValueAtTime(125, ctx.currentTime + 0.09)
  gain.gain.value = 0.15
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1)
  osc.start()
  osc.stop(ctx.currentTime + 0.11)
}
function speaker() {
  $('#sound').innerHTML = icon(sound ? 'volume-2' : 'volume-x')
  icons()
}
$('#sound').onclick = () => {
  sound = !sound
  speaker()
  audio()
}
speaker()
$('#help').onclick = () =>
  dialog(
    `<h2>Cách chơi</h2><p>Nhập tên hoặc liên kết hồ sơ Chess.com của bạn rồi bấm mũi tên. Bạn cũng có thể nhập tên rồi chọn tệp PGN đã xuất từ Chess.com. Tệp chỉ được đọc trên thiết bị này. Mặc định là mẫu Hikaru đã lưu. Bấm vào hồ sơ để xem thống kê.</p><p><b>Bản sao</b> ưu tiên nước bạn hay đi. <b>Khắc chế</b> ưu tiên nước bạn ít gặp hoặc thường thua khi gặp. Hãy cầm màu bạn muốn luyện.</p><p>Chọn “Luyện lại khai cuộc” để cầm đúng màu quân từ một ván thua và tập với bot Khắc chế. Sau ván, bạn có thể thử lại một quyết định và xem gợi ý từ Stockfish.</p><p>Chọn quân rồi chọn ô đến, hoặc kéo thả. Bạn cũng có thể đi ngay trên bàn để bắt đầu với thiết lập hiện tại.</p><p>Hai bot dùng cùng mức tìm kiếm và độ ngẫu nhiên dựa trên rating gần nhất. Sức cờ thực tế chưa được hiệu chuẩn. Lịch sử lưu trên trình duyệt này.</p><small>Stockfish.js 19 Lite · <a href="./Copying.txt">GPLv3</a> · <a href="https://github.com/nmrugg/stockfish.js">Mã nguồn</a><br>Quân cờ Cburnett · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a> · Lichess</small>`,
  )
let demo = true,
  base = 0,
  review = null
function profile() {
  const task = lesson(p)
  const btn = $('#lesson')
  btn.hidden = !task
  if (task) {
    btn.innerHTML =
      '<span><b>Luyện lại khai cuộc' +
      (demo ? ' mẫu' : '') +
      '</b><small>' +
      task.text +
      '</small></span>' +
      icon('arrow-right')
    btn.onclick = () => {
      if (busy) return
      if ($('#username').value.trim()) return $('form').requestSubmit()
      anti = true
      side = task.me === 'w' ? 0 : 1
      setup()
      practice(task.prefix)
    }
  }
  $('#profile').innerHTML =
    `<span class="avatar">${p.name[0].toUpperCase()}</span><span><b>${demo ? 'Mẫu · ' : ''}${p.name} ${icon('badge-check')}</b><small>${p.rating} ${p.type} · ${p.games.length} ván đã phân tích</small></span>${icon('chevron-right')}`
  icons()
}
function stats() {
  const weak = p.weakness
  const note = weak
    ? `Khi cầm ${weak[0]}, ${p.name} thua ${weak[1].loss}/${weak[1].n} ván, cao hơn mức thua chung ${Math.round(p.lossRate * 100)}%.`
    : 'Chưa có nhánh khai cuộc nào xuất hiện ít nhất 4 lần và có tỷ lệ thua cao hơn mức chung.'
  const rows = (map) =>
    Object.entries(map)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 4)
      .map(
        ([s, v]) =>
          `<div class="row"><b>${s}</b><small>${v.n} ván · thua ${v.loss}</small></div>`,
      )
      .join('') || '<small>Chưa có dữ liệu</small>'
  dialog(
    `<h2>${p.name}</h2><p>${p.rating} ${p.type} · Ván mới nhất ${p.end ? date(p.end) : 'không rõ ngày'}<br>${p.games.length} ván xếp hạng · ${p.games.filter((g) => g.result === 1).length} thắng · ${p.games.filter((g) => !g.result).length} thua</p><label>Điểm cần chú ý</label><p>${note}</p><label>Khai cuộc khi cầm Trắng</label>${rows(p.first)}<label>Đáp trả khi cầm Đen</label>${rows(p.replies)}<p>Mẫu gồm các ván nhanh, chớp và siêu chớp. Thua một ván không có nghĩa là nước khai cuộc đó sai.</p><small>Bot nhận ra cùng thế cờ qua nhiều thứ tự nước đi. Mất quân trong vài nước có thể là thí quân có chủ đích.</small>`,
  )
}
$('#profile').onclick = stats
$('form').onsubmit = (e) => {
  e.preventDefault()
  loadProfile()
}
$('#upload').onclick = () => {
  if (!$('#username').value.trim()) {
    $('#username').focus()
    $('#error').textContent = 'Nhập tên của bạn trong tệp PGN trước.'
    return
  }
  $('#pgn').click()
}
$('#pgn').onchange = (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (file) loadProfile(file)
}
async function loadProfile(file) {
  if (busy) return
  const id = $('#username')
    .value.trim()
    .replace(/^(https?:\/\/)?(www\.)?chess\.com\/(member|players)\//i, '')
    .split(/[/?#]/)[0]
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id))
    return ($('#error').textContent = 'Tên người chơi không hợp lệ.')
  busy = true
  $('#play').disabled = true
  $('#upload').disabled = $('.field button').disabled = $('#username').disabled = true
  $('#fallback').hidden = true
  $('#error').textContent = 'Đang đọc các ván đấu…'
  try {
    if (file?.size > 12000000) throw Error('Chọn tệp PGN nhỏ hơn 12 MB.')
    const user = id.toLowerCase()
    const data = file
      ? importPgn(await file.text(), user)
      : import.meta.env.DEV
        ? await (await fetch('/api/player/' + user)).json()
        : await analyze(user)
    if (data.error) throw Error(data.error)
    $('#error').textContent = 'Đang học từ ' + data.length + ' ván…'
    p = await learn(data)
    demo = false
    profile()
    $('#username').value = ''
    $('#error').textContent = ''
  } catch (err) {
    $('#fallback').hidden = !!file
    $('#error').textContent =
      err.name === 'TypeError' || err.name === 'TimeoutError'
        ? 'Không kết nối được Chess.com. Giữ tên tài khoản và chọn Nhập PGN.'
        : err.message
  } finally {
    busy = false
    $('#play').disabled = false
    $('#upload').disabled = $('.field button').disabled = $('#username').disabled = false
    render()
  }
}
function setup() {
  for (const [id, value] of [
    ['modes', +anti],
    ['sides', side],
  ]) {
    Array.from($('#' + id).children).forEach((b, i) => {
      b.classList.toggle('selected', value === i)
      b.setAttribute('aria-pressed', value === i)
      b.onclick = () => {
        if (id === 'modes') anti = !!i
        else side = i
        setup()
      }
    })
  }
  me = side === 1 ? 'b' : 'w'
  flip = me === 'b'
  render()
}
function draw() {
  const moves = selected ? g.moves({ square: selected, verbose: true }) : [],
    prev = g.history({ verbose: true }).at(-1)
  const squares = g.board().flat()
  board.innerHTML = Array.from({ length: 64 }, (_, j) => {
    const i = flip ? 63 - j : j,
      c = i % 8,
      r = i >> 3,
      s = 'abcdefgh'[c] + (8 - r),
      piece = squares[i]
    return `<div data-s="${s}" class="square ${(r + c) % 2 ? 'dark' : ''} ${s === selected ? 'sel' : ''} ${moves.some((m) => m.to === s) ? 'legal' : ''} ${prev && (prev.from === s || prev.to === s) ? 'last' : ''} ${piece?.type === 'k' && piece.color === g.turn() && g.inCheck() ? 'check' : ''}">${j % 8 === 0 ? '<i>' + s[1] + '</i>' : ''}${j >= 56 ? '<i class="file">' + s[0] + '</i>' : ''}${piece ? '<img draggable="false" src="./pieces/' + piece.color + piece.type.toUpperCase() + '.svg" alt="' + s + '">' : ''}</div>`
  }).join('')
}
function render() {
  const opponent = `<span class="avatar">${icon('bot')}</span>${p.name}<small>${p.rating}</small><span class="tag">${mode()}</span>`
  const self = `<span class="avatar me">${icon('user-round')}</span>Bạn <small>Quân ${me === 'w' ? 'trắng' : 'đen'}</small>`
  const swap = flip !== (me === 'b')
  $('#top').innerHTML =
    (swap ? self : opponent) +
    '<button id="chart" title="Thống kê luyện tập">' +
    icon('chart-no-axes-column') +
    '</button>'
  $('#bottom').innerHTML =
    (swap ? opponent : self) +
    '<button id="flip" title="Xoay bàn cờ">' +
    icon('arrow-down-up') +
    '</button>'
  $('#flip').onclick = () => {
    flip = !flip
    render()
  }
  $('#chart').onclick = stats
  $('#setup').hidden = active
  $('#live').hidden = !active
  draw()
  if (active) {
    const h = g.history()
    $('#live').innerHTML =
      `<h1>${ended || error || (thinking ? 'Bot đang suy nghĩ…' : g.inCheck() ? 'Bạn đang bị chiếu' : 'Đến lượt bạn')}</h1><p>${mode()} · ${p.name} · ${p.games.length} ván</p><div class="moves">${h.length ? h.map((s, i) => (i % 2 ? '' : '<div class="row"><small>' + (i / 2 + 1) + '.</small><b>' + s + '</b><b>' + (h[i + 1] || '') + '</b></div>')).join('') : '<p>Chưa có nước đi</p>'}</div><small>${last || 'Các nước đi sẽ được ghi lại ở đây.'}</small>${ended ? '<button class="primary" id="again">Ván mới</button>' : `<button class="secondary" id="undo" ${thinking || h.length < base + 2 ? 'disabled' : ''}>${icon('undo-2')} Đi lại</button><button class="secondary" id="flag">${icon('flag')} Đầu hàng</button>${error ? '<button class="primary" id="retry">Thử lại</button>' : ''}`}`
    $('.moves').scrollTop = $('.moves').scrollHeight
    if (ended) {
      $('#again').onclick = reset
      if (review) {
        const r = review
        $('#again').insertAdjacentHTML(
          'beforebegin',
          '<div class="reflection"><b>Nhìn lại nước ' +
            (Math.floor(r.prefix.length / 2) + 1) +
            (me === 'b' ? '… ' : '. ') +
            r.played +
            '</b><small>' +
            r.note +
            '</small><small id="suggestion">' +
            r.hint +
            '</small><button class="secondary" id="repeat">Thử lại từ thế này</button></div>',
        )
        $('#repeat').onclick = () => practice(r.prefix)
      }
    } else {
      $('#undo').onclick = () => {
        g.undo()
        g.undo()
        last = selected = error = ''
        render()
      }
      $('#flag').onclick = confirmEnd
      if (error) $('#retry').onclick = bot
    }
  }
  icons()
}
const historyList = () =>
  JSON.parse(localStorage.getItem('echo-history') || '[]')
function practice(prefix) {
  version++
  g.reset()
  prefix.forEach((s) => g.move(s))
  base = prefix.length
  active = true
  ended = error = selected = ''
  review = null
  flip = me === 'b'
  last =
    'Trước khi đi, hãy tìm mối đe dọa của đối phương và so sánh hai nước đáp trả.'
  render()
  board.scrollIntoView({ block: 'center' })
}
function reflect(h) {
  const indices = h
    .map((_, i) => i)
    .filter((i) => i >= base && i % 2 === (me === 'w' ? 0 : 1))
  if (!indices.length) return null
  const known = (i) => p.book['self' + h.slice(0, i).join(' ')]
  const i = base
    ? indices[0]
    : (indices.find((i) => known(i) && !known(i)[h[i]]) ??
      indices.find((i) => i >= 2) ??
      indices[0])
  const prefix = h.slice(0, i),
    played = h[i]
  const common = Object.entries(known(i) || {}).sort(
    (a, b) => b[1].n - a[1].n,
  )[0]
  const note = common
    ? 'Trong mẫu, ' +
      p.name +
      ' thường đi ' +
      common[0] +
      ' ở đây (' +
      common[1].n +
      ' lần).'
    : 'Không có nước để so sánh trong dữ liệu khai cuộc.'
  const state = new Chess()
  prefix.forEach((s) => state.move(s))
  const r = { prefix, played, note, hint: 'Stockfish đang xem lại thế cờ…' }
  search(state, p, anti, true)
    .then((m) => {
      r.hint =
        m.san === played
          ? 'Stockfish cũng chọn ' +
            played +
            '. Hãy dự đoán nước đáp trả tiếp theo.'
          : 'Stockfish gợi ý ' + m.san + '. Hãy thử so sánh với ' + played + '.'
    })
    .catch(() => {
      r.hint = 'Chưa lấy được gợi ý từ Stockfish.'
    })
    .finally(() => {
      if (review === r && $('#suggestion'))
        $('#suggestion').textContent = r.hint
    })
  return r
}
function finish(result) {
  version++
  thinking = false
  ended = result
  selected = error = ''
  review = reflect(g.history())
  const entry = {
    result,
    name: p.name,
    mode: mode(),
    time: Date.now() / 1000,
    h: g.history(),
    me,
  }
  localStorage.setItem(
    'echo-history',
    JSON.stringify([entry, ...historyList()].slice(0, 60)),
  )
  render()
}
$('#history').onclick = () => {
  const list = historyList()
  dialog(
    '<h2>Lịch sử luyện tập</h2>' +
      (list.length
        ? list
            .map(
              (a) =>
                `<details><summary class="row"><span>${a.name} · ${a.mode}<small>${date(a.time)} · ${a.me === 'w' ? 'Trắng' : 'Đen'}</small></span>${a.result}</summary><p>${a.h.map((s, i) => (i % 2 ? s : i / 2 + 1 + '. ' + s)).join(' ') || 'Chưa đi nước nào'}</p></details>`,
            )
            .join('')
        : '<p>Chưa có ván nào kết thúc.</p>'),
  )
}
function confirmEnd() {
  dialog(
    '<h2>Đầu hàng ván này?</h2><button class="primary" id="yes">Đầu hàng</button><button class="secondary" id="no">Tiếp tục chơi</button>',
  )
  $('#yes').onclick = () => {
    modal.close()
    if (!ended) finish('Bạn đã đầu hàng')
  }
  $('#no').onclick = () => modal.close()
}
function reset() {
  g.reset()
  review = null
  base = 0
  active = false
  ended = error = selected = last = ''
  setup()
}
$('#home').onclick = () => {
  if (ended) reset()
  else if (active) board.scrollIntoView({ block: 'center' })
  else $('#username').focus()
}
function move(m) {
  g.move(m)
  audio()
  selected = ''
  if (g.isGameOver())
    finish(
      g.isCheckmate()
        ? g.turn() === me
          ? 'Bot thắng'
          : 'Bạn thắng'
        : 'Hòa cờ',
    )
  else if (g.turn() !== me) bot()
  else render()
}
async function bot() {
  const id = ++version
  thinking = true
  error = ''
  render()
  try {
    const [choice] = await Promise.all([
      search(g, p, anti),
      new Promise((r) => setTimeout(r, 480)),
    ])
    if (id !== version) return
    thinking = false
    last = explain(p, anti, choice)
    move(choice.m)
  } catch (e) {
    if (id === version) {
      thinking = false
      error = 'Bot chưa phản hồi'
      console.error(e)
      render()
    }
  }
}
function start() {
  if (busy) return
  if ($('#username').value.trim()) {
    $('form').requestSubmit()
    return
  }
  active = true
  me = side === 2 ? (Math.random() < 0.5 ? 'b' : 'w') : me
  flip = me === 'b'
  if (me === 'b') bot()
  else render()
}
$('#play').onclick = start
function choose(s) {
  if (!s || thinking || ended || busy || error) return
  if (!active) {
    if (!g.get(s)) return
    start()
    if (!active || thinking) return
  }
  if (g.get(s)?.color === me) {
    selected = selected === s ? '' : s
    draw()
    return
  }
  if (!selected) return
  const moves = g
    .moves({ square: selected, verbose: true })
    .filter((m) => m.to === s)
  if (moves.length > 1) {
    dialog(
      '<h2>Phong cấp</h2>' +
        moves
          .map(
            (m) =>
              '<button class="secondary" id="prom' +
              m.promotion +
              '">' +
              { q: 'Hậu', r: 'Xe', n: 'Mã', b: 'Tượng' }[m.promotion] +
              '</button>',
          )
          .join(''),
    )
    moves.forEach(
      (m) =>
        ($('#prom' + m.promotion).onclick = () => {
          modal.close()
          move(m)
        }),
    )
  } else if (moves.length) move(moves[0])
  else {
    selected = ''
    draw()
  }
}
let drag
board.onpointerdown = (e) => {
  if (e.button !== 0) return
  const s = e.target.closest('.square')?.dataset.s
  choose(s)
  if (selected === s && s) {
    drag = {
      s,
      x: e.clientX,
      y: e.clientY,
      img: board.querySelector('[data-s="' + s + '"] img'),
    }
    board.setPointerCapture(e.pointerId)
  }
}
board.onpointermove = (e) => {
  if (drag?.img) {
    drag.img.style.zIndex = 2
    drag.img.style.transform =
      'translate(' + (e.clientX - drag.x) + 'px,' + (e.clientY - drag.y) + 'px)'
  }
}
board.onpointerup = (e) => {
  if (!drag) return
  const s = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square')
    ?.dataset.s
  if (s && s !== drag.s) choose(s)
  drag = null
  draw()
}
board.onpointercancel = () => {
  drag = null
  draw()
}
profile()
setup()
$('#loading').remove()
$('#setup').inert = false
