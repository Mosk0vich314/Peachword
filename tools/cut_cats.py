"""Ritaglia i gatti tondi dalle carte sorgente.  python tools/cut_cats.py

Legge assets/cards-src/ (carte 298x464 copiate da PeachUNO) e scrive
assets/cats/<nome>.png, 280x280 (la misura del ritaglio: di piu' la carta non ne ha) con trasparenza fuori dal cerchio, piu' un
provino da guardare. Ogni voce e' (carta, centro x, centro y, raggio): il
raggio va tenuto stretto abbastanza da lasciare fuori il bordo bianco dell'ovale.
"""
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'cards-src')
OUT = os.path.join(ROOT, 'assets', 'cats')
SIZE = 280
CATS = {
    'peachu':    ('rev_blue', 149, 232, 138),
    'gomu':      ('rev_red', 149, 232, 138),
    'insieme':   ('n5_red', 149, 232, 140),
    'vittoria':  ('n8_red', 149, 232, 142),
    'sconfitta': ('draw4_c', 138, 285, 100),
    'attesa':    ('n9_blue', 149, 232, 140),
}


PALE = {'blue': (201, 217, 250), 'red': (251, 215, 215)}


def near(im, colour, tol):
    """Maschera dei pixel entro tol dal colore dato."""
    r, g, b = ImageChops.difference(im, Image.new('RGB', im.size, colour)).split()
    worst = ImageChops.lighter(ImageChops.lighter(r, g), b)      # il canale che si scosta di piu'
    return worst.point(lambda v: 255 if v < tol else 0)


RING_FROM = ['rev_red', 'n2_red', 'n9_blue']     # carte col gatto grigio: li' il bordo bianco si riconosce senza dubbi
_ring = None


def frame(card):
    """(colore chiaro, maschera del colore pieno, maschera del bordo bianco) di una carta.

    Il bordo bianco dell'ovale si trova allargandosi a macchia d'olio dal colore
    pieno, passando solo su pixel bianchi e senza allontanarsi piu' di una
    dozzina di pixel."""
    rgb = Image.open(os.path.join(SRC, card + '.png')).convert('RGB')
    m_full = near(rgb, rgb.getpixel((149, 30)), 22)
    white = near(rgb, (255, 255, 255), 20)
    band = m_full.filter(ImageFilter.MaxFilter(25))
    reach = ImageChops.multiply(m_full.filter(ImageFilter.MaxFilter(5)), white)
    for _ in range(12):
        reach = ImageChops.multiply(ImageChops.multiply(reach.filter(ImageFilter.MaxFilter(3)), white), band)
    return rgb, m_full, reach


def ring():
    """Dove sta il bordo bianco dell'ovale: e' stampato uguale su tutte le carte,
    quindi lo si prende da quelle dove non ci sono dubbi e lo si usa per le altre.
    Senza questo, sulle carte dove il gatto bianco tocca il bordo la macchia
    entrava nel pelo e ne mangiava i margini."""
    global _ring
    if _ring is None:
        for c in RING_FROM:
            r = frame(c)[2]
            _ring = r if _ring is None else ImageChops.lighter(_ring, r)
        _ring = _ring.filter(ImageFilter.MaxFilter(7))        # le scansioni sono storte di qualche pixel
    return _ring


def flatten(im, card):
    """Toglie la cornice della carta: il colore pieno attorno all'ovale e il bordo
    bianco dell'ovale diventano del colore chiaro dell'interno, cosi' il gatto
    resta su un fondo unito. Le carte scure (+4) restano come sono."""
    pale = PALE.get(card.split('_')[-1])
    if not pale:
        return im
    rgb, m_full, reach = frame(card)
    kill = ImageChops.lighter(m_full, ImageChops.multiply(reach, ring())).filter(ImageFilter.MaxFilter(3))
    out = rgb.copy()
    out.paste(pale, (0, 0), kill)
    return out.convert('RGBA')


def cut(card, cx, cy, r):
    im = flatten(Image.open(os.path.join(SRC, card + '.png')).convert('RGBA'), card)
    im = im.crop((cx - r, cy - r, cx + r, cy + r)).resize((SIZE, SIZE), Image.LANCZOS)
    mask = Image.new('L', (SIZE * 4, SIZE * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
    im.putalpha(mask.resize((SIZE, SIZE), Image.LANCZOS))
    return im


def main():
    sheet = Image.new('RGB', (10 + (SIZE + 10) * len(CATS), SIZE + 20), (59, 46, 79))
    for i, (name, spec) in enumerate(CATS.items()):
        im = cut(*spec)
        im.save(os.path.join(OUT, name + '.png'))
        sheet.paste(im, (10 + i * (SIZE + 10), 10), im)
    sheet.save(os.path.join(OUT, 'provino.png'))
    print('gatti:', ' '.join(CATS))


if __name__ == '__main__':
    main()
