"""Curăță adresele locurilor: „Nr, Șoseaua Orhideelor 46” devine „Șos. Orhideelor 46”, fără bloc, scară, etaj sau cod.
Folosit de date.py; rulat singur, curăță public/data/locuri.json."""
import json, os, re

TIP = [(r'bulevardul|bulevard|bld|blv|bvd|bdul|b-dul|bd|bv', 'Bd.'), (r'strada|str', 'Str.'), (r'[șsş]oseaua|[șsş]os|sos', 'Șos.'), (r'calea', 'Calea'), (r'pia[țtţ]a|p-ta', 'Piața'), (r'splaiul|spl', 'Splaiul'),
       (r'aleea|al', 'Aleea'), (r'intrarea|intr|int', 'Intr.'), (r'drumul', 'Drumul'), (r'prelungirea|prel', 'Prel.'), (r'fund[ăa]tura', 'Fundătura'), (r'pasajul|pasaj', 'Pasajul')]
NUMAI = '|'.join(t for t, _ in TIP)
CUV = re.compile(rf'^(?:{NUMAI})(?:\.\s*|\s+|$)', re.I)
NR = r'\d+\s?[A-Za-z]?(?:\s?[-–/]\s?\d+\s?[A-Za-z]?)?'
# de aici încolo e vorba de bloc, scară, etaj: nu ajută pe hartă
REST = re.compile(r'[\s,;(-]+(?:bl|bloc|blocul|sc|scara|et|etaj|etajul|ap|apt|apartament|apartamentul|apartment|parter|interfon|int(?=\.?\s*\d)|spa[țt]iu|spa[țt]iul|corp|corpul|mezanin|demisol|subsol|cod|camera|cam|tronson|lot|unit|floor|ground|sector|sectorul|jude[țt])(?:\b|(?=\d)).*$', re.I)
# „Str. Mihail Sebastian 88C Centru Comercial”: după număr nu mai e adresă
DUPA = re.compile(r'(\s\d+[A-Za-z]?(?:\s?-\s?\d+[A-Za-z]?)?)\s*(?:[-(/.]\s|\(|(?:complex|centru|centrul|in|la|zona|reper|col[tț]|langa|lângă|vis|dist|vulcan|bragadiru)\b).*$', re.I)
GOL = re.compile(rf'^(?:nr|no|numarul|num[ăa]rul|f\.?n|fara numar|n/?a|-|bucure[șs]ti|bucharest|bucuresti|romania|rom[âa]nia|ilfov|jud\.? ilfov|sector(?:ul)?\s*\d?|s\d|0\d{{5}}|{NUMAI})\.?$', re.I)

def tip(s):
    m = CUV.match(s)
    if not m or not s[m.end():].strip(): return None
    cuv = m.group(0).strip().rstrip('.').lower()
    return next(n for t, n in TIP if re.fullmatch(t, cuv)), s[m.end():].strip()

def mare(s):
    """STRADA COL. IOSIF ALBU → Col. Iosif Albu; ghencea → Ghencea"""
    def c(w):
        if re.match(r'^\d', w) or len(w) < 2: return w.upper() if re.match(r'^\d+[a-z]$', w) else w
        if w.lower() in ('cel', 'de', 'din', 'la', 'și', 'si', 'lui', 'cu', 'pe'): return w.lower()
        return re.sub(r'(^|[-.„"(])(\w)', lambda m: m[1] + m[2].upper(), w.lower()) if w.isupper() and not re.fullmatch(r'[IVXLC]+\.?', w) else w[0].upper() + w[1:]
    return ' '.join(c(w) for w in s.split())

def curata(a):
    a = re.sub(r'\s+', ' ', a.replace('ş', 'ș').replace('ţ', 'ț').replace('Ş', 'Ș').replace('Ţ', 'Ț')).strip(' ,.;')
    strada = numar = None; alte = []
    for i, t in enumerate(re.split(r'[,;]', a)):
        t = re.sub(r'\b(?:nr|no)\b\.?\s*(?=\d)', '', t, flags=re.I); t = re.sub(r'[\s,]+(?:nr|no)\.?$', '', t, flags=re.I)
        t = REST.sub('', ' ' + t).strip(' .-–:')
        if not t or GOL.match(t): continue
        if re.fullmatch(NR, t): numar = numar or re.sub(r'\s', '', t).upper(); continue
        m = re.fullmatch(rf'({NR})\s+(.+)', t); n0 = None
        if m and tip(m[2]): n0, t = re.sub(r'\s', '', m[1]).upper(), m[2]
        q = tip(DUPA.sub(r'\1', re.sub(r'\s+street\b', '', t, flags=re.I)))
        if q:
            # „Strada, Drumul Valea Largă, Prelungirea Ghencea 24A”: câștigă cea cu număr
            q = (q[0], mare(q[1]) + (f' {n0}' if n0 and not re.search(r'\s\d', q[1]) else ''))
            if not strada or (not re.search(r'\s\d', strada[1]) and re.search(r'\s\d', q[1])): strada = q
        elif len(re.sub(r'[^A-Za-zĂÂÎȘȚăâîșț]', '', t)) >= 4: alte.append(mare(t))
    if strada:
        r = f'{strada[0]} {strada[1]}'
        if not re.search(r'\s\d', r):
            if numar: r += ' ' + numar
            elif alte and len(alte[0]) < 34: r = f'{alte[0]}, {r}'
        return r
    r = alte[0] if alte and len(alte[0]) <= 40 else ''; return f'{r} {numar}' if r and numar and not re.search(r'\d', r) else r

if __name__ == '__main__':
    f = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'locuri.json'); d = json.load(open(f)); v = d['a']; n = [curata(x) for x in v]
    print(sum(a != b for a, b in zip(v, n)), 'adrese schimbate,', sum(1 for a, b in zip(v, n) if a and not b), 'golite, din', len(v))
    if '--proba' not in os.sys.argv: d['a'] = n; json.dump(d, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
