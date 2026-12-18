"""Controlla gli elenchi ricavati in words/.  python tools/test_words.py"""
import io, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.join(ROOT, 'words')
fails = []


def check(cond, msg):
    if not cond:
        fails.append(msg)


def load(path):
    with io.open(path, encoding='utf-8') as f:
        return [l.strip() for l in f if l.strip() and not l.startswith('#')]


def main():
    bad = set(load(os.path.join(W, 'raw', 'lista_badwords.txt')))
    banned = set(load(os.path.join(W, 'banned.txt')))
    must_dict = {5: ['mondo', 'sotto', 'gatto', 'amore', 'penso'], 6: ['lavoro', 'figlio', 'parole', 'grazie', 'mangio']}
    must_sol = {5: ['mondo'], 6: ['lavoro']}
    never_sol = {5: ['night', 'sofia', 'farci', 'dando'], 6: ['george', 'online', 'usarlo', 'stando']}
    for n in (5, 6):
        try:
            d = load(os.path.join(W, 'dict%d.txt' % n))
            s = load(os.path.join(W, 'sol%d.txt' % n))
        except IOError as e:
            check(False, 'manca un file: %s' % e)
            continue
        rx = re.compile('^[a-z]{%d}$' % n)
        for name, lst in (('dict', d), ('sol', s)):
            check(all(rx.match(w) for w in lst), '%s%d: righe che non sono %d lettere a-z' % (name, n, n))
            check(len(lst) == len(set(lst)), '%s%d: doppioni' % (name, n))
            check(lst == sorted(lst), '%s%d: non ordinato' % (name, n))
        ds = set(d)
        check(set(s) <= ds, 'sol%d non sta tutto in dict%d' % (n, n))
        check(not (set(s) & bad), 'sol%d contiene parolacce: %s' % (n, sorted(set(s) & bad)[:5]))
        check(not (set(s) & banned), 'sol%d contiene parole vietate: %s' % (n, sorted(set(s) & banned)[:5]))
        for w in must_dict[n]:
            check(w in ds, '%s manca da dict%d' % (w, n))
        for w in must_sol[n]:
            check(w in s, '%s manca da sol%d' % (w, n))
        for w in never_sol[n]:
            check(w not in s, '%s non deve stare in sol%d' % (w, n))
        check(len(s) >= 500, 'sol%d ha solo %d parole' % (n, len(s)))
        print('%d lettere: dizionario %d, soluzioni %d' % (n, len(d), len(s)))
    for m in fails:
        print('FALLITO:', m)
    print('parole:', 'OK' if not fails else '%d prove fallite' % len(fails))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
