"""Ritaglia i gatti tondi dalle carte sorgente.  python tools/cut_cats.py

Legge assets/cards-src/ (carte 298x464 copiate da PeachUNO) e scrive
assets/cats/<nome>.png, 420x420. Le carte sono piccole (298x464, e i fogli
originali non hanno di piu'): il ritaglio copre circa 280 pixel, quindi qui lo
si ingrandisce con cura invece di lasciarlo fare al telefono con trasparenza fuori dal cerchio, piu' un
provino da guardare. Ogni voce e' (carta, centro x, centro y, raggio): il
raggio va tenuto stretto abbastanza da lasciare fuori il bordo bianco dell'ovale.
"""
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'cards-src')
OUT = os.path.join(ROOT, 'assets', 'cats')
SIZE = 420
K = 3            # si lavora sulla carta ingrandita 3 volte: i bordi ritoccati vengono lisci invece che a scalini
CATS = {
    'peachu':    ('rev_blue', 149, 232, 138),
    'gomu':      ('rev_red', 149, 232, 138),
    'attesa':    ('n9_blue', 149, 232, 140),
}


PALE = {'blue': (201, 217, 250), 'red': (251, 215, 215)}


def grow(mask, px):
    """Allarga una maschera di px pixel (a passi, che e' piu' svelto di un filtro enorme)."""
    while px > 0:
        step = min(px, 7)
        mask = mask.filter(ImageFilter.MaxFilter(2 * step + 1))
        px -= step
    return mask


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
    rgb = rgb.resize((rgb.width * K, rgb.height * K), Image.LANCZOS)
    m_full = near(rgb, rgb.getpixel((149 * K, 30 * K)), 22)
    white = near(rgb, (255, 255, 255), 20)
    band = grow(m_full, 12 * K)
    reach = ImageChops.multiply(grow(m_full, 2 * K), white)
    for _ in range(12):
        reach = ImageChops.multiply(ImageChops.multiply(grow(reach, K), white), band)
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
        _ring = grow(_ring, 3 * K)        # le scansioni sono storte di qualche pixel
    return _ring


KEEP_RING = {'n5_red'}     # qui il gatto bianco sta sopra il bordo dell'ovale: toglierlo rovina il pelo


def outside(card):
    """Maschera di cio' che sta fuori dai gatti: si parte dall'angolo della carta
    e ci si allarga senza attraversare i contorni scuri. Serve a non scambiare
    per bordo dell'ovale il pelo bianco del gatto che gli passa davanti."""
    wall = grow(ink(card).point(lambda v: 255 if v > 100 else 0), K)      # un po' piu' spesso: chiude i buchini del tratto
    ImageDraw.floodfill(wall, (2, 2), 128)
    return grow(wall.point(lambda v: 255 if v == 128 else 0), K)


def flatten(im, card):
    """Toglie la cornice della carta: il colore pieno attorno all'ovale e il bordo
    bianco dell'ovale diventano del colore chiaro dell'interno, cosi' il gatto
    resta su un fondo unito. Le carte scure (+4) restano come sono."""
    pale = PALE.get(card.split('_')[-1])
    if not pale:
        return im.resize((im.width * K, im.height * K), Image.LANCZOS)
    rgb, m_full, reach = frame(card)
    edge = Image.new('L', rgb.size, 0) if card in KEEP_RING else ImageChops.multiply(ImageChops.multiply(reach, ring()), outside(card))
    kill = grow(ImageChops.lighter(m_full, edge), K)
    kill = kill.filter(ImageFilter.GaussianBlur(K * 0.5))      # bordo sfumato, non a scalini
    out = rgb.copy()
    out.paste(pale, (0, 0), kill)
    return out.convert('RGBA')


INK = (62, 22, 20)      # il marrone scuro dei contorni


def ramp(a, b):
    """Tabella per point(): 0 fino ad a, 255 da b in poi (anche con a > b, a scendere)."""
    return lambda v: int(255 * min(1.0, max(0.0, (v - a) / (b - a))))


def ink(card):
    """Maschera dei contorni scuri, alla scala ingrandita.

    Sulle carte i contorni sono larghi un pixel o due e la compressione li ha
    resi a tratti grigi e a tratti interrotti: ingranditi, tremolano. Qui si
    cercano i tratti sottili piu' scuri di cio' che hanno attorno (chiusura
    meno immagine), piu' le zone proprio nere come gli occhi; la maschera si
    ingrandisce, si sfuma e si taglia a soglia, cosi' il tratto esce liscio e
    di spessore costante, e lo si ripassa a colore pieno."""
    grey = Image.open(os.path.join(SRC, card + '.png')).convert('L')
    closed = grey.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    thin = ImageChops.subtract(closed, grey).point(ramp(25, 70))
    thin = ImageChops.multiply(thin, grey.point(ramp(170, 120)))     # solo dove e' scuro davvero: non le pieghe chiare
    m = ImageChops.lighter(thin, grey.point(ramp(80, 40)))
    m = m.resize((grey.width * K, grey.height * K), Image.BICUBIC).filter(ImageFilter.GaussianBlur(K * 0.55))
    return m.point(ramp(70, 150)).filter(ImageFilter.GaussianBlur(K * 0.2))


def cut(card, cx, cy, r):
    im = flatten(Image.open(os.path.join(SRC, card + '.png')).convert('RGBA'), card)
    im.paste(INK + (255,), (0, 0), ink(card))
    im = im.crop(((cx - r) * K, (cy - r) * K, (cx + r) * K, (cy + r) * K)).resize((SIZE, SIZE), Image.LANCZOS)
    mask = Image.new('L', (SIZE * 4, SIZE * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
    im.putalpha(mask.resize((SIZE, SIZE), Image.LANCZOS))
    return im


# Immagini date da Andrea, gia' senza cornice: si allarga solo un po' lo sfondo
# (del suo stesso colore) perche' il cerchio non tagli le orecchie.
# Il terzo valore, se c'e', e' il riquadro (x0, y0, x1, y1) in millesimi del lato
# da tenere prima di tutto il resto. Il quarto dice di scambiare i colori dei
# due gatti: nella sconfitta viene bagnato chi ha scritto l'ultima riga, quindi
# serve la stessa scena una volta col grigio sotto e una col bianco.
PHOTOS = {
    'insieme': ('insieme.png', 0.10),
    'vittoria': ('vittoria.jpg', 0.0),
    'sconfitta_gomu': ('sconfitta.jpg', 0.0, (30, 95, 930, 995)),
    'sconfitta_peachu': ('sconfitta.jpg', 0.0, (30, 95, 930, 995), True),
}

LINE = np.array([70., 35., 18.])        # il contorno dei gatti in sconfitta.jpg
GREY = np.array([192., 181., 175.])     # il pelo grigio
WHITE = np.array([254., 254., 254.])    # il pelo bianco


def repaint(a, old, new, where, gamma=1.0):
    """Ridipinge il pelo dal colore old al colore new, solo dentro where.

    Ogni pixel del pelo sta sulla linea fra il contorno e il colore del pelo
    (in mezzo ci sono i bordi sfumati e le ombre): si misura a che punto della
    linea sta e lo si rimette allo stesso punto della linea verso il colore
    nuovo. I pixel lontani dalla linea (guance, acqua, idrante, fondo) non si
    toccano. gamma sotto 1 schiarisce le ombre, che sul bianco sarebbero cupe."""
    d = old - LINE
    t = np.clip(((a - LINE) @ d) / (d @ d), 0, 1.15)
    dist = np.linalg.norm(a - (LINE + t[..., None] * d), axis=2)
    w = np.clip(1 - (dist - 12) / 14, 0, 1) * where
    target = LINE + (np.clip(t, 0, 1) ** gamma)[..., None] * (new - LINE)
    return a + w[..., None] * (target - a)


def swap_cats(im):
    """sconfitta.jpg col gatto bianco al posto del grigio e viceversa."""
    a = np.asarray(im, float)
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    x, y = x * 1000.0 / w, y * 1000.0 / h
    top = ((x < 430) & (y < 390)) | ((x < 390) & (y < 493))      # il gatto con l'idrante; tutto il resto e' quello bagnato
    out = repaint(a, GREY, WHITE, ~top, 0.6)
    out = out + top[..., None] * (repaint(a, WHITE, GREY, top) - a)
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8'))


def cut_photo(name, margin, box=None, swap=False):
    im = Image.open(os.path.join(ROOT, 'assets', 'src', name)).convert('RGB')
    if swap:
        im = swap_cats(im)
    if box:
        im = im.crop(tuple(int(v * (im.width if i % 2 == 0 else im.height) / 1000) for i, v in enumerate(box)))
    side = max(im.size)
    pad = int(side * margin)
    canvas = Image.new('RGB', (side + 2 * pad, side + 2 * pad), im.getpixel((4, 4)))
    canvas.paste(im, (pad + (side - im.width) // 2, pad + (side - im.height) // 2))
    out = canvas.resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (SIZE * 4, SIZE * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
    out.putalpha(mask.resize((SIZE, SIZE), Image.LANCZOS))
    return out


def main():
    todo = [(n, lambda s=s: cut(*s)) for n, s in CATS.items()] + [(n, lambda s=s: cut_photo(*s)) for n, s in PHOTOS.items()]
    sheet = Image.new('RGB', (10 + (SIZE + 10) * len(todo), SIZE + 20), (59, 46, 79))
    for i, (name, make) in enumerate(todo):
        im = make()
        im.save(os.path.join(OUT, name + '.png'))
        sheet.paste(im, (10 + i * (SIZE + 10), 10), im)
    sheet.save(os.path.join(OUT, 'provino.png'))
    print('gatti:', ' '.join(n for n, _ in todo))


if __name__ == '__main__':
    main()
