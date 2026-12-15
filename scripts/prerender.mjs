// Runs after both the client and server builds. For every route in
// scripts/routes.mjs, it calls the SSR entry to get real HTML for that page,
// stamps in the correct <title>/<meta>/<link canonical> tags, and writes a
// standalone index.html file at the right path in dist/client — so Netlify
// serves finished pages, not an empty SPA shell.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getRoutes, getNotFoundRoute } from './routes.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientDir = path.resolve(__dirname, '../dist/client')
const serverEntry = path.resolve(__dirname, '../dist/server/entry-server.js')
const SITE_URL = 'https://indiaindata.online'

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function injectMeta(html, route) {
  const fullTitle = route.title ? `${route.title} — India in Data` : 'India in Data'
  const description = route.description || ''
  // Netlify serves /x/index.html at /x/ and 301-redirects /x to it, so the canonical (and og:url)
  // must carry the trailing slash or Google is pointed at a redirect
  const canonical = `${SITE_URL}${route.path === '/' ? '/' : route.path.replace(/\/?$/, '/')}`

  let out = html
    .replace(/<title id="seo-title">.*?<\/title>/, `<title id="seo-title">${escapeHtml(fullTitle)}</title>`)
    .replace(
      /(<meta id="seo-description"[^>]*content=")[^"]*(")/,
      `$1${escapeHtml(description)}$2`
    )
    .replace(
      /(<meta id="seo-og-title"[^>]*content=")[^"]*(")/,
      `$1${escapeHtml(fullTitle)}$2`
    )
    .replace(
      /(<meta id="seo-og-description"[^>]*content=")[^"]*(")/,
      `$1${escapeHtml(description)}$2`
    )
    .replace(/(<link id="seo-canonical"[^>]*href=")[^"]*(")/, `$1${canonical}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${canonical}$2`)
  if (route.noindex) out = out.replace('</head>', '    <meta name="robots" content="noindex, follow" />\n  </head>')
  if (route.image) {
    const img = SITE_URL + route.image
    out = out
      .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${img}$2`)
      .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${img}$2`)
  }
  return out
}

async function main() {
  if (!fs.existsSync(serverEntry)) {
    console.error('Missing SSR bundle at', serverEntry, '— did the server build run first?')
    process.exit(1)
  }
  const template = fs.readFileSync(path.join(clientDir, 'index.html'), 'utf-8')
  const { render } = await import(serverEntry)

  // Empty shell for IPO pages that are not prerendered (older issues and ones
  // that appeared after the last deploy): the browser renders them from live data.
  // Shell for IPO pages not prerendered yet (new issues between builds). It must not carry a
  // canonical: a fixed one pointed every new IPO at /ipo-dashboard/, so Google folded them into
  // the dashboard. The page sets its own canonical, title and description once it renders.
  fs.writeFileSync(
    path.join(clientDir, 'ipo-shell.html'),
    injectMeta(template, { path: '/ipo-dashboard', title: 'IPO details', description: 'IPO dates, price band, lot size, subscription and listing from NSE data.' })
      .replace(/\s*<link id="seo-canonical"[^>]*>/, '')
      .replace(/\s*<meta property="og:url"[^>]*>/, '')
  )

  const routes = [...getRoutes(), getNotFoundRoute()]
  let ok = 0

  for (const route of routes) {
    let appHtml
    let live = null
    try {
      const out = render(route.path)
      appHtml = typeof out === 'string' ? out : out.html
      live = typeof out === 'string' ? null : out.live
    } catch (err) {
      console.error(`Failed to prerender ${route.path}:`, err.message)
      continue
    }

    let html = template.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`)
    if (live) {
      const json = JSON.stringify(live).replace(/</g, '\\u003c')
      html = html.replace('<div id="root">', `<script id="__LIVE__" type="application/json">${json}</script><div id="root">`)
    }
    html = injectMeta(html, route)

    let outPath
    if (route.path === '/') {
      outPath = path.join(clientDir, 'index.html')
    } else if (route.path === '/404') {
      outPath = path.join(clientDir, '404.html')
    } else {
      const dir = path.join(clientDir, route.path)
      fs.mkdirSync(dir, { recursive: true })
      outPath = path.join(dir, 'index.html')
    }
    fs.writeFileSync(outPath, html)
    ok += 1
  }

  console.log(`Prerendered ${ok}/${routes.length} routes into dist/client`)

  // The SSR bundle was only a build-time tool — no need to ship it.
  fs.rmSync(path.resolve(__dirname, '../dist/server'), { recursive: true, force: true })
}

main()
