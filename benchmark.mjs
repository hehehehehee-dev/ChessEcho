import { Chess } from 'chess.js'
import { readFileSync, mkdtempSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { model } from './model.js'
import { rank } from './learning.js'
import * as old from './baseline.mjs'
const data = JSON.parse(readFileSync('public/sample.json')).sort(
  (a, b) => b.end - a.end,
)
const train = data.slice(20),
  p = model(train),
  original = old.model(train)
const dir = mkdtempSync(join(tmpdir(), 'chess-echo-'))
const name = 'stockfish-19-lite-single'
for (const ext of ['js', 'wasm'])
  copyFileSync('public/' + name + '.' + ext, join(dir, name + '.' + ext))
const engine = spawn(process.execPath, [join(dir, name + '.js')], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const output = createInterface({ input: engine.stdout })[Symbol.asyncIterator]()
const send = (s) => engine.stdin.write(s + '\n')
send('uci')
send('setoption name MultiPV value 8')
async function search(g) {
  send('ucinewgame')
  send('position fen ' + g.fen())
  send('go depth 7')
  const rows = new Map()
  for (;;) {
    const { value: s, done } = await output.next()
    if (done) throw Error('engine stopped')
    const m = s.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/)
    if (m)
      rows.set(m[1], {
        uci: m[4],
        score: m[2] === 'cp' ? +m[3] : Math.sign(+m[3]) * 20000 - m[3],
      })
    if (s.startsWith('bestmove')) return [...rows.values()]
  }
}
const totals = {
  positions: 0,
  old: 0,
  mirror: 0,
  stockfish: 0,
  covered: 0,
  antiKnown: 0,
  antiRare: 0,
  oldRare: 0,
}
Math.random = () => 0.5 // compare top-ranked decisions without sampling
try {
  for (const sample of data.slice(0, 20)) {
    const g = new Chess()
    for (const [i, san] of sample.moves.entries()) {
      if ([0, 2, 6, 12, 22, 34, 48].includes(i - (sample.white ? 0 : 1))) {
        const rows = await search(g)
        const mirror = rank(p, g, false, rows)[0],
          anti = rank(p, g, true, rows)[0]
        totals.positions++
        totals.mirror += +(mirror.m.san === san)
        totals.old += +(old.pick(original, g, false, rows).m.san === san)
        const actual = g
          .moves({ verbose: true })
          .find((m) => m.san === san)?.lan
        totals.stockfish += +(rows[0].uci === actual)
        totals.covered += +rows.some((r) => r.uci === actual)
        if (anti.total >= 3) {
          totals.antiKnown++
          totals.antiRare += +(anti.n === 0)
          const prior = old.pick(original, g, true, rows)
          totals.oldRare +=
            +!p.positions['opp' + g.fen().split(' ', 4).join(' ')]?.[
              prior.m.san
            ]
        }
      }
      g.move(san)
      if (i >= 49) break
    }
  }
  console.log(totals)
} finally {
  engine.kill()
}
