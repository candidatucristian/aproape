"""Scrie graful străzilor cât mai strâns: diferențe față de vecin în loc de numere întregi (1,6 MB → 0,9 MB), fără nicio pierdere.
Folosit de date.py și auto.py; rulat singur, strânge fișierele din formatul vechi aflate în public/data."""
import gzip, math, os, struct, sys
from array import array

MAGIC = 0x41505234
def _nr(v):  # numere cu semn, din 7 în 7 biți
    o = bytearray()
    for x in v:
        x = -2 * x - 1 if x < 0 else 2 * x
        while x > 127: o.append(x & 127 | 128); x >>= 7
        o.append(x)
    return bytes(o)
_dif = lambda a: (a[i] - (a[i - 1] if i else 0) for i in range(len(a)))
def _doua(v, semn):  # întâi toți octeții de jos, apoi toți cei de sus: se arhivează mai bine
    z = [(-2 * x - 1 if x < 0 else 2 * x) if semn else x for x in v]; assert max(z, default=0) < 65536; return bytes(x & 255 for x in z) + bytes(x >> 8 for x in z)
def strange(raw, scara, octeti):
    """raw = formatul vechi; scara = unități de lungime pe metru; octeti = câte coloane de un octet are la sfârșit"""
    auto = octeti == 2; h = struct.unpack_from('<5I', raw); n, m, k, r = h[1], h[2], h[3], h[4] if auto else 0; o = 20 if auto else 16
    def ia(c, cate):
        nonlocal o; a = array(c); a.frombytes(raw[o:o + cate * a.itemsize]); o += cate * a.itemsize; return a
    u, v, go = ia('I', m), ia('I', m), ia('I', m + 1); R = ia('I', 2 * r); xy, gp = ia('h', 2 * n), ia('h', 2 * k); L, nume = ia('H', m), ia('H', m); rest = raw[o:]; assert len(rest) == m * octeti and go[0] == 0 and go[m] == k
    gx, gy, dl = [], [], []
    for e in range(m):
        x, y, s = xy[2 * u[e]], xy[2 * u[e] + 1], 0.0
        for i in range(go[e], go[e + 1]): a, b = gp[2 * i], gp[2 * i + 1]; gx.append(a - x); gy.append(b - y); s += math.sqrt((a - x) ** 2 + (b - y) ** 2); x, y = a, b
        a, b = xy[2 * v[e]], xy[2 * v[e] + 1]; s += math.sqrt((a - x) ** 2 + (b - y) ** 2); dl.append(L[e] - math.floor(s * scara / 2 + .5))
    return struct.pack('<5I', MAGIC, n, m, k, r) + _nr(_dif(u)) + _nr(v[e] - u[e] for e in range(m)) + _nr(go[e + 1] - go[e] for e in range(m)) + _nr(_dif(R)) + _nr(gx) + _nr(gy) + _nr(dl) + _doua(_dif(xy[0::2]), True) + _doua(_dif(xy[1::2]), True) + _doua(nume, False) + rest

if __name__ == '__main__':
    D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'data')
    for f, scara, octeti in (('graf.bin.gz', 10, 1), ('auto.bin.gz', 2, 2)):
        c = os.path.join(D, f); z = open(c, 'rb').read(); raw = gzip.decompress(z)
        if struct.unpack_from('<I', raw)[0] == MAGIC: print(f, 'e deja strâns'); continue
        t = gzip.compress(strange(raw, scara, octeti), 9, mtime=0); open(c, 'wb').write(t); print(f, len(z) // 1024, 'KB →', len(t) // 1024, 'KB')
