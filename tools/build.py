"""Mette dentro index.html le parole e i gatti.  python tools/build.py

Riscrive due righe dello script, WORDS_RAW e CATS_RAW, e nient'altro.
- le parole vengono da words/dict5.txt, dict6.txt, sol5.txt, sol6.txt
  (li scrive build_words.py), concatenate senza separatori;
- i gatti da assets/cats/*.png (li scrive cut_cats.py), salvati come WebP in base64 alla loro
  misura (420 px): rimpicciolirli li faceva vedere sgranati sui telefoni.
"""
import base64, io, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'index.html')
CATS = ['peachu', 'gomu', 'insieme', 'vittoria', 'sconfitta_gomu', 'sconfitta_peachu', 'attesa']


def words(name):
    with io.open(os.path.join(ROOT, 'words', name + '.txt'), encoding='utf-8') as f:
        return ''.join(l.strip() for l in f)


def cat(name):
    im = Image.open(os.path.join(ROOT, 'assets', 'cats', name + '.png')).convert('RGBA')
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=90)
    return base64.b64encode(buf.getvalue()).decode('ascii')


def main():
    html = io.open(HTML, encoding='utf-8').read()
    w = "const WORDS_RAW = {d5:'%s',d6:'%s',s5:'%s',s6:'%s'};\n" % tuple(words(n) for n in ('dict5', 'dict6', 'sol5', 'sol6'))
    c = 'const CATS_RAW = {' + ','.join("%s:'%s'" % (n, cat(n)) for n in CATS) + '};\n'
    for name, line in (('WORDS_RAW', w), ('CATS_RAW', c)):
        html, hits = re.subn(r'const %s = .*?;\n' % name, lambda _: line, html, count=1)
        if not hits:
            sys.exit('non ho trovato la riga %s in index.html' % name)
    io.open(HTML, 'w', encoding='utf-8', newline='\n').write(html)
    print('index.html: %d byte' % len(html.encode('utf-8')))


if __name__ == '__main__':
    main()
