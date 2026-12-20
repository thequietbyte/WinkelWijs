# WinkelWijs

Nederlandstalige app voor het gezin: kies je plaats en winkels, scan bonnetjes, zie je uitgaven per winkel en vind goedkopere alternatieven.

## Ontwikkelen

```
cd app
npm install
npm run dev     # lokaal starten
npm test        # tests
npm run build   # productiebuild (PWA)
```

Nieuwe plaatsen of provincies toevoegen: `app/src/data/regios.ts`.
Winkelgegevens komen van OpenStreetMap (Overpass API).

## Online zetten (Cloudflare Pages)

Koppel deze repo in Cloudflare (Workers & Pages → Create → Pages → Connect to Git) met:

- Production branch: `main`
- Root directory: `app`
- Build command: `npm run build`
- Build output directory: `dist`

Elke push naar een branch of PR krijgt dan automatisch een eigen preview-link.
