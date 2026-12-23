import { train, rank } from './learning.js'
function add(map, key, result) {
  const v = (map[key] ??= { n: 0, loss: 0 })
  v.n++
  v.loss += Number(result === 0)
}
export function model(games) {
  const { positions, style, valid } = train(games)
  games = valid
  const book = {},
    first = {},
    replies = {},
    faced = {}
  for (const { moves, white, result } of games) {
    add(
      white ? first : replies,
      white ? moves[0] : moves[0] + ' ' + moves[1],
      result,
    )
    add(
      faced,
      white
        ? 'White · 1. ' + moves[0] + ' ' + moves[1]
        : 'Black · 1. ' + moves[0],
      result,
    )
    moves.forEach((s, i) => {
      const who = white === (i % 2 === 0) ? 'self' : 'opp'
      if (i < 26)
        add((book[who + moves.slice(0, i).join(' ')] ??= {}), s, result)
    })
  }
  const lossRate = games.filter((a) => !a.result).length / games.length
  const weakness = Object.entries(faced)
    .filter(([, v]) => v.n >= 4 && v.loss / v.n > lossRate)
    .sort(
      ([, a], [, b]) =>
        (b.loss + 5 * lossRate) / (b.n + 5) -
        (a.loss + 5 * lossRate) / (a.n + 5),
    )[0]
  return {
    ...games[0],
    games,
    book,
    positions,
    style,
    first,
    replies,
    lossRate,
    weakness,
  }
}
export function pick(profile, g, anti, lines) {
  return rank(profile, g, anti, lines)[0]
}
export function lesson(p) {
  const group = p.weakness?.[0]
  const candidates = p.games.filter(
    (a) =>
      !group ||
      group ===
        (a.white
          ? 'White · 1. ' + a.moves[0] + ' ' + a.moves[1]
          : 'Black · 1. ' + a.moves[0]),
  )
  const game = candidates.find((a) => a.result === 0)
  if (!game) return null
  const prefix = game.moves.slice(0, game.white ? 2 : 1)
  return {
    prefix,
    me: game.white ? 'w' : 'b',
    text: group
      ? group +
        ' · Lost ' +
        p.weakness[1].loss +
        '/' +
        p.weakness[1].n +
        ' games'
      : (game.white ? 'White' : 'Black') +
        ' · 1. ' +
        prefix.join(' ') +
        ' · From a past loss',
  }
}
export function search(g, profile, anti, review = false) {
  const worker = new Worker(
    import.meta.env.BASE_URL + 'stockfish-19-lite-single.js',
  )
  const result = new Promise((resolve, reject) => {
    const lines = new Map()
    const initial = g.fen()
    const timer = setTimeout(() => finish(null), 15000)
    function finish(move) {
      clearTimeout(timer)
      worker.terminate()
      move ? resolve(move) : reject(Error('Could not load Stockfish.'))
    }
    worker.onerror = () => finish(null)
    worker.onmessage = ({ data }) => {
      const match = data.match(
        /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/,
      )
      if (match)
        lines.set(match[1], {
          depth: Number(data.match(/depth (\d+)/)?.[1] || 0),
          uci: match[4],
          score:
            match[2] === 'mate'
              ? Math.sign(+match[3]) * 20000 - match[3]
              : +match[3],
        })
      if (data.startsWith('bestmove')) {
        const rows = [...lines.values()].filter(
          (l) => l.depth === lines.get('1')?.depth,
        )
        if (!rows.length) rows.push({ uci: data.split(' ')[1], score: 0 })
        if (g.fen() !== initial) return finish(null)
        finish(
          review
            ? g
                .moves({ verbose: true })
                .find((m) => m.lan === data.split(' ')[1])
            : pick(profile, g, anti, rows),
        )
      }
    }
    const depth = review
      ? 13
      : Math.max(3, Math.min(12, Math.round(profile.rating / 260)))
    for (const cmd of [
      'uci',
      'setoption name MultiPV value ' + (review ? 1 : 8),
      'position startpos moves ' +
        g
          .history({ verbose: true })
          .map((m) => m.lan)
          .join(' '),
      'go depth ' + depth + ' movetime 1400',
    ])
      worker.postMessage(cmd)
  })
  return result
}
