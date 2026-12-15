// UN Comtrade public preview API (no key): US imports from India by HS2 chapter, annual and monthly.
// Saves data/raw/comtrade/*.json ([skip netlify] probe).
import fs from 'node:fs'
const base = 'https://comtradeapi.un.org/public/v1/preview/C'
const out = {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function get(name, path, tries = 4) {
  const u = `${base}/${path}`
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(120000), headers: { Accept: 'application/json' } })
    const t = await r.text()
    let j = null
    try { j = JSON.parse(t) } catch {}
    if (r.status === 429 && tries > 1) { await sleep(20000); return get(name, path, tries - 1) }
    out[name] = { url: u, status: r.status, count: j?.count ?? j?.data?.length, error: j?.error || (j ? undefined : t.slice(0, 300)), data: j?.data || [] }
  } catch (e) { out[name] = { url: u, error: e.message } }
  console.log(name, out[name].status, out[name].count, out[name].error || '')
  await sleep(6000)
}
// reporter 842 = USA, partner 699 = India, flow M = imports. Preview allows one period per call.
const common = 'partner2Code=0&customsCode=C00&motCode=0'
for (const y of [2024, 2025]) await get(`hs2_${y}`, `A/HS?reporterCode=842&partnerCode=699&period=${y}&cmdCode=AG2&flowCode=M&${common}`)
for (let y = 2024; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
  if (y === 2026 && m > 11) break
  const p = `${y}${String(m).padStart(2, '0')}`
  await get(`total_${p}`, `M/HS?reporterCode=842&partnerCode=699&period=${p}&cmdCode=TOTAL&flowCode=M&${common}`)
}
for (const p of ['202509', '202609', '202608', '202607']) await get(`hs2_${p}`, `M/HS?reporterCode=842&partnerCode=699&period=${p}&cmdCode=AG2&flowCode=M&${common}`)
fs.mkdirSync('data/raw/comtrade', { recursive: true })
fs.writeFileSync('data/raw/comtrade/usa-india.json', JSON.stringify({ fetchedAt: new Date().toISOString(), ...out }))
