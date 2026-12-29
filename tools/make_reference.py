"""Builds data/reference.json and data/earth-relief.bin: the FACT SHEETS a found planet is graded against.
Nothing here is used to generate planets. Sources: NOAA ETOPO (20 arc-minute relief), published zonal photo maps.
usage: python3 tools/make_reference.py etopo20.npz images_dir out_dir"""
import sys, json, numpy as np
from PIL import Image
src, imgs, out = sys.argv[1:4]
L = 180
d = np.load(src); z, la, lo = d['z'][:, :-1], d['la'], (d['lo'][:-1] % 360)
order = np.argsort((lo + 180) % 360); lon = (((lo + 180) % 360) - 180)[order]; z = z[:, order]
f = np.arcsinh(z / 300.0)                                   # squeeze heights so coastlines carry the weight
x = np.sin(np.radians(la)); w = np.cos(np.radians(la)); w = w / w.sum() * 2
ph = np.radians(lon); nlon = len(lon)
C = np.cos(np.outer(np.arange(L + 1), ph)); S = np.sin(np.outer(np.arange(L + 1), ph))
def legendre(m, x):
    """fully normalised P_lm for l = m..L; rows l, columns x"""
    P = np.zeros((L + 1 - m, len(x))); p = np.full(len(x), np.sqrt(1 / (4 * np.pi)))
    s = np.sqrt(1 - x * x)
    for k in range(1, m + 1): p = p * s * np.sqrt((2 * k + 1) / (2 * k))
    P[0] = p
    if L > m: P[1] = x * np.sqrt(2 * m + 3) * p
    for l in range(m + 2, L + 1):
        a = np.sqrt((4 * l * l - 1) / (l * l - m * m)); b = np.sqrt(((l - 1) ** 2 - m * m) / (4 * (l - 1) ** 2 - 1))
        P[l - m] = a * (x * P[l - m - 1] - b * P[l - m - 2])
    return P
Ps = [legendre(m, x) for m in range(L + 1)]
def analyse(g):
    a = np.zeros((L + 1, L + 1)); b = np.zeros((L + 1, L + 1))
    gc = g @ C.T * (2 * np.pi / nlon); gs = g @ S.T * (2 * np.pi / nlon)
    for m in range(L + 1):
        k = 1 if m == 0 else np.sqrt(2)
        a[m:, m] = k * Ps[m] @ (w * gc[:, m]); b[m:, m] = k * Ps[m] @ (w * gs[:, m])
    return a, b
def synth(a, b):
    g = np.zeros((len(x), nlon))
    for m in range(L + 1):
        k = 1 if m == 0 else np.sqrt(2)
        g += np.outer(k * (Ps[m].T @ a[m:, m]), C[m]) + np.outer(k * (Ps[m].T @ b[m:, m]), S[m])
    return g
a, b = analyse(f)
for _ in range(3):
    da, db = analyse(f - synth(a, b)); a += da; b += db
W = w[:, None] * np.ones_like(f)
for it in range(60):                                        # spend the limited detail on getting shorelines right
    r = synth(a, b); bad = (r > 0) != (f > 0)
    da, db = analyse(np.where(bad, np.sign(f) * 0.12 - r, 0)); a += 1.6 * da; b += 1.6 * db
r = synth(a, b)
print('L', L, 'land/sea agreement %.4f' % ((W * ((r > 0) == (f > 0))).sum() / W.sum()), 'rms', np.sqrt((W * (r - f) ** 2).sum() / W.sum()))
var = np.array([(a[l, :l + 1] ** 2 + b[l, :l + 1] ** 2).sum() / (2 * l + 1) for l in range(L + 1)])
print('degree rms', [round(float(np.sqrt(v)), 4) for v in var[[0, 1, 2, 3, 5, 10, 20, 40, 80, 160, 180]]])
# Prior used by the library for EVERY planet: one power law, no Earth-specific shape
sig = lambda l: 5.2 * (l + 1.0) ** -1.32
worst = max(abs(np.r_[a[l, :l + 1], b[l, 1:l + 1]]).max() / sig(l) for l in range(L + 1)); print('largest coefficient / sigma', worst)
s0 = 0.62; HI = 31; code = bytearray()                      # degrees up to HI get 16 bits, the rest 8
def put(v, l):
    n = 65536 if l <= HI else 256
    q = int(np.clip(np.floor(n / (1 + np.exp(-v / (sig(l) * s0)))), 0, n - 1)); code.extend(q.to_bytes(2, 'little') if l <= HI else bytes([q]))
    u = (q + .5) / n; return np.log(u / (1 - u)) * s0 * sig(l)
qa = np.zeros_like(a); qb = np.zeros_like(b)
for l in range(L + 1):
    for m in range(l + 1):
        qa[l, m] = put(a[l, m], l)
        if m: qb[l, m] = put(b[l, m], l)
open(out + '/earth-relief.bin', 'wb').write(code); print('bytes', len(code))
r = synth(qa, qb); print('after coding: land/sea agreement %.4f' % ((W * ((r > 0) == (f > 0))).sum() / W.sum()), 'corr', np.corrcoef(r.ravel(), f.ravel())[0, 1])
# A plain land/height grid for independent grading (2 degree cells, metres / 50)
gy, gx = 90, 180; lat_i = ((la + 90) / 180 * gy).astype(int).clip(0, gy - 1); lon_i = ((lon + 180) / 360 * gx).astype(int).clip(0, gx - 1)
G = np.zeros((gy, gx)); N = np.zeros((gy, gx)); np.add.at(G, (lat_i[:, None], lon_i[None, :]), z); np.add.at(N, (lat_i[:, None], lon_i[None, :]), 1); G /= N
ref = {'earthGrid': {'w': gx, 'h': gy, 'unit': 50, 'data': np.clip(np.round(G / 50), -200, 200).astype(int).ravel().tolist()}}
B = 96
for n in ['jupiter', 'saturn', 'uranus', 'neptune']:
    im = np.asarray(Image.open(f'{imgs}/{n}map.jpg').convert('RGB'), float); h = im.shape[0]
    rows = [im[int(k * h / B):max(int(k * h / B) + 1, int((k + 1) * h / B))].mean((0, 1)) for k in range(B)]
    ref[n] = {'bands': np.round(rows[::-1]).astype(int).ravel().tolist()}                       # south to north
im = np.asarray(Image.open(f'{imgs}/saturnringcolor.jpg').convert('L'), float).mean(0); im = im / im.max()
R = np.linspace(1.11, 2.27, 128); tau = np.select([R < 1.239, R < 1.527, R < 1.951, R < 2.027, R < 2.27], [0.02, 0.12, 1.6, 0.12, 0.55], 0); tau[abs(R - 2.214) < 0.006] = 0.01
br = np.interp(np.linspace(0, 1, 128), np.linspace(0, 1, len(im)), im)
ref['saturn']['ring'] = {'in': 1.11, 'out': 2.27, 'opacity': np.round(255 * (1 - np.exp(-tau * (0.75 + 0.5 * br)))).astype(int).tolist(), 'light': np.round(255 * br).astype(int).tolist()}
json.dump(ref, open(out + '/reference.json', 'w'), separators=(',', ':'))
