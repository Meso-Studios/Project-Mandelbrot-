// SYSTEM 28 - The Planet Library. In the spirit of Borges' Library of Babel, but for worlds.
//
// An address is just a number. Written in base 65536 its digits walk through a chain of keyed permutations; each
// step yields 16 bits of a planet. Nothing is stored: address in, planet out. Because every step is a bijection,
// a library with enough addresses holds every describable planet exactly once, in an order nobody can predict.
// This file knows nothing about Earth, Jupiter or any other real world. (See targets.js for what we compare with.)
import { clamp, lerp } from '../core/units.js';
import { planetRadius, gravity, climate, insolation } from '../physics/planet.js';
import { AAS } from '../life/dna.js';

export const VERSION = 1;
const mul = Math.imul;
/** Running state after reading a digit: 2x32-bit avalanche */
export function advance(s, d) {
  let a = s[0], b = s[1]; a = mul(a ^ d, 0x9e3779b1); a ^= a >>> 15; b = mul(b + a | 0, 0x85ebca77); b ^= b >>> 13; a = mul(a ^ b, 0xc2b2ae3d); a ^= a >>> 16;
  return [a >>> 0, (b ^ mul(a, 0x27d4eb2f)) >>> 0];
}
export function start(salt) { return advance(advance([0x6d616e64, 0x656c6272], salt >>> 16), salt & 0xffff); }
/** Keys of the 16-bit permutation at this point of the walk */
export function keys(s) { const a = s[0], b = s[1]; return [a & 0xffff, (a >>> 16) | 1, (b & 0xffff) | 1, b >>> 16]; }
export function perm(x, k) { x = (x + k[0]) & 0xffff; x ^= x >>> 7; x = mul(x, k[1]) & 0xffff; x ^= x >>> 9; x = mul(x, k[2]) & 0xffff; x ^= x >>> 8; return (x + k[3]) & 0xffff; }
/** Past the end of the address, content is filled from the hash of the address itself */
function filler(s) { let st = s; return () => { st = advance(st, 0x5bd1); return st[1] & 0xffff; }; }

// ---- What a planet's words mean -------------------------------------------------------------------------
// Physical traits. `w` is how much each counts; ln = logarithmic scale. Bits are dealt out coarse to fine, always to
// the trait whose expected error is currently largest, so longer addresses pin every trait down evenly.
export const TRAIT = [
  { k: 'm', n: 'Mass', ln: 1, lo: 1e-4, hi: 5e3, w: 1, u: 'Earths' }, { k: 'puff', n: 'Density trim', ln: 1, lo: 0.7, hi: 1.4, w: 1, u: '' }, { k: 'env', n: 'Gas share', lo: 0, hi: 1, w: 0.7, u: '' },
  { k: 'S', n: 'Starlight', ln: 1, lo: 1e-4, hi: 3e3, w: 1, u: '× Earth' }, { k: 'Ms', n: 'Star mass', ln: 1, lo: 0.08, hi: 60, w: 1, u: 'Suns' }, { k: 'age', n: 'Age', lo: 0, hi: 13.8, w: 1, u: 'Gyr' },
  { k: 'P', n: 'Air pressure', ln: 1, lo: 1e-6, hi: 1e3, w: 1, u: 'bar' }, { k: 'O2', n: 'Oxygen', lo: 0, hi: 1, w: 1, u: '' }, { k: 'CO2', n: 'Carbon dioxide', ln: 1, lo: 1e-7, hi: 1, w: 0.5, u: '' },
  { k: 'water', n: 'Water', ln: 1, lo: 1e-7, hi: 1, w: 0.6, u: '' }, { k: 'rot', n: 'Day length', ln: 1, lo: 2, hi: 1e4, w: 1, u: 'h' }, { k: 'obliq', n: 'Axis tilt', lo: 0, hi: 180, w: 1, u: '°' },
  { k: 'ecc', n: 'Orbit stretch', lo: 0, hi: 0.9, w: 0.6, u: '' }, { k: 'moon', n: 'Largest moon', ln: 1, lo: 1e-10, hi: 0.1, w: 0.35, u: 'planets' }, { k: 'cmf', n: 'Iron core', lo: 0, hi: 0.9, w: 0.3, u: '' }, { k: 'CH4', n: 'Methane', ln: 1, lo: 1e-7, hi: 1, w: 0.2, u: '' },
];
const TB = 16; export const PWORDS = TRAIT.length;                                     // 16 traits x 16 bits = 16 words
export const span = (t) => (t.ln ? Math.log(t.hi / t.lo) : 1);
/** schedule[bit] = trait index, most useful bit first */
export const SCHED = (() => { const n = TRAIT.map(() => 0), out = []; for (let i = 0; i < PWORDS * 16; i++) { let b = -1, bv = -1; TRAIT.forEach((t, j) => { if (n[j] >= TB) return; const v = span(t) * t.w / 2 ** n[j]; if (v > bv) { bv = v; b = j; } }); out.push([b, TB - 1 - n[b]]); n[b]++; } return out; })();
export const fromU = (t, u) => (t.ln ? t.lo * Math.exp(span(t) * u) : t.lo + (t.hi - t.lo) * u);
export const toU = (t, v) => clamp(t.ln ? Math.log(clamp(v, t.lo, t.hi) / t.lo) / span(t) : (v - t.lo) / (t.hi - t.lo), 0, 1);

export const LMAX = 180, HI = 31, MAPWORDS = 1024 + ((LMAX + 1) ** 2 - 1024 + 1 >> 1);
export const sigmaL = (l) => 5.2 * Math.pow(l + 1, -1.32);                               // red-noise prior shared by all relief in the library
const S0 = 0.62;
export const NSP = 64, SPB = 32, NAMELEN = 22, BANDS = 96, NMOON = 8;
// Sections in address order. Coarse relief comes early so shorter addresses already get the continents.
export const SECTIONS = (() => {
  const s = [['phys', PWORDS], ['reliefA', 256], ['origin', 2], ['code', 32], ['genes', 82], ['species', NSP * SPB / 2], ['bands', BANDS * 3 / 2], ['wind', BANDS / 2], ['ring', 129], ['spots', 48], ['moons', NMOON * 10], ['reliefB', MAPWORDS - 256]];
  let o = 0; const m = {}; for (const [k, n] of s) { m[k] = { at: o, n }; o += n; } m.total = o; return m;
})();
export const WORDS = SECTIONS.total;

// Letters come from a chain that knows which letter tends to follow which, so random bits still read like Latin.
const ALPH = ' abcdefghijklmnopqrstuvwxyz.', VOW = new Set('aeiouy');
const NEXT = {
  ' ': 'cpsamtdbhlergnofviujqkwxzy', a: 'nrtlcsmudpbgieavxkhyowqzfj.', b: 'aroieulbsyctdhgkmnpfvwxzqj', c: 'aohieturyklcsnqdmpbfgvwxzj', d: 'eiaoruysdlnmghcbfkptvwxzqj', e: 'nrlstacumidpgoexbvftyhwkzqj.', f: 'eoailrufysnthcbdgkmpvwxzqj', g: 'aeinoruglyhsmtbcdfkpvwxzqj',
  h: 'aeiyorulmnstcbdfgkpvwxzqjh', i: 'nsacutolderpmvgbfxzkqihjyw.', j: 'auoeibcdfghklmnpqrstvwxyzj', k: 'aieolnrsuyhtkmwbcdfgpvxzqj', l: 'ioaeulypstcvdmbgfknhrwxzqj', m: 'aioeumpybnstlcdfghkrvwxzqj', n: 'atiseogudcnufykqvhjlmrpbwxz', o: 'nrslpmducotgbivfekhxyawzqj.', p: 'hoteairlupsyncdbfgkmvwxzqj',
  q: 'uabcdefghijklmnoprstvwxyzq', r: 'aiousetymcodbghnplrkvfqwxzj', s: ' taieupocshlymnkqrfbdgvwxzj', t: 'aeiorhusyltmcnbdfgkpvwxzqj', u: 'slrmnaticdepbgufvoxzkhyqjw.', v: 'aieourlsytnbcdfghkmpqvwxzj', w: 'aeiohlnrsytubcdfgkmpqvwxzj', x: 'aiyeotcpushxbdfgklmnqrvwzj', y: 'lmspcrtonadgxbefhikuvwzqj', z: 'aeioyuzhlmtbcdfgknpqrsvwxj', '.': ' abcdefghijklmnopqrstuvwxyz',
};
const LET = {}, LETN = 256;
for (const p of ALPH) {
  const list = [...NEXT[p]]; for (const c of ALPH) if (!list.includes(c) && c !== p) list.push(c); if (!list.includes(p)) list.push(p);
  if (p !== ' ' && p !== '.' && !list.slice(0, 9).includes(' ')) { list.splice(list.indexOf(' '), 1); list.splice(VOW.has(p) || 'smnrx'.includes(p) ? 5 : 14, 0, ' '); }
  const w = list.map((_, i) => Math.pow(i + 1.4, -1.25)), s = w.reduce((a, b) => a + b, 0), t = new Uint8Array(LETN); let k = 0, c = 0;
  const cnt = w.map((x) => Math.max(1, Math.round(x / s * (LETN - list.length)) + 0)); let tot = cnt.reduce((a, b) => a + b, 0); while (tot > LETN) { const i = cnt.indexOf(Math.max(...cnt)); cnt[i]--; tot--; } while (tot < LETN) { cnt[0]++; tot++; }
  for (let i = 0; i < list.length; i++) for (let j = 0; j < cnt[i]; j++) t[c++] = ALPH.indexOf(list[i]);
  LET[ALPH.indexOf(p)] = t;
}
/** Decode bytes to a name. '.' ends it. */
export function readName(get, n) { let p = 0, s = ''; for (let i = 0; i < n; i++) { p = LET[p][get(i)]; if (ALPH[p] === '.') break; s += ALPH[p]; } s = s.trim().replace(/ +/g, ' '); return s ? s[0].toUpperCase() + s.slice(1) : 'Unnamed'; }
export const letterAfter = (p, byte) => LET[p][byte];
export const letterIndex = (c) => ALPH.indexOf(c);
export const KINDS = ['Bacterium', 'Archaeon', 'Protist', 'Alga', 'Plant', 'Fungus', 'Soft animal', 'Arthropod', 'Mollusc', 'Fish', 'Amphibian or reptile', 'Dinosaur', 'Bird', 'Mammal'];
export const HABS = ['Sea', 'Fresh water', 'Land', 'Air'], DIETS = ['Light', 'Plants', 'Flesh', 'Remains', 'Both'];
export const FIELDS = [['kind', 14], ['mass', 0], ['hab', 4], ['limbs', 7], ['hue', 0], ['brain', 0], ['eyes', 9], ['first', 0], ['alive', 2], ['diet', 5]];   // 0 = full byte

// ---- Reading a planet out of words -----------------------------------------------------------------------
/** All words of the planet at `digits` (Uint16Array, least significant first) in the universe `salt`. */
export function readWords(digits, salt, from = 0, to = WORDS) {
  const out = new Uint16Array(WORDS); let s = start(salt), k = 0; const K = digits.length;
  for (; k < K && k < WORDS; k++) { out[k] = perm(digits[k], keys(s)); s = advance(s, digits[k]); }
  for (let j = WORDS; j < K; j++) s = advance(s, digits[j]);
  if (k < WORDS) { const f = filler(s); for (; k < WORDS; k++) out[k] = f(); }
  return out;
}
export function physFrom(words) {
  const raw = new Uint16Array(TRAIT.length); for (let i = 0; i < SCHED.length; i++) { const [t, b] = SCHED[i]; if (words[i >> 4] >> (15 - (i & 15)) & 1) raw[t] |= 1 << b; }
  const p = {}; TRAIT.forEach((t, i) => (p[t.k] = fromU(t, (raw[i] + 0.5) / 65536))); return p;
}
/** Turn raw traits into a full physical planet using the same physics as everywhere else. */
export function physical(q, k = 1, d = null) {
  const L = q.Ms < 0.43 ? 0.23 * q.Ms ** 2.3 : q.Ms < 2 ? q.Ms ** 4 : 1.4 * q.Ms ** 3.5, a = Math.sqrt(L / q.S), env = q.env < 0.35 ? 0 : (q.env - 0.35) / 0.65;
  const r = planetRadius({ m: q.m, cmf: q.cmf, water: q.water > 0.01 ? q.water : 0, env, F: q.S, age: 5 }) * q.puff, g = gravity(q.m, r), gas = env > 0.05;
  const O2 = q.O2 * q.P, CO2 = Math.min(q.CO2, 1 - q.O2) * q.P, CH4 = Math.min(q.CH4, 0.2) * q.P, N2 = Math.max(0, q.P - O2 - CO2 - CH4), Ts = 5772 * Math.pow(q.Ms, 0.55);
  const wat = q.water / 2.6e-4 * q.m / (r * r) * g / 9.81 / Math.max(q.m, 1e-6) * r * r;    // Earth oceans per unit area
  const c = gas ? { T: 278 * Math.pow(q.S, 0.25), Tmin: 0, Tmax: 0, ice: 0, vap: 0, P: 1000, liquid: false, bands: new Float64Array(24).fill(278 * q.S ** 0.25) }
    : climate({ S: q.S * 1361, gases: { N2, O2, CO2, CH4, H2: 0, Ar: 0 }, grav: g, obliq: q.obliq * Math.PI / 180, rotH: q.rot, ocean: 0.7, water: clamp(q.water / 2.6e-4, 0, 200), k, starT: Ts });
  return { ...q, env, gas, r, g, a, L, Ts, rho: 5.514 * q.m / r ** 3, N2, O2bar: O2, CO2bar: CO2, CH4bar: CH4, T: c.T, clim: c, year: 365.25 * Math.sqrt(a ** 3 / q.Ms) };
}
export function reliefCoef(words) {
  const A = SECTIONS.reliefA.at, B = SECTIONS.reliefB.at, w = (i) => words[i < 256 ? A + i : B + i - 256], n = (LMAX + 1) ** 2, c = new Float32Array(n); let i = 0;
  for (let l = 0; l <= LMAX; l++) { const s = sigmaL(l) * S0; for (let j = 0; j < 2 * l + 1; j++, i++) { let u; if (l <= HI) u = (w(i) + 0.5) / 65536; else { const k = i - 1024, v = w(1024 + (k >> 1)); u = ((k & 1 ? v >> 8 : v & 255) + 0.5) / 256; } c[i] = s * Math.log(u / (1 - u)); } }
  return c;
}
/** Spherical-harmonic synthesis onto an equirectangular grid. Value is asinh(height / 300 m). */
export function synthesise(c, W, H, L = LMAX) {
  const out = new Float32Array(W * H), cs = new Float64Array(W), sn = new Float64Array(W); for (let i = 0; i < W; i++) { const a = -Math.PI + (i + 0.5) / W * 2 * Math.PI; cs[i] = Math.cos(a); sn[i] = Math.sin(a); }
  const idx = (l, m, s) => l * l + (m ? 2 * m - 1 + s : 0), A = new Float64Array(L + 1), B = new Float64Array(L + 1);
  for (let y = 0; y < H; y++) {
    const x = -Math.sin(-Math.PI / 2 + (y + 0.5) / H * Math.PI) * -1, s = Math.sqrt(1 - x * x); let pmm = Math.sqrt(1 / (4 * Math.PI));
    for (let m = 0; m <= L; m++) {
      if (m) pmm *= s * Math.sqrt((2 * m + 1) / (2 * m)); let p0 = 0, p1 = pmm, a = 0, b = 0;
      for (let l = m; l <= L; l++) {
        if (l > m) { const f = Math.sqrt((4 * l * l - 1) / (l * l - m * m)), g = l - 1 > m ? Math.sqrt(((l - 1) ** 2 - m * m) / (4 * (l - 1) ** 2 - 1)) : 0, p2 = f * (x * p1 - g * p0); p0 = p1; p1 = p2; }
        a += p1 * c[idx(l, m, 0)]; if (m) b += p1 * c[idx(l, m, 1)];
      }
      const k = m ? Math.SQRT2 : 1; A[m] = a * k; B[m] = b * k;
    }
    for (let i = 0; i < W; i++) { let u = 1, v = 0, sum = A[0]; const ci = cs[i], si = sn[i]; for (let m = 1; m <= L; m++) { const t = u * ci - v * si; v = u * si + v * ci; u = t; sum += A[m] * u + B[m] * v; } out[y * W + i] = sum; }
  }
  return out;                                                                            // row 0 = south pole
}
export const unsquash = (f) => 300 * Math.sinh(clamp(f, -4.2, 4.2));                    // metres

export function lifeFrom(words) {
  const S = SECTIONS, byte = (sec, i) => { const v = words[S[sec].at + (i >> 1)]; return i & 1 ? v >> 8 : v & 255; };
  const code = Array.from({ length: 64 }, (_, i) => byte('code', i) % 21), bases = []; for (let i = 0; i < S.genes.n * 8; i++) bases.push(words[S.genes.at + (i >> 3)] >> (2 * (i & 7)) & 3);
  const species = [];
  for (let k = 0; k < NSP; k++) {
    const g = (i) => byte('species', k * SPB + i), f = {}; FIELDS.forEach(([n, m], i) => { const v = g(NAMELEN + i); f[n] = m ? v % m : v; });
    species.push({ name: readName(g, NAMELEN), kind: KINDS[f.kind], kindId: f.kind, logM: -16 + f.mass / 255 * 21.5, hab: f.hab, limbs: f.limbs, hue: f.hue / 255, brain: f.brain / 255, eyes: f.eyes, first: 4.3 * (f.first / 255) ** 2, alive: !!f.alive, diet: f.diet });
  }
  return { origin: [byte('origin', 0) % 6, byte('origin', 1) % 7, byte('origin', 2) % 10, byte('origin', 3) % 7], code, bases, species };
}
export function giantFrom(words) {
  const S = SECTIONS, b = (sec, i) => { const v = words[S[sec].at + (i >> 1)]; return i & 1 ? v >> 8 : v & 255; };
  const bands = Uint8Array.from({ length: BANDS * 3 }, (_, i) => b('bands', i)), wind = Float32Array.from({ length: BANDS }, (_, i) => (b('wind', i) - 128) * 4);
  const has = b('ring', 0) < 128, ring = { on: has, poly: b('ring', 1) % 9, in: 1.11, out: 2.27, opacity: Uint8Array.from({ length: 128 }, (_, i) => b('ring', 2 + i)), light: Uint8Array.from({ length: 128 }, (_, i) => b('ring', 130 + i)) };
  const spots = Array.from({ length: 12 }, (_, k) => { const g = (i) => b('spots', k * 8 + i); return { on: g(0) < 128, lat: g(1) / 255 * 180 - 90, lon: g(2) / 255 * 360 - 180, size: g(3) / 255 * 25, squash: 0.3 + g(4) / 255 * 0.7, rgb: [g(5), g(6), g(7)] }; });
  const moons = Array.from({ length: NMOON }, (_, k) => { const g = (i) => b('moons', k * 20 + i); return { on: g(14) < 128, name: readName(g, 14), m: 1e-9 * Math.pow(10, g(15) / 255 * 8), a: 1.5 * Math.pow(10, g(16) / 255 * 2.6), r: 1e-3 * Math.pow(10, g(17) / 255 * 3), hue: g(18) / 255, light: g(19) / 255 }; });
  return { bands, wind, ring, spots, moons };
}
export function readPlanet(digits, salt) { const words = readWords(digits, salt); return { words, phys: physical(physFrom(words)), life: lifeFrom(words), giant: giantFrom(words) }; }

// ---- Addresses ------------------------------------------------------------------------------------------
export function digitsOf(big, n) { const d = new Uint16Array(n); if (n > 400) { const h = big.toString(16).padStart(n * 4, '0'); for (let i = 0; i < n; i++) d[i] = parseInt(h.slice(h.length - 4 * (i + 1), h.length - 4 * i), 16); return d; } for (let i = 0; i < n; i++) { d[i] = Number(big & 0xffffn); big >>= 16n; } return d; }
export function bigOf(d) { let h = ''; for (let i = d.length - 1; i >= 0; i--) h += d[i].toString(16).padStart(4, '0'); return BigInt('0x' + (h || '0')); }
/** Size of a library: how many digits, and the range of the last one */
export function sizeOf(N) { let k = 0, m = N - 1n; const hex = m.toString(16); k = Math.ceil(hex.length / 4); const top = Number(BigInt('0x' + hex.slice(0, hex.length - 4 * (k - 1)))) + 1; return { k, top }; }
export const FULL = 1n << BigInt(16 * WORDS);
