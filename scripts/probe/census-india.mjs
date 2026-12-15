// US Census Bureau international trade API: US imports from India (CTY_CODE 5330) by HS2 chapter,
// monthly from Jan 2024. Writes data/raw/census/us-imports-india-hs2.json ([skip netlify] probe).
import fs from 'node:fs'
const base = 'https://api.census.gov/data/timeseries/intltrade/imports/hs'
const out = { fetchedAt: new Date().toISOString(), source: base, calls: [], rows: [] }
async function get(q) {
  const u = `${base}?${q}`
  const r = await fetch(u, { signal: AbortSignal.timeout(120000) })
  const t = await r.text()
  out.calls.push({ q, status: r.status, bytes: t.length, head: r.status === 200 ? undefined : t.slice(0, 300) })
  try { return JSON.parse(t) } catch { out.calls[out.calls.length - 1].head = t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400); return null }
}
const months = []
for (let y = 2024; y <= 2026; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, '0')}`)
// find a query shape that works before looping
for (const q of ['get=CTY_CODE,CTY_NAME,GEN_VAL_MO&CTY_CODE=5330&time=2025-06', 'get=CTY_CODE,CTY_NAME,I_COMMODITY,GEN_VAL_MO&CTY_CODE=5330&COMM_LVL=HS2&time=2025-06', 'get=CTY_CODE,I_COMMODITY,I_COMMODITY_SDESC,GEN_VAL_MO,CAL_DUT_MO&CTY_CODE=5330&COMM_LVL=HS2&time=2025-06']) await get(q)
for (const t of months) {
  const j = await get(`get=CTY_CODE,I_COMMODITY,I_COMMODITY_SDESC,GEN_VAL_MO,CAL_DUT_MO&CTY_CODE=5330&COMM_LVL=HS2&time=${t}`)
  if (!j) continue
  const [h, ...rows] = j
  for (const r of rows) out.rows.push(Object.fromEntries(h.map((k, i) => [k, r[i]])))
}
fs.mkdirSync('data/raw/census', { recursive: true })
fs.writeFileSync('data/raw/census/us-imports-india-hs2.json', JSON.stringify(out))
const got = [...new Set(out.rows.map((r) => r.time))]
console.log('months with data:', got.join(' '), 'rows', out.rows.length)
console.log(JSON.stringify(out.calls.filter((c) => c.head).slice(0, 5)))
