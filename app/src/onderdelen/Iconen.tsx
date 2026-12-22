import type { ReactNode } from 'react'

function Icoon({ maat = 24, children }: { maat?: number; children: ReactNode }) {
  return (
    <svg
      className="icoon"
      aria-hidden="true"
      width={maat}
      height={maat}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const PijlLinks = () => <Icoon><path d="M15 5l-7 7 7 7" /></Icoon>
export const PijlRechts = ({ maat }: { maat?: number }) => <Icoon maat={maat}><path d="M9 5l7 7-7 7" /></Icoon>
export const Kruis = () => <Icoon maat={20}><path d="M6 6l12 12M18 6L6 18" /></Icoon>
export const IcoonUitgaven = () => (
  <Icoon><path d="M4 16a8 8 0 0 1 16 0" /><path d="M8.5 16a3.5 3.5 0 0 1 7 0" /></Icoon>
)
export const IcoonBesparen = () => (
  <Icoon><path d="M12 3h8v8l-9 9-8-8z" /><path d="M16 7.5v.1" strokeWidth="3" /></Icoon>
)
export const IcoonPromos = () => (
  <Icoon><path d="M4 14V9.5L16 5v13.5z" /><path d="M7.5 14.8V19H11v-3.2M19.5 9.5v4.5" /></Icoon>
)
export const IcoonWinkels = () => (
  <Icoon><path d="M4 11v9h16v-9M3 9l2-5h14l2 5zM10 20v-5h4v5" /></Icoon>
)
export const IcoonScan = () => (
  <Icoon maat={26}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 9.5h8M8 14h5" />
  </Icoon>
)

export function Ster({ vol }: { vol: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill={vol ? '#ffd84d' : 'none'}
      stroke={vol ? '#8a6400' : '#6f877c'}
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z" />
    </svg>
  )
}
