#!/usr/bin/env python3
"""Rebuild app/molecules.js from PubChem. Only needed if you want to regenerate it.

    python3 build_data.py CACHE_DIR

Downloads (or reuses) the 2D and 3D records, converts the neutral PubChem
molecules to their main form at pH 7.4, checks the chemistry, writes app/molecules.js.
"""
import json, math, sys, time, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
NAMES = dict(G='glycine', A='L-alanine', V='L-valine', L='L-leucine', I='L-isoleucine',
             M='L-methionine', P='L-proline', F='L-phenylalanine', W='L-tryptophan',
             Y='L-tyrosine', S='L-serine', T='L-threonine', C='L-cysteine',
             N='L-asparagine', Q='L-glutamine', D='L-aspartic acid', E='L-glutamic acid',
             K='L-lysine', R='L-arginine', H='L-histidine')
CHARGE = dict(D=-1, E=-1, K=1, R=1)          # net charge at pH 7.4; all others 0
MASS = dict(H=1.008, C=12.011, N=14.007, O=15.999, S=32.06)
VALENCE = dict(H=1, C=4, N=3, O=2, S=2)

sub = lambda a, b: [x - y for x, y in zip(a, b)]
dot = lambda a, b: sum(x * y for x, y in zip(a, b))
def unit(a):
    n = math.sqrt(dot(a, a)); return [x / n for x in a]
def cross(a, b):
    return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]

def get(cache, name, kind):
    path = cache / f"{name.replace(' ', '%20')}.{'json' if kind == 'json' else kind + '.sdf'}"
    if not path.exists():
        tail = ('property/MolecularFormula,MolecularWeight/JSON' if kind == 'json'
                else f'SDF?record_type={kind}')
        url = ('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/'
               f'{urllib.parse.quote(name)}/{tail}')
        path.write_bytes(urllib.request.urlopen(url, timeout=30).read())
        time.sleep(0.25)                     # PubChem asks for at most 5 requests/s
    return path.read_text()

def sdf(text):
    L = text.splitlines()
    na, nb = int(L[3][:3]), int(L[3][3:6])
    atoms = [([float(l[:10]), float(l[10:20]), float(l[20:30])], l[31:34].strip())
             for l in L[4:4+na]]
    bonds = [[int(l[:3])-1, int(l[3:6])-1, int(l[6:9]), int(l[9:12] or 0)]
             for l in L[4+na:4+na+nb]]
    return atoms, bonds

class Mol:
    def __init__(s, text):
        atoms, bonds = sdf(text)
        s.xyz = [a[0] for a in atoms]; s.el = [a[1] for a in atoms]
        s.q = [0] * len(atoms); s.bonds = [b[:3] for b in bonds]
    def nb(s, i): return [b if a == i else a for a, b, _ in s.bonds if i in (a, b)]
    def bond(s, i, j): return next(b for b in s.bonds if {i, j} == {b[0], b[1]})
    def hs(s, i): return [j for j in s.nb(i) if s.el[j] == 'H']
    def add_h(s, i, length=1.02):
        """Place an H opposite the sum of the existing bonds."""
        v = [0, 0, 0]
        for j in s.nb(i): v = [a + b for a, b in zip(v, unit(sub(s.xyz[j], s.xyz[i])))]
        s.xyz.append([p - length * d for p, d in zip(s.xyz[i], unit(v))])
        s.el.append('H'); s.q.append(0); s.bonds.append([i, len(s.el)-1, 1])
    def drop(s, k):
        del s.xyz[k], s.el[k], s.q[k]
        s.bonds = [[a-(a > k), b-(b > k), o] for a, b, o in s.bonds if k not in (a, b)]

def acids(m):
    return [i for i, e in enumerate(m.el)
            if e == 'C' and sum(m.el[j] == 'O' for j in m.nb(i)) == 2]

def physiological(m, code):
    """COOH -> COO-, amine -> NH3+, and the usual side-chain states."""
    for c in acids(m):
        o = next(j for j in m.nb(c) if m.el[j] == 'O' and m.hs(j))
        m.q[o] = -1; m.drop(m.hs(o)[0])
    ca = next(i for i, e in enumerate(m.el) if e == 'C'
              and any(m.el[j] == 'N' for j in m.nb(i)) and any(j in acids(m) for j in m.nb(i)))
    n = next(j for j in m.nb(ca) if m.el[j] == 'N')
    m.add_h(n); m.q[n] = 1
    if code == 'K':
        nz = next(i for i, e in enumerate(m.el) if e == 'N' and i != n)
        m.add_h(nz); m.q[nz] = 1
    if code == 'R':                          # guanidine -> guanidinium
        cz = next(i for i, e in enumerate(m.el) if e == 'C'
                  and sum(m.el[j] == 'N' for j in m.nb(i)) == 3)
        ne = next(j for j in m.nb(cz) if m.bond(cz, j)[2] == 2)
        nh = next(j for j in m.nb(cz) if j != ne)
        m.bond(cz, ne)[2] = 1; m.bond(cz, nh)[2] = 2; m.q[nh] = 1
        m.add_h(ne, 1.01)
    if code == 'H':                          # PubChem stores N-delta-H; N-epsilon-H dominates
        ring = [i for i, e in enumerate(m.el) if e == 'N' and i != n]
        nd = next(i for i in ring if m.hs(i))
        ne = next(i for i in ring if i != nd)
        ce = next(j for j in m.nb(nd) if j in m.nb(ne))
        m.bond(nd, ce)[2] = 2; m.bond(ce, ne)[2] = 1
        m.drop(m.hs(nd)[0]); m.add_h(ne, 1.01)
    return ca, n

def side_chain(m, ca, n):
    c = next(j for j in m.nb(ca) if j in acids(m))
    back = {ca, n, c, *m.hs(ca), *m.hs(n), *(j for j in m.nb(c) if m.el[j] == 'O')}
    if len(m.hs(ca)) == 2: back.remove(m.hs(ca)[1])      # glycine: its side chain is an H
    return c, [int(i not in back) for i in range(len(m.el))]

def principal(points):
    """Eigenvectors of the covariance matrix, largest first (Jacobi)."""
    A = [[sum(p[i]*p[j] for p in points) for j in range(3)] for i in range(3)]
    V = [[float(i == j) for j in range(3)] for i in range(3)]
    for _ in range(60):
        p, q = max(((0, 1), (0, 2), (1, 2)), key=lambda k: abs(A[k[0]][k[1]]))
        if abs(A[p][q]) < 1e-12: break
        t = 0.5 * math.atan2(2*A[p][q], A[q][q]-A[p][p]); c, s = math.cos(t), math.sin(t)
        for M in (A, V):
            for r in M: r[p], r[q] = c*r[p]-s*r[q], s*r[p]+c*r[q]
        A[p], A[q] = ([c*x-s*y for x, y in zip(A[p], A[q])],
                      [s*x+c*y for x, y in zip(A[p], A[q])])
    order = sorted(range(3), key=lambda i: -A[i][i])
    return [[V[r][i] for r in range(3)] for i in order]

def orient(m, side):
    """Centre it, long axis vertical, side chain up, flattest face to the viewer."""
    heavy = [i for i, e in enumerate(m.el) if e != 'H']
    mid = [sum(m.xyz[i][d] for i in heavy)/len(heavy) for d in range(3)]
    m.xyz = [sub(p, mid) for p in m.xyz]
    up, right, _ = principal([m.xyz[i] for i in heavy])
    s = [dot(m.xyz[i], up) for i in range(len(m.el)) if side[i]]
    b = [dot(m.xyz[i], up) for i in range(len(m.el)) if not side[i]]
    if sum(s)/len(s) < sum(b)/len(b): up = [-x for x in up]
    out = cross(right, up)                   # right-handed, so chirality survives
    m.xyz = [[dot(p, right), dot(p, up), dot(p, out)] for p in m.xyz]

def check(m, code, ca, n, c, side, props):
    f = lambda e: m.el.count(e)
    q = sum(m.q); assert q == CHARGE.get(code, 0), (code, 'charge', q)
    neutral = {e: f(e) for e in MASS}; neutral['H'] -= q
    mass = sum(MASS[e]*k for e, k in neutral.items())
    assert abs(mass - float(props['MolecularWeight'])) < .03, (code, mass)
    for i, e in enumerate(m.el):
        order = sum(o for a, b, o in m.bonds if i in (a, b))
        assert order == VALENCE[e] + m.q[i], (code, i, e, order)
    for a, b, _ in m.bonds:
        d = math.dist(m.xyz[a], m.xyz[b]); assert .94 < d < 1.9, (code, a, b, d)
    for i in range(len(m.el)):
        for j in range(i):
            assert math.dist(m.xyz[i], m.xyz[j]) > .94, (code, 'clash', i, j)
    if code != 'G':                          # CORN rule: every one must be L
        cb = next(j for j in m.nb(ca) if m.el[j] == 'C' and j != c)
        v = [sub(m.xyz[j], m.xyz[ca]) for j in (c, cb, n)]
        assert dot(cross(v[0], v[1]), v[2]) > 0, (code, 'is not L')

def main():
    cache = Path(sys.argv[1]); cache.mkdir(parents=True, exist_ok=True)
    out = {}
    for code, name in NAMES.items():
        props = json.loads(get(cache, name, 'json'))['PropertyTable']['Properties'][0]
        m = Mol(get(cache, name, '3d')); flat, fb = sdf(get(cache, name, '2d'))
        heavy = sum(e != 'H' for e in m.el)
        pairs = lambda B: {frozenset(b[:2]) for b in B if max(b[:2]) < heavy}
        assert [a[1] for a in flat[:heavy]] == m.el[:heavy] and pairs(fb) == pairs(m.bonds), code
        ca, n = physiological(m, code); c, side = side_chain(m, ca, n)
        orient(m, side); check(m, code, ca, n, c, side, props)
        stereo = [[a, b, 'wedge' if s == 1 else 'hash', flat[b][0][:2] if b >= heavy else None]
                  for a, b, _, s in fb if s in (1, 6)]
        out[code] = dict(
            cid=props['CID'], formula=props['MolecularFormula'], mass=props['MolecularWeight'],
            el=''.join(m.el), xyz=[[round(x, 3) for x in p] for p in m.xyz],
            bonds=m.bonds, side=side, q=m.q, ca=ca, n=n, c=c, heavy=heavy,
            flat=[a[0][:2] for a in flat[:heavy]], stereo=stereo)
        print(code, props['MolecularFormula'], 'atoms', len(m.el), 'charge', sum(m.q),
              'stereo', [(s[2], 'H' if s[3] else m.el[s[1]]) for s in stereo])
    (HERE / 'app' / 'molecules.js').write_text(
        '// Generated by build_data.py from PubChem (public domain). Do not edit.\n'
        'const MOLECULES = ' + json.dumps(out, separators=(',', ':')) + ';\n')

main()
