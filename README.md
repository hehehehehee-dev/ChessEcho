# ChessEcho

[Play the free alpha](https://hehehehehee-dev.github.io/ChessEcho/) · [Report a problem or suggest a feature](https://github.com/hehehehehee-dev/ChessEcho/issues)

Practice against your own chess habits. See what it feels like to face your favorite lines, then try a sparring partner that looks for unfamiliar replies. No sign-up, subscription or tracking scripts. ChessEcho is an independent project and is not affiliated with Chess.com.

## Play in a minute

Start with the built-in Hikaru sample or type your Chess.com username and press Enter. If your browser blocks the [Published Data API](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it), keep your username in the field, select **Import PGN** and open a standard Chess.com PGN export. Include ratings, results, Event tags and at least six half-moves per game. Maximum file size is 12 MB.

| Control | What it does |
| --- | --- |
| Mirror | Face a bot that learns which moves you tend to play. |
| Counter | Practice unfamiliar replies and situations where you previously lost material. |
| Opening drill | Revisit the opening from a loss, playing your original color against Counter. |
| Play as | Choose White, Black or Random. |
| Start practice | Click or drag pieces, or focus the board and use the arrow keys and Enter. |
| Take back | Undo the last pair of moves. |
| Retry this position | Replay the decision highlighted after the game. |

**Tiếng Việt** — Nhập tên Chess.com rồi nhấn Enter. Nếu trình duyệt chặn kết nối, giữ tên và chọn **Import PGN**. Bấm vào hồ sơ để xem thống kê. Chế độ Counter giúp luyện những tình huống ít gặp. Sau ván, bạn có thể so sánh một quyết định với thói quen cũ và gợi ý của Stockfish.

## Playing style

Open **Playing style** to filter a profile by color and, when available, time control. Early queen moves, castling and minor-piece development use games that reach Black’s tenth move. Check and capture rates compare moves 11–25 in games that reach Black’s 25th move. Both sides use the same games. A highlighted habit needs at least ten eligible games and a difference of five percentage points in the rounded rates. This is a descriptive comparison, not a strength estimate.

**Replay a decision** hides the original move until you play. Compare what you chose with the historical move, then continue against Counter. When a habit is less frequent, the drill checks that the alternative was legal. If no matching decision is available, the app offers an opening replay. Completed attempts are saved in local practice history.

## How it works

1. The static site requests up to 100 recent rated rapid, blitz or bullet games from up to eight monthly archives. Profiles are cached in memory for 15 minutes. The alternative PGN import runs locally. The browser saves the last 60 finished practice games in local storage.
2. A worker replays legal moves using chess.js. The position key includes piece placement, turn, castling and legal en passant rights. Identical positions can match across move orders. Observations of the most recent time class and newer games carry more weight in Mirror.
3. Mirror compares move frequencies with those of opponents playing the same color in the same phase. It uses piece, destination, response to a check or capture, and other move features when exact history is scarce.
4. Counter scores rarity, outcomes and short material swings. After an opposing move, it counts net material lost across the player's reply, the opposing response and the player's next move. A loss of two pawn units or more is a signal. Intentional sacrifices and delayed recaptures can trigger it. Low counts are discounted.
5. Both bots choose from up to eight Stockfish candidates under the same rating-dependent search, score tolerance and randomness. The displayed rating belongs to the profile. Actual playing strength is uncalibrated. The post-game review examines one decision.

## Run locally

Use Node.js 24. On Windows you can open Mo-ChessEcho.cmd. Otherwise run:

```sh
npm ci
npm run dev
npm test
npm run benchmark
npm run build
npm run preview
```

Development uses a local API adapter. Production and preview are static and contact Chess.com directly. The public site serves a build from the gh-pages branch. Source changes on main require a fresh build and publication of dist to that branch.

## Reproduce the pilot

The benchmark trains on the 80 oldest games in public/sample.json, withholding the 20 newest. It checks up to seven decisions per game with sampling disabled and Stockfish Lite at depth 7. The previous algorithm is in baseline.mjs. Of 135 decisions, 126 recorded moves were in the candidate set. Mirror matched 60, the earlier model matched 56 and the engine's first choice matched 56. In 24 positions with at least three prior opponent observations, Counter picked a previously unseen move 24 times versus 21 for the earlier version. This measures novelty only. One player's data and a small sample cannot establish a general improvement, equal Elo or training benefits.

## Contribute

Issues and pull requests are welcome. Useful starting points include testing across rating bands, improving keyboard and screen reader support and distinguishing planned sacrifices from material oversights. Include a minimal move sequence and expected behavior with bug reports. Please omit personal data and private game archives. Run the tests and build before opening a pull request.

## Credits

- [Stockfish.js 19.0.2 Lite single-threaded source](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) and [release](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2), unmodified JS/WASM under [GPLv3](public/Copying.txt).
- Cburnett pieces via [Lichess](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- chess.js, Lucide and Manrope [notices](public/Notices.txt). The sample contains public move records obtained through the Chess.com PubAPI.
