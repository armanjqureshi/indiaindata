import { useEffect } from 'react'

// Lightweight per-page SEO: sets document title + meta description + OG tags.
export default function useSeo({ title, description }) {
  useEffect(() => {
    const fullTitle = title ? `${title} — India in Data` : 'India in Data'
    document.title = fullTitle

    const setMeta = (selector, attr, name, content) => {
      let el = document.querySelector(selector)
      if (!el) {
        el = document.createElement('meta')
        el.setAttribute(attr, name)
        document.head.appendChild(el)
      }
      el.setAttribute('content', content)
    }
    if (description) {
      setMeta('meta[name="description"]', 'name', 'description', description)
      setMeta('meta[property="og:description"]', 'property', 'og:description', description)
    }
    setMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle)

    // canonical = this page's own URL with a trailing slash. Prerendered pages already carry it;
    // this matters for pages served by a client-rendered shell (new IPOs between builds).
    const path = window.location.pathname
    const canonical = `https://indiaindata.online${path.endsWith('/') ? path : `${path}/`}`
    let link = document.querySelector('link[rel="canonical"]')
    if (!link) {
      link = document.createElement('link')
      link.setAttribute('rel', 'canonical')
      document.head.appendChild(link)
    }
    link.setAttribute('href', canonical)
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonical)
  }, [title, description])
}
