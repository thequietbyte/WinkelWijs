import { useSyncExternalStore } from 'react'

/** Schermen staan in het adres (#/winkel/…), zodat de terugknop van de telefoon werkt. */
export function leesRoute(hash: string): [scherm: string, deel: string | undefined] {
  const [scherm, ...rest] = hash.replace(/^#\/?/, '').split('/')
  try {
    return [scherm || 'uitgaven', rest.length ? decodeURIComponent(rest.join('/')) : undefined]
  } catch {
    return ['uitgaven', undefined]
  }
}

const luister = (f: () => void) => {
  window.addEventListener('hashchange', f)
  return () => window.removeEventListener('hashchange', f)
}

export function useRoute() {
  return leesRoute(useSyncExternalStore(luister, () => window.location.hash))
}

export const adres = (scherm: string, deel?: string) =>
  `#/${scherm}${deel === undefined ? '' : `/${encodeURIComponent(deel)}`}`

export function ga(hash: string, vervang = false) {
  if (vervang) window.location.replace(hash)
  else window.location.hash = hash
}
