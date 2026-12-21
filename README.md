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

Gekoppeld aan Cloudflare Pages via de Git-integratie (zoals Livora): elke push naar `main` wordt automatisch gedeployed.
Instellingen: root directory `app`, build command `npm run build`, output directory `dist`.
GitHub Actions (`.github/workflows/ci.yml`) draait alleen tests en build.
