import { forwardRef } from 'react'
import { Link as RouterLink, NavLink as RouterNavLink } from 'react-router-dom'

// Internal links point at the canonical URL, which ends in a slash (/aqi/nashik/). Netlify
// serves that directly; without the slash every link is a 301 hop for Googlebot.
export function slash(to) {
  if (typeof to !== 'string' || !to.startsWith('/')) return to
  const [, p, rest] = to.match(/^([^?#]*)(.*)$/)
  if (p.endsWith('/') || /\.[a-z0-9]+$/i.test(p)) return to
  return `${p}/${rest}`
}

export const Link = forwardRef(function Link({ to, ...rest }, ref) {
  return <RouterLink ref={ref} to={slash(to)} {...rest} />
})

export const NavLink = forwardRef(function NavLink({ to, ...rest }, ref) {
  return <RouterNavLink ref={ref} to={slash(to)} {...rest} />
})
