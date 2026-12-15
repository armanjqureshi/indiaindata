// Probe: what does CPCB return now for a bulletin URL? Saves the response and redirect chain.
import fs from 'node:fs'
import { getTolerant } from '../data/expired-cert-fetch.mjs'
const urls = process.argv.slice(2)
const out = []
fs.mkdirSync('data/raw/cpcb-probe', { recursive: true })
for (const [i, u] of urls.entries()) {
  try {
    const r = await getTolerant(u, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    const head = r.buffer.subarray(0, 4).toString()
    out.push({ u, status: r.status, finalUrl: r.url, bytes: r.buffer.length, head, note: r.certNote })
    fs.writeFileSync(`data/raw/cpcb-probe/${i}.${head === '%PDF' ? 'pdf' : 'html'}`, r.buffer)
  } catch (e) { out.push({ u, error: e.message }) }
}
fs.writeFileSync('data/raw/cpcb-probe/result.json', JSON.stringify(out, null, 1))
console.log(JSON.stringify(out, null, 1))
