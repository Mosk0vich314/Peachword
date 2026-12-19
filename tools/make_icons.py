"""Disegna le icone dell'app da assets/src/insieme.png.  python tools/make_icons.py

Scrive in icons/: icon-192.png e icon-512.png (l'immagine intera), poi
maskable-512.png, con piu' sfondo attorno perche' Android la ritaglia a cerchio
o a quadrato stondato, e apple-180.png per l'iPhone.
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'icons')


def padded(im, margin):
    side = max(im.size)
    pad = int(side * margin)
    canvas = Image.new('RGB', (side + 2 * pad, side + 2 * pad), im.getpixel((4, 4)))
    canvas.paste(im, (pad + (side - im.width) // 2, pad + (side - im.height) // 2))
    return canvas


def main():
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(os.path.join(ROOT, 'assets', 'src', 'insieme.png')).convert('RGB')
    for name, size, margin in (('icon-192', 192, 0.0), ('icon-512', 512, 0.0), ('maskable-512', 512, 0.16), ('apple-180', 180, 0.04)):
        padded(im, margin).resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name + '.png'))
    print('icone scritte in icons/')


if __name__ == '__main__':
    main()
