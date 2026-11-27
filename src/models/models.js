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
 * Resolve the public origin (`scheme://host[:port]`) for generated trace URLs from request headers,
 * falling back to `process.env.HOST` or `http://localhost:3000`.
 */
export function getRequestOrigin(req) {
  const originHeader = req.headers?.origin
  if (typeof originHeader === 'string' && originHeader.trim()) {
    try {
      const parsed = new URL(originHeader.trim())
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin
      }
    } catch {
      // Fall through to forwarded / Host headers
    }
  }

  const forwardedHost = req.headers?.['x-forwarded-host']
  const rawHost = typeof forwardedHost === 'string' && forwardedHost.trim()
    ? forwardedHost.split(',')[0].trim()
    : req.headers?.host
  if (typeof rawHost === 'string' && rawHost.trim()) {
    const rawProto = req.headers?.['x-forwarded-proto']
    const proto = typeof rawProto === 'string' && rawProto.split(',')[0].trim() === 'https'
      ? 'https'
      : 'http'
    try {
      return new URL(`${proto}://${rawHost.trim()}`).origin
    } catch {
      // Fall through to env fallback
    }
  }

  return process.env.HOST || 'http://localhost:3000'
}

/**
 * Store a target URL in MongoDB and return both its trace URL + QR PNG data URL
 * and its straight target URL + QR PNG data URL.
 * Returns `null` if the target URL is invalid.
 */
export async function generateUrl(rawTargetUrl, req) {
  const targetUrl = normalizeHttpUrl(rawTargetUrl)
  if (!targetUrl) return null

  const timestampId = Date.now()
  const host = getRequestOrigin(req)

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
  const [qrDataUrl, straightQrDataUrl] = await Promise.all([
    QRCode.toDataURL(traceUrl),
    QRCode.toDataURL(targetUrl),
  ])
  return { traceUrl, qrDataUrl, straightUrl: targetUrl, straightQrDataUrl }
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
