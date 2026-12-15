// CPCB's website (cpcb.nic.in, which redirects to cpcb.gov.in) keeps breaking its TLS setup:
//  - Nov 2026: an expired certificate (CERT_HAS_EXPIRED)
//  - Dec 2026: the server stopped sending its intermediate certificate
//    (UNABLE_TO_VERIFY_LEAF_SIGNATURE: "unable to verify the first certificate")
// Node's fetch refuses both. For CPCB's hosts only, this downloader:
//  1. fetches any missing intermediate from the URL the certificate itself names (its AIA
//     "CA Issuers" field) and verifies the chain normally against Node's root store;
//  2. after that, accepts a certificate whose only remaining fault is its expiry date.
// Any other certificate error, or a hostname mismatch, is still refused, and callers also
// check that the body is a PDF.
import https from 'node:https'
import http from 'node:http'
import tls from 'node:tls'
import { X509Certificate } from 'node:crypto'

const ALLOWED = new Set(['cpcb.nic.in', 'www.cpcb.nic.in', 'cpcb.gov.in', 'www.cpcb.gov.in', 'oldwebsite.cpcb.gov.in'])
const TOLERATED = new Set(['CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'])
const extraCa = new Map() // hostname -> PEM intermediates fetched via AIA

const codeOf = (e) => e?.cause?.code || e?.code
export const isExpiredCert = (e) => codeOf(e) === 'CERT_HAS_EXPIRED'
export const isTlsTolerated = (e) => TOLERATED.has(codeOf(e))

function getBuffer(url, timeout) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http
    const req = lib.get(url, { timeout }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => (res.statusCode === 200 ? resolve(Buffer.concat(chunks)) : reject(new Error(`AIA HTTP ${res.statusCode}`))))
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('AIA timeout')))
    req.on('error', reject)
  })
}

// read the server's leaf certificate and download the issuer it names
async function fetchIntermediate(u, timeout) {
  const leaf = await new Promise((resolve, reject) => {
    const sock = tls.connect({ host: u.hostname, port: 443, servername: u.hostname, rejectUnauthorized: false, timeout }, () => {
      const c = sock.getPeerX509Certificate()
      sock.end()
      resolve(c)
    })
    sock.on('timeout', () => sock.destroy(new Error('TLS timeout')))
    sock.on('error', reject)
  })
  const aia = (leaf?.infoAccess || '').split('\n').map((l) => l.match(/^CA Issuers - URI:(.+)$/)?.[1]).filter(Boolean)
  for (const link of aia) {
    try {
      const cert = new X509Certificate(await getBuffer(link.trim(), timeout)) // DER or PEM
      if (leaf.checkIssued(cert)) return cert.toString()
    } catch {}
  }
  throw new Error(`no usable intermediate from AIA (${aia.join(', ') || 'none listed'})`)
}

export function getTolerant(url, { headers = {}, timeout = 60000, redirects = 3 } = {}) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !ALLOWED.has(u.hostname)) {
    return Promise.reject(new Error(`certificate exception not allowed for ${u.hostname}`))
  }
  return new Promise((resolve, reject) => {
    const extra = extraCa.get(u.hostname)
    const opts = { headers, rejectUnauthorized: false, timeout, agent: false, ...(extra ? { ca: [...tls.rootCertificates, ...extra] } : {}) }
    const req = https.get(u, opts, async (res) => {
      const s = res.socket
      const certErr = s.authorized ? null : String(s.authorizationError || 'unverified')
      const idErr = tls.checkServerIdentity(u.hostname, s.getPeerCertificate())
      if (certErr === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' && !extra) {
        res.destroy()
        try {
          extraCa.set(u.hostname, [await fetchIntermediate(u, timeout)])
          return resolve(getTolerant(url, { headers, timeout, redirects }))
        } catch (e) {
          return reject(new Error(`certificate refused: ${certErr}; ${e.message}`))
        }
      }
      if ((certErr && certErr !== 'CERT_HAS_EXPIRED') || idErr) {
        res.destroy()
        return reject(new Error(`certificate refused: ${idErr ? idErr.message : certErr}`))
      }
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume()
        return resolve(getTolerant(new URL(res.headers.location, u).href, { headers, timeout, redirects: redirects - 1 }))
      }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve({ status: res.statusCode, url: u.href, buffer: Buffer.concat(chunks), certNote: certErr || (extra ? 'intermediate fetched via AIA' : null) }))
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
  })
}

// kept for older callers
export const getAllowExpired = getTolerant

// fetch() first; only on a tolerated certificate problem fall back to the path above.
export async function download(url, { headers = {}, timeout = 60000, onExpired } = {}) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeout), headers })
    return { status: r.status, buffer: Buffer.from(await r.arrayBuffer()) }
  } catch (e) {
    if (!isTlsTolerated(e)) throw e
    onExpired?.(codeOf(e))
    return getTolerant(url, { headers, timeout })
  }
}
