// UN Comtrade public preview API (no key): US imports from India by HS2 chapter, annual and monthly.
// Saves data/raw/comtrade/*.json ([skip netlify] probe).
import fs from 'node:fs'
const base = 'https://comtradeapi.un.org/public/v1/preview/C'
const out = {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function get(name, path) {
  const u = `${base}/${path}`
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(120000), headers: { Accept: 'application/json' } })
    const t = await r.text()
    let j = null
    try { j = JSON.parse(t) } catch {}
    out[name] = { url: u, status: r.status, count: j?.count ?? j?.data?.length, error: j?.error || (j ? undefined : t.slice(0, 300)), data: j?.data || [] }
  } catch (e) { out[name] = { url: u, error: e.message } }
  console.log(name, out[name].status, out[name].count, out[name].error || '')
  await sleep(2500)
}
// reporter 842 = USA, partner 699 = India, flow M = imports
await get('usa_from_india_annual_hs2', 'A/HS?reporterCode=842&partnerCode=699&period=2023,2024,2025&cmdCode=AG2&flowCode=M&partner2Code=0&customsCode=C00&motCode=0')
await get('usa_from_india_monthly_total', 'M/HS?reporterCode=842&partnerCode=699&period=202401,202402,202403,202404,202405,202406,202407,202408,202409,202410,202411,202412&cmdCode=TOTAL&flowCode=M&partner2Code=0&customsCode=C00&motCode=0')
await get('usa_from_india_monthly_total_2025', 'M/HS?reporterCode=842&partnerCode=699&period=202501,202502,202503,202504,202505,202506,202507,202508,202509,202510,202511,202512&cmdCode=TOTAL&flowCode=M&partner2Code=0&customsCode=C00&motCode=0')
await get('usa_from_india_monthly_total_2026', 'M/HS?reporterCode=842&partnerCode=699&period=202601,202602,202603,202604,202605,202606,202607,202608,202609,202610,202611&cmdCode=TOTAL&flowCode=M&partner2Code=0&customsCode=C00&motCode=0')
await get('india_to_usa_monthly_total_2026', 'M/HS?reporterCode=699&partnerCode=842&period=202601,202602,202603,202604,202605,202606,202607,202608,202609,202610,202611&cmdCode=TOTAL&flowCode=X&partner2Code=0&customsCode=C00&motCode=0')
fs.mkdirSync('data/raw/comtrade', { recursive: true })
fs.writeFileSync('data/raw/comtrade/usa-india.json', JSON.stringify({ fetchedAt: new Date().toISOString(), ...out }))
