import { Chess } from 'chess.js'

// FEN without clocks. Keep castling and legal en passant rights.
const key = (fen) => fen.split(' ', 4).join(' ')
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
function gain(m) {
  return (value[m.captured] || 0) + (m.promotion ? value[m.promotion] - 1 : 0)
}
function tags(m, prev) {
  const pos = m.before.split(' ')[0]
  const phase =
    (pos.match(/[qrnbQRNB]/g) || []).length <= 5
      ? 'end'
      : +m.before.split(' ')[5] <= 10
        ? 'opening'
        : 'middle'
  const action = m.san.startsWith('O')
    ? 'castle'
    : m.captured
      ? prev?.to === m.to
        ? 'recapture'
        : 'capture'
      : m.piece === 'p'
        ? 'push'
        : 'quiet'
  const check = /[+#]/.test(m.san)
  const dest = m.to
  const context = prev?.san.includes('+')
    ? 'inCheck'
    : prev?.captured
      ? 'afterTake'
      : 'normal'
  const group = phase + m.color
  return [
    group,
    group + ':' + action,
    group + ':' + m.piece,
    group + ':' + context + action,
    group + ':' + m.piece + dest,
    group + ':' + (check ? 'check' : 'noCheck'),
    group +
      ':' +
      (dest[0] < 'd' ? 'queenSide' : dest[0] > 'e' ? 'kingSide' : 'center'),
  ]
}
function add(map, k, loss, risk, weight = 1) {
  const v = (map[k] ??= { n: 0, loss: 0, trials: 0, drops: 0, w: 0 })
  v.n++
  v.w += weight
  v.loss += Number(loss)
  if (risk != null) {
    v.trials++
    v.drops += Number(risk)
  }
}
export function train(games) {
  const positions = {},
    style = { self: {}, opp: {} },
    valid = []
  for (const game of games) {
    const g = new Chess(),
      moves = []
    try {
      for (const san of game.moves) moves.push(g.move(san, { strict: true }))
    } catch {
      continue
    }
    valid.push(game)
    const weight =
      (game.type === games[0].type ? 1 : 0.55) * 2 ** (-valid.length / 100)
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i],
        who = (m.color === 'w') === game.white ? 'self' : 'opp'
      // Measure from just before the player's reply through their next recapture.
      const risk =
        who === 'opp' && moves[i + 3]
          ? gain(moves[i + 2]) - gain(moves[i + 1]) - gain(moves[i + 3]) >= 2
          : null
      const pos = (positions[who + key(m.before)] ??= {})
      add(pos, m.san, game.result === 0, risk, weight)
      for (const k of tags(m, moves[i - 1]))
        add(style[who], k, game.result === 0, risk, weight)
    }
  }
  if (!valid.length) throw Error('Không đọc được nước đi trong mẫu.')
  return { positions, style, valid }
}
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0)
export function rank(profile, g, anti, lines, random = Math.random) {
  const history = g.history({ verbose: true }),
    who = anti ? 'opp' : 'self'
  const seen = profile.positions[who + key(g.fen())] || {}
  const total = sum(Object.values(seen), (x) => x.n)
  const style = profile.style[who],
    other = profile.style[anti ? 'self' : 'opp']
  const legal = g.moves({ verbose: true })
  const level = Math.min(1, Math.max(0, (profile.rating - 600) / 2000))
  const noise = 9 + 105 * (1 - level) ** 2
  const available = lines
    .map((l) => ({ ...l, m: legal.find((x) => x.lan === l.uci) }))
    .filter((x) => x.m && Number.isFinite(x.score))
  const best = Math.max(...available.map((l) => l.score))
  const cap = best > 19000 ? 0 : Math.round(45 + 180 * (1 - level) ** 2)
  return available
    .filter((l) => best - l.score <= cap)
    .map(({ m, score }) => {
      const v = seen[m.san],
        n = v?.n || 0
      const [group, ...features] = tags(m, history.at(-1))
      const base = style[group]
      // Opponent sample as a control for ubiquitous moves, matching phase and color.
      const control = other[group]
      const baseline = ((base?.drops || 0) + 1) / ((base?.trials || 0) + 20)
      let taste = 0,
        pressure = 0,
        example
      for (const f of features) {
        const a = style[f],
          b = other[f]
        const expected = ((b?.w || 0) + 1) / ((control?.w || 0) + 12)
        const relative =
          ((a?.w || 0) + 12 * expected) / ((base?.w || 0) + 12) / expected
        taste += Math.max(-1, Math.min(1, Math.log(relative)))
        if (a?.trials >= 6 && a.drops >= 2) {
          const signal = (a.drops - a.trials * baseline) / (a.trials + 18)
          if (signal > pressure) {
            pressure = signal
            example = { ...a, tag: f.split(':')[1] }
          }
        }
      }
      const risk =
        v?.trials >= 3 ? (v.drops - v.trials * baseline) / (v.trials + 5) : 0
      const losses = n >= 4 ? (v.loss - profile.lossRate * n) / (n + 10) : 0
      const novel = total ? Math.log((total + 1) / (n + 1)) : 0
      const mirror = Math.log1p((v?.w || 0) * 3) * 38 + 7 * taste
      const counter = 24 * novel + 100 * losses + 210 * risk + 135 * pressure
      const bonus = Math.min(145, anti ? counter : mirror)
      const jitter =
        -noise *
        Math.log(-Math.log(Math.max(1e-9, Math.min(0.999999, random()))))
      const reply = profile.positions['self' + key(m.after)] || {}
      const habit = Object.entries(reply).sort((a, b) => b[1].w - a[1].w)[0]
      return {
        m,
        n,
        total,
        score,
        gap: best - score,
        risk,
        pressure,
        example,
        habit,
        v,
        bonus,
        value: score + bonus + jitter,
      }
    })
    .sort((a, b) => b.value - a.value)
}
export function explain(p, anti, o) {
  const { m, n, total, v, habit, example, pressure } = o
  const start = m.san + ' · '
  if (!anti)
    return (
      start +
      (total
        ? p.name +
          ' đã chọn nước này ' +
          n +
          '/' +
          total +
          ' lần ở cùng thế cờ.'
        : 'Thế mới trong mẫu. Bot dựa vào xu hướng chơi theo màu quân, giai đoạn và nước vừa đi.')
    )
  let note = total
    ? 'Bạn từng gặp nước này ' + n + '/' + total + ' lần ở thế này.'
    : 'Chưa có thế này trong mẫu.'
  if (v?.drops && o.risk > 0)
    note +=
      ' Sau đó, bạn từng mất ròng ít nhất 2 điểm quân trong 3 lượt đơn ở ' +
      v.drops +
      '/' +
      v.trials +
      ' lần.'
  else if (pressure > 0.015) {
    const names = {
      castle: 'nhập thành',
      recapture: 'bắt lại quân',
      capture: 'bắt quân',
      push: 'đẩy tốt',
      quiet: 'đi quân không bắt',
      check: 'chiếu',
      queenSide: 'đi sang cánh hậu',
      kingSide: 'đi sang cánh vua',
      center: 'đi vào cột d hoặc e',
      p: 'đi tốt',
      r: 'đi xe',
      n: 'đi mã',
      q: 'đi hậu',
      b: 'đi tượng',
      k: 'đi vua',
    }
    if (names[example.tag])
      note +=
        ' Khi đối phương ' +
        names[example.tag] +
        ' ở giai đoạn này, bạn từng mất ròng ít nhất 2 điểm quân trong 3 lượt đơn ở ' +
        example.drops +
        '/' +
        example.trials +
        ' lần.'
    else note += ' Hãy kiểm tra nguy cơ mất quân trong vài nước tới.'
  } else if (habit && habit[1].n >= 2)
    note +=
      ' Nước đáp quen thuộc là ' +
      habit[0] +
      ' (' +
      habit[1].n +
      ' lần). Có lựa chọn nào khác?'
  else note += ' Hãy kiểm tra các nước chiếu và bắt quân trước khi đáp.'
  return start + note
}
