import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { dataCollection } from '../db.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const VIEWS_DIR = path.join(__dirname, '../views')
const SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+\-.]*:/

/**
 * Validate and normalize an HTTP/HTTPS URL, prepending `http://` when no scheme is present.
 * Returns `null` for empty inputs, malformed URLs, or non-HTTP(S) schemes.
 */
export function normalizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const withScheme = SCHEME_RE.test(trimmed) ? trimmed : `http://${trimmed}`
  try {
    const parsed = new URL(withScheme)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.href
  } catch {
    return null
  }
}

/**
 * Store a target URL in MongoDB and return its trace URL plus an in-memory PNG data URL.
 * Returns `null` if the target URL is invalid.
 */
export async function generateUrl(rawTargetUrl, req) {
  const targetUrl = normalizeHttpUrl(rawTargetUrl)
  if (!targetUrl) return null

  const timestampId = Date.now()
  const host = process.env.HOST || 'http://localhost:3000'

  await dataCollection.insertOne({
    createdOn: new Date(),
    timestampId,
    targetUrl,
    userData: {
      requestIP: req.socket.remoteAddress,
      requestHeaders: req.headers,
    },
  })

  const traceUrl = `${host}/trace?url=${timestampId}`
  const qrDataUrl = await QRCode.toDataURL(traceUrl)
  return { traceUrl, qrDataUrl }
}

/**
 * Look up a trace ID in MongoDB and render either the redirect page or the 404 page.
 */
export async function traceUrl(rawTimestamp) {
  const id = Number(rawTimestamp)
  if (!rawTimestamp || !Number.isFinite(id)) {
    const html = await fs.readFile(path.join(VIEWS_DIR, 'not-found.html'), 'utf-8')
    return { found: false, html }
  }

  const doc = await dataCollection.findOne({ timestampId: id })
  const safeUrl = normalizeHttpUrl(doc?.targetUrl)
  if (!safeUrl) {
    const html = await fs.readFile(path.join(VIEWS_DIR, 'not-found.html'), 'utf-8')
    return { found: false, html }
  }

  const tracePage = await fs.readFile(path.join(VIEWS_DIR, 'trace.html'), 'utf-8')
  const serializedUrl = JSON.stringify(safeUrl).replace(/</g, '\\u003c')
  const html = tracePage.replace("'__TARGET_URL__'", () => serializedUrl)
  return { found: true, html }
}
