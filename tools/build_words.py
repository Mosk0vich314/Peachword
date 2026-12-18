"""Ricava gli elenchi del gioco dai file scaricati.  python tools/build_words.py

words/raw/ non si tocca mai: qui si legge soltanto, e si scrive in words/.

- dict5.txt, dict6.txt: i tentativi che il gioco accetta. Sono l'unione degli
  elenchi di napolux/paroleitaliane piu' words/extra.txt, tenendo solo le parole
  fatte di lettere a-z (quindi niente accenti).
- sol5.txt, sol6.txt: le parole che il gioco puo' scegliere come segrete. Sono le
  parole del dizionario che stanno fra le prime TOP di it_50k.txt (le piu'
  frequenti nei sottotitoli), meno lista_badwords.txt e meno words/banned.txt.
"""
import io, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.join(ROOT, 'words')
RAW = os.path.join(W, 'raw')
DICTS = ['660000_parole_italiane.txt', '280000_parole_italiane.txt',
         '60000_parole_italiane.txt', '1000_parole_italiane_comuni.txt']
TOP = 7000


def load(path):
    with io.open(path, encoding='utf-8') as f:
        return [l.strip().lower() for l in f if l.strip() and not l.startswith('#')]


def main():
    words = set(load(os.path.join(W, 'extra.txt')))
    for f in DICTS:
        words |= set(load(os.path.join(RAW, f)))
    freq = [l.split(' ')[0] for l in load(os.path.join(RAW, 'it_50k.txt'))][:TOP]
    no = set(load(os.path.join(RAW, 'lista_badwords.txt'))) | set(load(os.path.join(W, 'banned.txt')))
    for n in (5, 6):
        rx = re.compile('^[a-z]{%d}$' % n)
        d = sorted(w for w in words if rx.match(w))
        ds = set(d)
        s = sorted(set(w for w in freq if w in ds and w not in no))
        for name, lst in (('dict', d), ('sol', s)):
            with io.open(os.path.join(W, '%s%d.txt' % (name, n)), 'w', encoding='utf-8', newline='\n') as f:
                f.write('\n'.join(lst) + '\n')
        print('%d lettere: dizionario %d, soluzioni %d' % (n, len(d), len(s)))


if __name__ == '__main__':
    main()
