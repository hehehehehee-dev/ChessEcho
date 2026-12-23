import { Chess } from 'chess.js'
import { search, lesson } from './model'
import { explain } from './learning.js'
import { analyze, importPgn } from './profile.mjs'
import {
  createIcons,
  Upload,
  BookOpen,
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
      Upload,
      BookOpen,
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
      reject(Error('Could not start the analysis worker.'))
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
const mode = () => (anti ? 'Counter' : 'Mirror')
const date = (time) => new Date(time * 1000).toLocaleDateString('en-US')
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
  $('#sound').setAttribute('aria-pressed', String(sound))
  $('#sound').title = sound ? 'Mute sound' : 'Enable sound'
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
    `<h2>How to practice</h2><p>Try the Hikaru demo or enter your Chess.com username and press Enter. To train from a file, enter your username and select <b>Import PGN</b>. The file stays on your device.</p><p><b>Mirror</b> favors your usual moves. <b>Counter</b> explores less familiar replies and positions where you have lost material.</p><p>Click a piece and its destination, drag it, or focus the board and use the arrow keys and Enter. Opening drills start from a past loss. After a game, replay a decision with a Stockfish suggestion.</p><p>Both bots use the profile rating to set search depth and randomness. Their strength is approximate. Practice history stays in this browser.</p><small>Stockfish.js 19 Lite · <a href="./Copying.txt">GPLv3</a> · <a href="https://github.com/nmrugg/stockfish.js">Source</a><br>Cburnett pieces via Lichess · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></small>`,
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
      icon('book-open') +
      '<span><b>Opening drill</b><small>' +
      task.text +
      '</small></span>' +
      icon('chevron-right')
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
    `<span class="avatar initial">${p.name[0].toUpperCase()}</span><span><b>${p.name} ${demo ? '<span class="demo">Demo</span>' : ''}</b><small>${p.rating} ${p.type} · ${p.games.length} ${p.games.length === 1 ? 'game' : 'games'} analyzed</small></span>${icon('chevron-right')}`
  icons()
}
function stats() {
  const weak = p.weakness
  const note = weak
    ? `With ${weak[0]}, ${p.name} lost ${weak[1].loss} of ${weak[1].n} games. The overall loss rate was ${Math.round(p.lossRate * 100)}%.`
    : 'No opening with four or more games has a loss rate above the overall average.'
  const rows = (map) =>
    Object.entries(map)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 4)
      .map(
        ([s, v]) =>
          `<div class="row"><b>${s}</b><small>${v.n} games · losses ${v.loss}</small></div>`,
      )
      .join('') || '<small>No games yet</small>'
  dialog(
    `<h2>${p.name}</h2><p>${p.rating} ${p.type} · Latest game ${p.end ? date(p.end) : 'date unknown'}<br>${p.games.length} games · ${p.games.filter((g) => g.result === 1).length} wins · ${p.games.filter((g) => !g.result).length} losses</p><label>Practice focus</label><p>${note}</p><label>Openings as White</label>${rows(p.first)}<label>Replies as Black</label>${rows(p.replies)}<p>A loss does not mean the opening was a mistake. Short material losses can also be intentional sacrifices.</p>`,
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
    $('#error').textContent =
      'Enter your username as it appears in the PGN first.'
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
    return ($('#error').textContent = 'Enter a valid Chess.com username.')
  busy = true
  $('#play').disabled = true
  $('#upload').disabled =
    $('.field button').disabled =
    $('#username').disabled =
      true
  $('#fallback').hidden = true
  $('#error').textContent = 'Loading games…'
  try {
    if (file?.size > 12000000)
      throw Error('Choose a PGN file smaller than 12 MB.')
    const user = id.toLowerCase()
    const data = file
      ? importPgn(await file.text(), user)
      : import.meta.env.DEV
        ? await (await fetch('/api/player/' + user)).json()
        : await analyze(user)
    if (data.error) throw Error(data.error)
    $('#error').textContent = 'Learning from ' + data.length + ' games…'
    p = await learn(data)
    demo = false
    profile()
    $('#username').value = ''
    $('#error').textContent = ''
  } catch (err) {
    $('#fallback').hidden = !!file
    $('#error').textContent =
      err.name === 'TypeError' || err.name === 'TimeoutError'
        ? 'Could not reach Chess.com. Keep the username and choose Import PGN.'
        : err.message
  } finally {
    busy = false
    $('#play').disabled = false
    $('#upload').disabled =
      $('.field button').disabled =
      $('#username').disabled =
        false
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
  const opponent = `<span class="avatar botface">${icon('bot')}</span><b>${p.name}</b><small>${p.rating}</small><span class="tag">${mode()}</span>`
  const self = `<span class="avatar me">${icon('user-round')}</span>You <small>${!active && side === 2 ? 'Random' : me === 'w' ? 'White' : 'Black'}</small>`
  const swap = flip !== (me === 'b')
  $('#top').innerHTML =
    (swap ? self : opponent) +
    '<button id="chart" title="Profile analysis">' +
    icon('chart-no-axes-column') +
    '</button>'
  $('#bottom').innerHTML =
    (swap ? opponent : self) +
    '<button id="flip" title="Flip board">' +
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
  if (document.activeElement === board) markCursor()
  if (active) {
    const h = g.history()
    $('#live').innerHTML =
      `<h1>${ended || error || (thinking ? 'Bot is thinking…' : g.inCheck() ? 'You are in check' : 'Your move')}</h1><p>${mode()} · ${p.name} · ${p.games.length} ${p.games.length === 1 ? 'game' : 'games'}</p><div class="moves" aria-label="Move list">${h.length ? h.map((s, i) => (i % 2 ? '' : '<div class="row"><small>' + (i / 2 + 1) + '.</small><b>' + s + '</b><b>' + (h[i + 1] || '') + '</b></div>')).join('') : '<p>No moves yet</p>'}</div><small role="status">${last || 'Select a piece to see its legal moves.'}</small>${ended ? '<button class="primary" id="again">New game</button>' : `<button class="secondary" id="undo" ${thinking || h.length < base + 2 ? 'disabled' : ''}>${icon('undo-2')} Take back</button><button class="secondary" id="flag">${icon('flag')} Resign</button>${error ? '<button class="primary" id="retry">Retry</button>' : ''}`}`
    $('.moves').scrollTop = $('.moves').scrollHeight
    if (ended) {
      $('#again').onclick = reset
      if (review) {
        const r = review
        $('#again').insertAdjacentHTML(
          'beforebegin',
          '<div class="reflection"><b>Review move ' +
            (Math.floor(r.prefix.length / 2) + 1) +
            (me === 'b' ? '… ' : '. ') +
            r.played +
            '</b><small>' +
            r.note +
            '</small><small id="suggestion">' +
            r.hint +
            '</small><button class="secondary" id="repeat">Retry this position</button></div>',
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
  last = 'Identify the threat and compare two possible replies.'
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
    ? `${p.name} played ${common[0]} here ${common[1].n} ${common[1].n === 1 ? 'time' : 'times'} in the sample.`
    : 'No matching opening sequence in this profile.'
  const state = new Chess()
  prefix.forEach((s) => state.move(s))
  const r = {
    prefix,
    played,
    note,
    hint: 'Stockfish is reviewing the position…',
  }
  search(state, p, anti, true)
    .then((m) => {
      r.hint =
        m.san === played
          ? 'Stockfish also chose ' + played + '. Can you predict the reply?'
          : 'Stockfish suggests ' +
            m.san +
            '. Compare that with ' +
            played +
            '.'
    })
    .catch(() => {
      r.hint = 'Stockfish could not review this move.'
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
  const oldLabels = {
    'Khắc chế': 'Counter',
    'Bản sao': 'Mirror',
    'Bạn đã đầu hàng': 'You resigned',
    'Bạn thắng': 'You won',
    'Bot thắng': 'Bot won',
    'Hòa cờ': 'Draw',
  }
  const list = historyList().map((a) => ({
    ...a,
    mode: oldLabels[a.mode] || a.mode,
    result: oldLabels[a.result] || a.result,
  }))
  dialog(
    '<h2>Practice history</h2>' +
      (list.length
        ? list
            .map(
              (a) =>
                `<details><summary class="row"><span>${a.name} · ${a.mode}<small>${date(a.time)} · ${a.me === 'w' ? 'White' : 'Black'}</small></span>${a.result}</summary><p>${a.h.map((s, i) => (i % 2 ? s : i / 2 + 1 + '. ' + s)).join(' ') || 'No moves played'}</p></details>`,
            )
            .join('')
        : '<p>Your completed games will appear here.</p>'),
  )
}
function confirmEnd() {
  dialog(
    '<h2>Resign this game?</h2><button class="primary" id="yes">Resign</button><button class="secondary" id="no">Keep playing</button>',
  )
  $('#yes').onclick = () => {
    modal.close()
    if (!ended) finish('You resigned')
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
  if (matchMedia('(max-width:900px)').matches) window.scrollTo(0, 0)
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
    finish(g.isCheckmate() ? (g.turn() === me ? 'Bot won' : 'You won') : 'Draw')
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
      error = 'Bot unavailable'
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
  if (matchMedia('(max-width:900px)').matches)
    board.scrollIntoView({ block: 'center' })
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
      '<h2>Promote pawn</h2>' +
        moves
          .map(
            (m) =>
              '<button class="secondary" id="prom' +
              m.promotion +
              '">' +
              { q: 'Queen', r: 'Rook', n: 'Knight', b: 'Bishop' }[m.promotion] +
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
var cursor = 52
function markCursor() {
  const square = board.children[cursor]
  if (!square) return
  board.querySelector('.cursor')?.classList.remove('cursor')
  square.classList.add('cursor')
  const piece = g.get(square.dataset.s)
  const names = {
    p: 'pawn',
    n: 'knight',
    k: 'king',
    q: 'queen',
    r: 'rook',
    b: 'bishop',
  }
  board.setAttribute(
    'aria-label',
    square.dataset.s +
      ' ' +
      (piece
        ? (piece.color === 'w' ? 'White ' : 'Black ') + names[piece.type]
        : 'empty') +
      (selected ? ' · Selected ' + selected : ''),
  )
}
board.onfocus = markCursor
board.onkeydown = (e) => {
  const delta = { ArrowDown: 8, ArrowUp: -8, ArrowLeft: -1, ArrowRight: 1 }[
    e.key
  ]
  if (delta) cursor = Math.max(0, Math.min(63, cursor + delta))
  else if (['Enter', ' '].includes(e.key))
    choose(board.children[cursor].dataset.s)
  else if (e.key === 'Escape') {
    selected = ''
    draw()
  } else return
  e.preventDefault()
  markCursor()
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
