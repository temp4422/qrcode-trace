import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateUrl, traceUrl } from '../models/models.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const VIEWS_DIR = path.join(__dirname, '../views')

async function sendView(res, statusCode, filename) {
  const html = await fs.readFile(path.join(VIEWS_DIR, filename), 'utf-8')
  res.writeHead(statusCode, { 'Content-Type': 'text/html' })
  res.end(html)
}

/** Handle incoming HTTP requests for the QR code generator and tracer routes. */
export async function handleRequest(req, res) {
  try {
    const reqUrl = new URL(req.url, 'http://localhost')

    switch (reqUrl.pathname) {
      case '/':
        await sendView(res, 200, 'index.html')
        break
      case '/generate': {
        if (req.method !== 'POST') {
          res.writeHead(405, { Allow: 'POST', 'Content-Type': 'text/plain' })
          res.end('Method Not Allowed')
          return
        }
        const rawUrl = reqUrl.searchParams.get('url')
        const result = await generateUrl(rawUrl, req)
        if (!result) {
          res.writeHead(400, { 'Content-Type': 'text/plain' })
          res.end('Invalid URL')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(result))
        break
      }
      case '/trace': {
        const id = reqUrl.searchParams.get('url')
        const result = await traceUrl(id)
        res.writeHead(result.found ? 200 : 404, { 'Content-Type': 'text/html' })
        res.end(result.html)
        break
      }
      default:
        await sendView(res, 404, 'not-found.html')
    }
  } catch (err) {
    console.error(err)
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end('Internal Server Error')
    }
  }
}
