const features = (s) => [
  s.includes('x') ? 'take' : 'quiet',
  /[+#]/.test(s) ? 'check' : 'normal',
  s.startsWith('O') ? 'castle' : /^[A-Z]/.test(s) ? s[0] : 'pawn',
  s.match(/[a-h][1-8]/g)?.at(-1)?.[0] || '-',
]
function add(map, key, result) {
  const v = (map[key] ??= { n: 0, loss: 0 })
  v.n++
  v.loss += Number(result === 0)
}
export function model(games) {
  const book = {},
    patterns = {},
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
        ? 'Trắng · 1. ' + moves[0] + ' ' + moves[1]
        : 'Đen · 1. ' + moves[0],
      result,
    )
    moves.forEach((s, i) => {
      const who = white === (i % 2 === 0) ? 'self' : 'opp'
      if (i < 26)
        add((book[who + moves.slice(0, i).join(' ')] ??= {}), s, result)
      for (const f of features(s))
        add((patterns[who + Math.min(2, Math.floor(i / 24))] ??= {}), f, result)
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
    patterns,
    first,
    replies,
    lossRate,
    weakness,
  }
}
export function pick(profile, g, anti, lines) {
  const h = g.history(),
    who = anti ? 'opp' : 'self',
    known = profile.book[who + h.join(' ')] || {}
  const patterns =
    profile.patterns[who + Math.min(2, Math.floor(h.length / 24))] || {}
  const legal = g.moves({ verbose: true })
  const level = Math.min(1, Math.max(0, (profile.rating - 600) / 2000))
  const noise = 10 + 140 * (1 - level) ** 2
  const options = lines
    .map(({ uci, score }) => {
      const m = legal.find((x) => x.lan === uci)
      if (!m) return null
      const v = known[m.san],
        n = v?.n || 0
      const style = features(m.san).reduce((t, f) => {
        const { n = 0, loss = 0 } = patterns[f] || {}
        return (
          t +
          (anti
            ? ((loss - profile.lossRate * n) / (n + 12)) * 65 -
              Math.log(n + 1) * 2
            : Math.log(n + 1) * 3)
        )
      }, 0)
      const risk = ((v?.loss || 0) - profile.lossRate * n) / (n + 3)
      const bias = anti
        ? -Math.log(1 + n) * 21 + risk * 190
        : Math.log(1 + n) * 32
      return {
        m,
        n,
        value:
          score +
          (style + bias) * (1 + noise / 50) -
          noise * Math.log(-Math.log(Math.random())),
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.value - a.value)
  return options[0]
}
