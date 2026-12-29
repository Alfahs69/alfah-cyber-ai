import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

// Runs the same /api Web handlers Vercel deploys, so local dev matches production.
function vercelApiDev() {
  return {
    name: 'vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (!url.pathname.startsWith('/api/')) return next()
        const route = url.pathname.slice('/api/'.length)
        const send = (status, body) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        const file = path.join(server.config.root, 'api', `${route}.ts`)
        const target = /^[a-z0-9-]+$/i.test(route) && !route.startsWith('_') && existsSync(file) ? file : path.join(server.config.root, 'api', 'not-found.ts')
        try {
          const mod = await server.ssrLoadModule(target)
          const handler = mod[req.method ?? 'GET']
          if (typeof handler !== 'function') return send(405, { error: 'Method not allowed.' })
          const host = req.headers['x-forwarded-host'] ?? req.headers.host ?? 'localhost'
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
          const request = new Request(new URL(req.url ?? '/', `http://${host}`), {
            method: req.method,
            headers: Object.entries(req.headers).flatMap(([key, value]) => (value === undefined ? [] : [[key, Array.isArray(value) ? value.join(', ') : value]])),
            body: hasBody ? Readable.toWeb(req) : undefined,
            duplex: hasBody ? 'half' : undefined,
          })
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          server.config.logger.error(`[api] ${req.method} ${url.pathname} failed: ${error?.stack ?? error}`)
          if (!res.headersSent) send(500, { error: 'Internal server error.' })
          else res.end()
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ''), ...process.env })
  return { plugins: [react(), vercelApiDev()] }
})
