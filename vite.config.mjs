import { defineConfig } from 'vite'
import { analyze } from './profile.mjs'
import { model } from './model.js'
import { readFileSync } from 'node:fs'
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'chess-echo',
      generateBundle() {
        const demo = model(JSON.parse(readFileSync('public/sample.json')))
        this.emitFile({
          type: 'asset',
          fileName: 'demo.json',
          source: JSON.stringify(demo),
        })
      },
      configureServer(server) {
        server.middlewares.use('/api/player', async (req, res) => {
          res.setHeader('Content-Type', 'application/json')
          try {
            res.end(JSON.stringify(await analyze(req.url.slice(1))))
          } catch (e) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: e.message }))
          }
        })
      },
    },
  ],
})
