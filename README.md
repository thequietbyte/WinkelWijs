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

Nieuwe plaatsen of provincies toevoegen: `app/src/data/regios.json`.
Winkelgegevens komen van OpenStreetMap. De GitHub Action "Winkels bijwerken" haalt ze elke week (en na elke wijziging aan `regios.json`) op en bewaart ze in `app/public/data/winkels.json`; de app gebruikt dat bestand en vraagt alleen ontbrekende plaatsen live op.

## Hoe de app werkt

- Plaats en winkels worden één keer gevraagd en daarna op het toestel bewaard; aanpassen kan onder "Winkels".
- Bonnetjes worden op het toestel zelf gelezen met Tesseract (`app/src/lib/ocr.ts`); `app/src/lib/bonlezer.ts` haalt er artikelen, datum, winkel en totaal uit. Foto's worden niet verstuurd of bewaard.
- `npm run dev` en `npm run build` kopiëren de bestanden van Tesseract eerst naar `app/public/ocr` (niet in git).
- Bonnen staan in `localStorage` van de browser. Ze worden nog niet gedeeld tussen toestellen.

## Online zetten (Cloudflare Pages)

Gekoppeld aan Cloudflare Pages via de Git-integratie (zoals Livora): elke push naar `main` wordt automatisch gedeployed.
Instellingen: root directory `app`, build command `npm run build`, output directory `dist`.
GitHub Actions (`.github/workflows/ci.yml`) draait alleen tests en build.
