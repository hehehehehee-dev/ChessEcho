import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { model, pick } from './model.js'
import { readFileSync } from 'node:fs'
test('Compare player moves and opposing moves separately', () => {
  const sample = JSON.parse(readFileSync('public/sample.json'))
  const p = model(sample)
  assert.equal(sample.length, 100)
  assert.equal(
    Object.values(p.book.self).reduce((s, v) => s + v.n, 0),
    sample.filter((g) => g.white).length,
  )
  assert.equal(
    Object.values(p.book.opp).reduce((s, v) => s + v.n, 0),
    sample.filter((g) => !g.white).length,
  )
  for (const game of sample) {
    const g = new Chess()
    for (const san of game.moves.slice(0, 16)) g.move(san)
  }
})
test('Mirror prefers habitual moves, counter favors unfamiliar replies', () => {
  const sample = Array.from({ length: 100 }, (_, i) => ({
    rating: 2400,
    white: i % 2 === 0,
    result: 1,
    moves: ['e4', 'c5'],
  }))
  const p = model(sample),
    g = new Chess()
  const lines = ['e2e4', 'd2d4'].map((uci) => ({ uci, score: 0 }))
  const random = Math.random
  try {
    Math.random = () => 0.5
    assert.equal(pick(p, g, false, lines).m.san, 'e4')
    assert.equal(pick(p, g, true, lines).m.san, 'd4')
  } finally {
    Math.random = random
  }
})
import { rank } from './learning.js'
import { importPgn } from './profile.mjs'
test('Recognizes a different move order with the same legal position', () => {
  const p = model([
    {
      moves: ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2'],
      white: true,
      result: 1,
      rating: 1400,
    },
  ])
  const g = new Chess()
  for (const m of ['g3', 'g6', 'Nf3', 'Nf6']) g.move(m)
  const choice = rank(p, g, false, [{ uci: 'f1g2', score: 0 }], () => 0.5)[0]
  assert.equal(choice.n, 1)
  assert.equal(choice.total, 1)
})
test('A learned preference cannot override mate or the score budget', () => {
  const p = model([
    { moves: ['d4', 'd5'], white: true, result: 1, rating: 1900 },
  ])
  for (const anti of [true, false]) {
    for (const score of [200, 19999]) {
      const options = rank(
        p,
        new Chess(),
        anti,
        [
          { uci: 'e2e4', score },
          { uci: 'd2d4', score: 0 },
        ],
        () => 0.5,
      )
      assert.deepEqual(
        options.map((o) => o.m.san),
        ['e4'],
      )
    }
  }
})
test('Counter recognizes short material drops even in games subsequently won', () => {
  const p = model(
    Array.from({ length: 8 }, () => ({
      moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Qxe5', 'Nxe5', 'd4'],
      white: true,
      result: 1,
      rating: 1000,
    })),
  )
  const g = new Chess()
  for (const m of ['e4', 'e5', 'Qh5']) g.move(m)
  const o = rank(p, g, true, [{ uci: 'b8c6', score: 0 }], () => 0.5)[0]
  assert.equal(o.v.drops, 8)
  assert.equal(o.v.loss, 0)
  assert.ok(o.risk > 0)
})
test('PGN import matches account and strips notes and variations', () => {
  const source =
    '[Event "Blitz"]\n[White "Tester"]\n[Black "Other"]\n[WhiteElo "1550"]\n[Result "1-0"]\n\n1. e4 {hello} e5 2.Nf3 (2. Bc4) Nc6 3.Bc4 Nf6 1-0'
  assert.deepEqual(importPgn(source, 'tester')[0].moves, [
    'e4',
    'e5',
    'Nf3',
    'Nc6',
    'Bc4',
    'Nf6',
  ])
  assert.throws(() => importPgn(source, 'nobody'))
})
import { summarize } from './report.js'
test('Style compares the same window and excludes games ending before the cutoff', () => {
  const played =
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7'.split(
      ' ',
    )
  const games = model(
    [played, played.slice(0, 19)].map((moves) => ({
      moves,
      white: true,
      rating: 1400,
      result: 1,
    })),
  ).games
  const { metrics, focus } = summarize(games)
  assert.equal(focus, undefined)
  const castle = metrics.find((x) => x.id === 'castle')
  assert.deepEqual([castle.total, castle.mine, castle.theirs], [1, 1, 1])
  assert.ok(!metrics.some((x) => x.id === 'check'))
  assert.equal(summarize([]).choices.length, 0)
})
test('A late castling drill offers a legal alternative, with the original color to move', () => {
  const played =
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 O-O h3 d6 Bb3 a6 Nbd2 Ba7 a4 h6 Nc4 Re8'.split(
      ' ',
    )
  const games = model(
    Array.from({ length: 10 }, () => ({
      moves: played,
      white: true,
      rating: 1400,
      result: 1,
    })),
  ).games
  const report = summarize(games)
  assert.equal(report.focus.id, 'castle')
  const { game, i } = report.choices[0]
  const state = new Chess()
  game.moves.slice(0, i).forEach((s) => state.move(s))
  assert.equal(state.turn(), 'w')
  assert.ok(state.moves().includes('O-O'))
  assert.notEqual(game.moves[i], 'O-O')
})

