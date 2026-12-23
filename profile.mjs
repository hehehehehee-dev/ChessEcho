const base = 'https://api.chess.com/pub/player/'
const cache = new Map()
async function read(path) {
  const r = await fetch(base + path, {
    signal: AbortSignal.timeout(20000),
    credentials: 'omit',
  })
  if (!r.ok)
    throw Error(
      r.status === 404
        ? 'Player not found.'
        : 'Chess.com is unavailable (' + r.status + '). Try importing a PGN.',
    )
  return r.json()
}
function validate(id) {
  if (!/^[a-z0-9_-]{1,40}$/.test(id))
    throw Error('Enter your Chess.com username first.')
}
function parse(pgn, id, meta) {
  const tags = Object.fromEntries(
    [...pgn.matchAll(/^\[(\w+)\s+"([^"]*)"\]/gm)].map((m) => [m[1], m[2]]),
  )
  const white = tags.White?.toLowerCase() === id
  if (!white && tags.Black?.toLowerCase() !== id) return
  if (tags.SetUp === '1' || !['1-0', '0-1', '1/2-1/2'].includes(tags.Result))
    return
  const rating = Number(tags[white ? 'WhiteElo' : 'BlackElo'])
  if (!Number.isInteger(rating) || rating < 1 || rating > 5000) return
  const text = pgn
    .replace(/^\[.*$/gm, ' ')
    .replace(/\{[^}]*\}|;[^\n]*|\$\d+|[!?]/g, ' ')
  let line = text
  for (let i = 0; i < 12 && line.includes('('); i++)
    line = line.replace(/\([^()]*\)/g, ' ')
  const moves = line
    .replace(/\d+\.+|1-0|0-1|1\/2-1\/2|\*/g, ' ')
    .trim()
    .split(/\s+/)
  if (
    moves.length < 6 ||
    moves.length > 1000 ||
    moves.some((m) => !/^[a-h1-8KQRBNOx=+#-]{2,10}$/.test(m))
  )
    return
  const result =
    tags.Result === '1/2-1/2' ? 0.5 : Number((tags.Result === '1-0') === white)
  const end =
    meta?.end_time ||
    Date.parse(
      (tags.UTCDate || tags.Date || '').replaceAll('.', '-') +
        'T' +
        (tags.UTCTime || '00:00:00') +
        'Z',
    ) / 1000 ||
    0
  return {
    moves,
    white,
    name: white ? tags.White : tags.Black,
    rating,
    type: meta?.time_class || 'PGN',
    end,
    result,
  }
}
function latest(games) {
  if (!games.length)
    throw Error(
      'No standard games with a result and rating found for this username.',
    )
  return games.sort((a, b) => b.end - a.end).slice(0, 100)
}
export function importPgn(text, id) {
  validate(id)
  return latest(
    text
      .trim()
      .split(/(?=^\[Event\s)/m)
      .filter(Boolean)
      .map((s) => parse(s, id))
      .filter(Boolean),
  )
}
export async function analyze(id) {
  validate(id)
  const saved = cache.get(id)
  if (saved && Date.now() - saved.time < 900000) return saved.data
  const { archives } = await read(id + '/games/archives')
  const games = []
  for (const url of archives.slice(-8).reverse()) {
    const date = url.match(/\d{4}\/\d{2}$/)?.[0]
    if (!date) continue
    const data = await read(id + '/games/' + date)
    for (const g of data.games.reverse()) {
      if (
        g.rules !== 'chess' ||
        !g.rated ||
        !g.pgn ||
        !['rapid', 'blitz', 'bullet'].includes(g.time_class)
      )
        continue
      const row = parse(g.pgn, id, g)
      if (row) games.push(row)
      if (games.length >= 100) break
    }
    if (games.length >= 100) break
  }
  const data = latest(games)
  if (cache.size >= 5) cache.delete(cache.keys().next().value)
  cache.set(id, { data, time: Date.now() })
  return data
}
