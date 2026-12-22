"""Maakt alle logo- en icoonbestanden uit één tekening.

Nodig: pip install fonttools brotli playwright, een Chromium (playwright install chromium, of het pad in CHROMIUM)
en `npm ci` in app/ (voor het lettertype).
Gebruik: python merk/maak.py
"""
import os
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from playwright.sync_api import sync_playwright

MERK = Path(__file__).parent
PUBLIC = MERK.parent / 'app/public'
RES = MERK / 'android/res'
LETTER = MERK.parent / 'app/node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2'
GROEN, GEEL, WIT = '#0f5b43', '#ffd84d', '#ffffff'

# Tekening op het raster van Android (108 x 108, veilige cirkel met straal 33 rond het midden).
BOVEN = [32, 40.8, 49.6, 58.4, 67.2, 76]
ONDER = [24, 36, 48, 60, 72, 84]


def baan(i):
    return f'M{BOVEN[i]} 32H{BOVEN[i + 1]}L{ONDER[i + 1]} 47v1a6 6 0 0 1-12 0v-1z'


GELE_BANEN = ''.join(baan(i) for i in (0, 2, 4))
WITTE_BANEN = ''.join(baan(i) for i in (1, 3))
# Wit vlak achter de banen, zodat er geen groene haarlijntjes tussen zitten.
VULLING = 'M33 32H75L83 47H25z'
W = 'M34 61l8.5 19L54 63l11.5 17L74 61'
W_LIJN = 8.5


def tekening():
    return (
        f'<path d="{VULLING}{WITTE_BANEN}" fill="{WIT}"/><path d="{GELE_BANEN}" fill="{GEEL}"/>'
        f'<path d="{W}" fill="none" stroke="{WIT}" stroke-width="{W_LIJN}" stroke-linecap="round" stroke-linejoin="round"/>'
    )


def icoon(marge, straal=0):
    """Vierkant icoon; marge is wat er van het raster van 108 aan elke kant af gaat."""
    maat = 108 - 2 * marge
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{marge} {marge} {maat} {maat}">'
        f'<rect x="{marge}" y="{marge}" width="{maat}" height="{maat}" rx="{straal}" fill="{GROEN}"/>{tekening()}</svg>'
    )


def woordmerk(kleur):
    """Icoon met de naam ernaast, letters omgezet naar vormen."""
    font = instantiateVariableFont(TTFont(LETTER), {'wght': 700})
    glyphs, cmap, schaal = font.getGlyphSet(), font.getBestCmap(), 54 / font['head'].unitsPerEm
    pen, x = SVGPathPen(glyphs, ntos=lambda n: f'{n:.2f}'.rstrip('0').rstrip('.')), 90
    for teken in 'WinkelWijs':
        g = glyphs[cmap[ord(teken)]]
        g.draw(TransformPen(pen, (schaal, 0, 0, -schaal, x, 54)))
        x += g.width * schaal
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {x + 2:.0f} 72" role="img" aria-label="WinkelWijs">'
        f'<rect width="72" height="72" rx="16" fill="{GROEN}"/><g transform="translate(-18 -18)">{tekening()}</g>'
        f'<path d="{pen.getCommands()}" fill="{kleur}"/></svg>'
    )


def vector(paden):
    regels = '\n'.join('    <path ' + ' '.join(f'android:{k}="{v}"' for k, v in p.items()) + ' />' for p in paden)
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
        '    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n'
        f'{regels}\n</vector>\n'
    )


def schrijf(pad, tekst):
    pad.parent.mkdir(parents=True, exist_ok=True)
    pad.write_text(tekst, encoding='utf-8')


def main():
    schrijf(PUBLIC / 'favicon.svg', icoon(18, 16) + '\n')
    schrijf(MERK / 'logo.svg', icoon(18, 16) + '\n')
    schrijf(MERK / 'logo-met-naam.svg', woordmerk(GROEN) + '\n')
    schrijf(MERK / 'logo-met-naam-wit.svg', woordmerk(WIT) + '\n')

    w = {'pathData': W, 'strokeColor': WIT, 'strokeWidth': W_LIJN, 'strokeLineCap': 'round', 'strokeLineJoin': 'round'}
    schrijf(RES / 'drawable/ic_launcher_foreground.xml', vector([
        {'pathData': VULLING + WITTE_BANEN, 'fillColor': WIT}, {'pathData': GELE_BANEN, 'fillColor': GEEL}, w]))
    # Eénkleurig icoon (Android 13+): het systeem kiest zelf de kleur.
    schrijf(RES / 'drawable/ic_launcher_monochrome.xml', vector([
        {'pathData': WITTE_BANEN, 'fillColor': WIT, 'fillAlpha': 0.45}, {'pathData': GELE_BANEN, 'fillColor': WIT}, w]))
    schrijf(RES / 'values/ic_launcher_background.xml',
            f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{GROEN}</color>\n</resources>\n')
    adaptief = (
        '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background" />\n'
        '    <foreground android:drawable="@drawable/ic_launcher_foreground" />\n'
        '    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n</adaptive-icon>\n'
    )
    for naam in ('ic_launcher', 'ic_launcher_round'):
        schrijf(RES / f'mipmap-anydpi-v26/{naam}.xml', adaptief)

    pngs = [
        (PUBLIC / 'icoon-192.png', icoon(18, 16), 192),
        (PUBLIC / 'icoon-512.png', icoon(18, 16), 512),
        (PUBLIC / 'icoon-maskeerbaar-512.png', icoon(12), 512),  # tekening binnen 80% van de breedte
        (PUBLIC / 'apple-touch-icon.png', icoon(15), 180),
        (MERK / 'android/play-store-512.png', icoon(15), 512),
    ]
    for map_, maat in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        pngs.append((RES / f'mipmap-{map_}/ic_launcher.png', icoon(18, 16), maat))
        pngs.append((RES / f'mipmap-{map_}/ic_launcher_round.png', icoon(18, 36), maat))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        pagina = browser.new_page()
        for pad, svg, maat in pngs:
            pad.parent.mkdir(parents=True, exist_ok=True)
            pagina.set_viewport_size({'width': maat, 'height': maat})
            pagina.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{maat}px}}</style>{svg}')
            pagina.screenshot(path=pad, omit_background=True)
        browser.close()


if __name__ == '__main__':
    main()
