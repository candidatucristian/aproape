"""Numele stațiilor vin din orarul oficial cu diacritice lipsă și prescurtări scrise în mai multe feluri. Le aduce la aceeași formă.
Se aplică la sfârșitul lui transport.py; se poate rula și singur: python tools/nume.py"""
import json, os, re
FARA = {'Piata': 'Piața', 'Brasov': 'Brașov', 'Cismigiu': 'Cișmigiu', 'Nationala': 'Națională', 'Timisoara': 'Timișoara', 'Foisorul': 'Foișorul', 'Margelelor': 'Mărgelelor', 'coborare': 'coborâre',
        'Barzesti': 'Bârzești', 'Ramnicu': 'Râmnicu', 'Stefan': 'Ștefan', 'Gimnaziala': 'Gimnazială', 'Gimnzială': 'Gimnazială', 'Balaceanca': 'Bălăceanca', 'Balotesti': 'Balotești', 'Ambulanta': 'Ambulanță',
        'Damaroaia': 'Dămăroaia', 'MIllo': 'Millo', 'Huwé': 'Huwe', 'ROCAR': 'Rocar', 'Dncb': 'DNCB', 'Dj': 'DJ', 'Dn1': 'DN1', 'Ii': 'II', 'De': 'de', 'Lascar': 'Lascăr',
        'Iesire': 'Ieșire', 'Politia': 'Poliția', 'Primaria': 'Primăria', 'Stefanestii': 'Ștefăneștii', 'Scoala': 'Școala', 'Rares': 'Rareș'}
def curat(n):
    n = n.translate(str.maketrans('şţŞŢ', 'șțȘȚ'))
    n = re.sub(r'\bC\.\s?[fF]\.\s?[rR]\.?|\bC[fF][rR]\b', 'C.F.R.', n)
    n = re.sub(r'\b[SȘ]os\.\s*', 'Șos. ', n); n = re.sub(r'\bBd\.?\s*(?=[A-ZȘȚÂÎĂ])', 'Bd. ', n); n = re.sub(r'\bsf\.\s*', 'Sf. ', n); n = re.sub(r'\b[Nn]r\.?\s*(?=\d)', 'nr. ', n); n = re.sub(r'\bI\.c\.', 'I.C.', n); n = re.sub(r'\bD\.g\.', 'D.G.', n)
    n = re.sub(r"(?<!^)\b\w+\b|^\w+\b", lambda m: FARA.get(m[0], m[0]) if not (m[0] == 'De' and m.start() == 0) else m[0], n)
    return re.sub(r'\s+', ' ', n).strip()
def aplica(d):
    S = json.load(open(f'{d}/statii.json')); L = json.load(open(f'{d}/linii.json')); k = 0
    def f(n):
        nonlocal k; c = curat(n); k += c != n; return c
    for s in S['statii']: s['n'] = f(s['n'])
    for s in L['st']: s[0] = f(s[0])
    for l in L['l']:
        for v in l['v']: v['d'] = f(v['d'])
    for n, x in (('statii', S), ('linii', L)): json.dump(x, open(f'{d}/{n}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    return k
if __name__ == '__main__': print(aplica(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'data')), 'nume îndreptate')
