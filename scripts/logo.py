"""Maakt het logo van à point: public/favicon.svg en public/icon.svg.

Gebruik: python3 scripts/logo.py && node scripts/logo-png.mjs   (dat tweede script maakt de PNG's en het deelplaatje)

Het logo is een strakke kleine letter à: een ronde a (ring en stok) in wit op Edammer-rood, met als accent een
kaaspuntje in Goudse-geel, met dikte en gaatjes. À point is kaas die precies rijp is; het puntje is het accent.
Alles is meetkunde op een vlak van 512 bij 512, zodat het ook op 16 pixels scherp blijft.
"""
import math

RED, GOLD, SIDE, EYE, WHITE = '#c8102e', '#f6c445', '#d99a12', '#e0a91e', '#ffffff'


def mark(letter):
    """De à zelf, zonder achtergrond: <g> met de letter in kleur `letter` en het gele kaaspuntje."""
    tip = (262, 170)
    ang = math.radians(36)  # het accent loopt schuin omlaag naar rechts, zoals een accent grave
    u = (math.cos(ang), math.sin(ang))
    n = (-u[1], u[0])
    lengte, half, dik = 152, 46, 24
    c = (tip[0] - lengte * u[0], tip[1] - lengte * u[1])
    a = (c[0] + half * n[0], c[1] + half * n[1])
    b = (c[0] - half * n[0], c[1] - half * n[1])

    def op(f, s):
        return (c[0] + f * lengte * u[0] + s * n[0], c[1] + f * lengte * u[1] + s * n[1])

    f = lambda x: f'{x:.1f}'.rstrip('0').rstrip('.')
    bovenkant = f'M{f(a[0])} {f(a[1])}L{tip[0]} {tip[1]}L{f(b[0])} {f(b[1])}Z'
    zijkant = f'M{f(a[0])} {f(a[1])}L{tip[0]} {tip[1]}L{tip[0]} {tip[1] + dik}L{f(a[0])} {f(a[1] + dik)}Z'
    gaten = ''.join(f'<circle cx="{f(x)}" cy="{f(y)}" r="{r}" fill="{EYE}"/>'
                    for (x, y), r in ((op(0.40, -2), 13), (op(0.17, -24), 7), (op(0.13, 18), 5)))
    return (f'<g transform="translate(256 256) scale(0.88) translate(-236 -248)">'
            f'<circle cx="236" cy="318" r="84" fill="none" stroke="{letter}" stroke-width="56"/>'
            f'<rect x="292" y="206" width="56" height="224" fill="{letter}"/>'
            f'<path d="{zijkant}" fill="{SIDE}"/><path d="{bovenkant}" fill="{GOLD}"/>{gaten}</g>')


def svg(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{body}</svg>\n'


# Favicon: afgeronde tegel. App-icoon: vol vlak (het besturingssysteem rondt zelf af; ook 'maskable', het teken
# blijft binnen de veilige cirkel van 80%).
open('public/favicon.svg', 'w').write(svg(f'<rect width="512" height="512" rx="112" fill="{RED}"/>{mark(WHITE)}'))
open('public/icon.svg', 'w').write(svg(f'<rect width="512" height="512" fill="{RED}"/>{mark(WHITE)}'))
print('public/favicon.svg en public/icon.svg geschreven')
