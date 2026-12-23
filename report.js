import { Chess } from 'chess.js'
// All comparisons use the same complete move window for both players.
const indicators = [
  {
    id: 'queen',
    label: 'Early queen moves',
    title: 'The queen comes out early',
    low: 'The queen stays home longer',
    description: 'Moved the queen at least once by move 10.',
    test: (m) => m.piece === 'q',
    prompt:
      'Can you improve a piece without letting your opponent gain time by attacking it?',
  },
  {
    id: 'castle',
    label: 'Castling by move 10',
    title: 'Early castling stands out',
    low: 'Later castling',
    description: 'Castled on either side by move 10.',
    test: (m) => m.san.startsWith('O-O'),
    prompt:
      'Check the center and both kings. Is it time to castle or is another move more urgent?',
  },
  {
    id: 'develop',
    label: 'Quick development',
    title: 'Minor pieces develop quickly',
    low: 'Development takes more time',
    description:
      'Moved at least three different knights or bishops off their starting squares by move 10.',
    prompt:
      'Which piece is doing the least? Compare developing it with your most forcing move.',
  },
  {
    id: 'check',
    label: 'Checks',
    title: 'Checks come more often',
    low: 'Checks come less often',
    description: 'Share of moves 11–25 that gave check.',
    test: (m) => /[+#]/.test(m.san),
    prompt:
      'Compare a forcing move with a quiet one. What is the strongest reply to each?',
  },
  {
    id: 'capture',
    label: 'Captures',
    title: 'Captures come more often',
    low: 'Captures come less often',
    description: 'Share of moves 11–25 that captured a piece or pawn.',
    test: (m) => !!m.captured,
    prompt:
      'Consider keeping the tension. If you trade, which piece will take back?',
  },
]
function development(moves) {
  const origins = new Set()
  for (const [i, m] of moves.entries()) {
    const square = m.from
    if (
      !/^[bcfg][18]$/.test(square) ||
      square[1] !== (m.color === 'w' ? '1' : '8') ||
      !['b', 'n'].includes(m.piece)
    )
      continue
    origins.add(square)
    if (origins.size === 3) return i
  }
  return -1
}
export function observe(moves, white) {
  const record = {}
  for (const item of indicators) {
    const middle = ['check', 'capture'].includes(item.id)
    const start = middle ? 10 : 0,
      end = middle ? 25 : 10
    if (moves.length < 2 * end) continue
    const pair = [white, !white].map((asWhite) => {
      const window = moves
        .slice(start * 2, end * 2)
        .filter((m) => (m.color === 'w') === asWhite)
      const first =
        item.id === 'develop'
          ? development(window)
          : window.findIndex(item.test)
      return {
        count: middle ? window.filter(item.test).length : Number(first >= 0),
        index: first < 0 ? null : 2 * (start + first) + (asWhite ? 0 : 1),
      }
    })
    record[item.id] = {
      mine: pair[0].count,
      theirs: pair[1].count,
      total: end === 10 ? 1 : 15,
      index: pair[0].index,
    }
  }
  return record
}
const percent = (n, d) => Math.round((n * 100) / d)
export function summarize(games) {
  const metrics = []
  for (const def of indicators) {
    const rows = games.map((g) => g.observed?.[def.id]).filter(Boolean)
    if (!rows.length) continue
    const sum = (k) => rows.reduce((t, r) => t + r[k], 0)
    const total = sum('total'),
      mine = sum('mine'),
      theirs = sum('theirs')
    const a = percent(mine, total),
      b = percent(theirs, total)
    metrics.push({
      ...def,
      total,
      mine,
      theirs,
      a,
      b,
      diff: a - b,
      games: rows.length,
      unit: rows[0].total === 1 ? 'games' : 'moves',
    })
  }
  const focus = metrics
    .filter((m) => m.games >= 10 && Math.abs(m.diff) >= 5)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0]
  const headline = focus
    ? focus.diff > 0
      ? focus.title
      : focus.low
    : metrics[0]?.games >= 10
      ? 'Similar rates in this sample'
      : 'A first look at your games'
  const story = focus
    ? `${focus.label} · ${focus.a}% for this profile versus ${focus.b}% for opponents in the same ${focus.games} games. ${focus.diff < 0 ? 'Compare the alternatives before deciding.' : 'Consider what you gain by waiting a move.'}`
    : metrics[0]?.games >= 10
      ? 'No measured habit differs by five percentage points or more across at least ten eligible games.'
      : 'A highlighted trend needs ten games that reach move 10. Shorter games still count toward results and openings.'
  const choices = []
  if (focus) {
    for (const game of games) {
      const row = game.observed?.[focus.id]
      if (!row) continue
      if (
        focus.id === 'castle' &&
        focus.diff < 0 &&
        !game.moves
          .slice(game.white ? 0 : 1, 20)
          .some((m, j) => j % 2 === 0 && /^[BN]/.test(m))
      )
        continue
      const present = focus.diff > 0
      if (present && row.mine === 0) continue
      if (!present && row.total === 1 && row.mine > 0) continue
      if (!present && row.total > 1 && row.mine >= row.theirs) continue
      let i = row.index
      if (!present) {
        // A missed opportunity is only worth replaying if the alternative was legal.
        const g = new Chess()
        const end = row.total === 1 ? 20 : 50
        const developed = new Set()
        i = null
        for (let j = 0; j < end; j++) {
          const own = (j % 2 === 0) === game.white
          if (own && j >= (row.total === 1 ? 8 : 20)) {
            const possible =
              focus.id === 'develop'
                ? (m) =>
                    developed.size === 2 &&
                    ['n', 'b'].includes(m.piece) &&
                    /^[bcfg][18]$/.test(m.from) &&
                    m.from[1] === (game.white ? '1' : '8') &&
                    !developed.has(m.from)
                : focus.test
            const candidates =
              focus.id === 'develop'
                ? g
                    .moves({ verbose: true })
                    .filter(possible)
                    .map((m) => m.san)
                : g.moves().filter((san) =>
                    possible({
                      san,
                      piece: san[0].toLowerCase(),
                      captured: san.includes('x'),
                    }),
                  )
            if (candidates.length && !candidates.includes(game.moves[j])) {
              i = j
              break
            }
          }
          const played = g.move(game.moves[j])
          if (
            own &&
            ['n', 'b'].includes(played.piece) &&
            /^[bcfg][18]$/.test(played.from) &&
            played.from[1] === (game.white ? '1' : '8')
          )
            developed.add(played.from)
        }
        if (i === null) continue
      }
      choices.push({ game, i, prompt: focus.prompt, topic: focus.label })
      if (choices.length >= 6) break
    }
  }
  const targeted = choices.length > 0
  if (!choices.length)
    for (const game of games) {
      if (game.moves.length < 6) continue
      const i =
        Math.min(8, Math.floor(game.moves.length / 2) - 1) * 2 +
        (game.white ? 0 : 1)
      choices.push({
        game,
        i,
        prompt: 'Find two plausible moves. Which one best handles the threat?',
        topic: 'Opening decision',
      })
    }
  return { metrics, focus, headline, story, choices, targeted }
}

function openings(games, white) {
  const tally = new Map()
  for (const g of games.filter((x) => x.white === white)) {
    const key = white
      ? '1. ' + g.moves[0]
      : '1. ' + g.moves.slice(0, 2).join(' ')
    const v = tally.get(key) || { n: 0, l: 0 }
    v.n++
    v.l += Number(g.result === 0)
    tally.set(key, v)
  }
  return (
    [...tally]
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 3)
      .map(
        ([line, x]) =>
          `<div class="opening"><b>${line}</b><small>${x.l} lost / ${x.n}</small></div>`,
      )
      .join('') || '<small>No games on this side.</small>'
  )
}
export function reportHTML(
  p,
  games,
  report,
  demo,
  active,
  types,
  filter,
  side,
) {
  const { metrics, focus, headline, story, choices } = report
  const wins = games.filter((g) => g.result === 1).length,
    losses = games.filter((g) => g.result === 0).length
  const options = (values, current) =>
    values
      .map((v) => `<option ${v === current ? 'selected' : ''}>${v}</option>`)
      .join('')
  const newest = games[0]
  const label = demo ? 'Demo · ' + p.name : p.name
  return `<div class="report">
 <div class="reportTitle"><div><small>${label}</small><h2>Playing style</h2></div>
 <div class="filters">${types.length > 1 ? `<select id="formats" aria-label="Time control">${options(['All formats', ...types], filter)}</select>` : ''}
 <select id="colors" aria-label="Player color">${options(['Both colors', 'White', 'Black'], side)}</select></div></div>
 <div class="scoreline"><b>${games.length} ${games.length === 1 ? 'game' : 'games'}</b> · ${wins} wins · ${games.length - wins - losses} draws · ${losses} losses</div>
 ${
   !games.length
     ? '<p>No games match these filters. Choose a different color or time control.</p>'
     : `
 <div class="insight"><h3>${headline}</h3><p>${story}</p>
 ${choices.length ? (active ? '<small>Finish the current game to try a decision from this sample.</small>' : `<button id="blind" class="primary">Replay a decision <i data-lucide="arrow-right"></i></button><small>${report.targeted ? '' : 'Opening practice · '}Choose a move before seeing the original. Then play on against Counter.</small>`) : ''}</div>
 ${
   metrics.length
     ? `<div class="legend"><b>Habits</b><span>${p.name}</span><span>Opponents</span></div>
 ${metrics.map((m) => `<details class="metric" ${focus?.id === m.id ? 'open' : ''}><summary><span>${m.label}</span><b>${m.a}%</b><b>${m.b}%</b></summary><div class="tracks"><i style="width:${m.a}%"></i><i style="width:${m.b}%"></i></div><small>${m.description} ${p.name} · ${m.mine}/${m.total} ${m.unit}. Opponents · ${m.theirs}/${m.total}. ${m.total === m.games ? '' : 'Across ' + m.games + ' games.'}</small></details>`).join('')}`
     : ''
 }
 <div class="openingGrid">${[true, false]
   .filter((w) => games.some((g) => g.white === w))
   .map(
     (w) =>
       `<div><h4>${w ? 'First moves as White' : 'Replies as Black'}</h4>${openings(games, w)}</div>`,
   )
   .join('')}</div>
 <small class="method">${newest?.end ? 'Latest game · ' + new Date(newest.end * 1000).toLocaleDateString('en-US') + ' · ' + newest.rating + ' ' + newest.type + '<br>' : ''}Only games reaching Black’s 10th or 25th move count for the corresponding habit. Opponents are from these same games. Differences may reflect color, position or time control. Frequency alone cannot tell whether a move was good.</small>`
 }
 </div>`
}
