// FACT SHEETS. What the real planets look like, so a found planet can be graded. The library never sees this file.
import * as Lib from './library.js';
import { AAS, AA } from '../life/dna.js';
import { clamp } from '../core/units.js';

// name | kind | log10 kg | place | limb pairs | hue | mind | eyes | first seen (billion yr ago) | alive | diet
const LIFE = `Escherichia coli|0|-15|2|0|.1|0|0|.1|1|3
Prochlorococcus|0|-15.8|0|0|.4|0|0|2.4|1|0
Thermus aquaticus|0|-15|1|0|.12|0|0|1.5|1|3
Methanopyrus kandleri|1|-15|0|0|.08|0|0|3.4|1|0
Amoeba proteus|2|-8|1|0|.6|0|0|.7|1|2
Emiliania huxleyi|3|-12|0|0|.5|0|0|.0003|1|0
Macrocystis pyrifera|3|2|0|0|.14|0|0|.02|1|0
Marchantia polymorpha|4|-3|2|0|.3|0|0|.4|1|0
Sequoia sempervirens|4|5.5|2|0|.3|0|0|.02|1|0
Quercus robur|4|4|2|0|.28|0|0|.01|1|0
Zea mays|4|0|2|0|.2|0|0|.00009|1|0
Oryza sativa|4|-1.5|2|0|.22|0|0|.00009|1|0
Rosa canina|4|.7|2|0|.95|0|0|.005|1|0
Welwitschia mirabilis|4|1.5|2|0|.25|0|0|.1|1|0
Nepenthes rajah|4|.5|2|0|.02|0|0|.03|1|0
Ginkgo biloba|4|4|2|0|.17|0|0|.17|1|0
Prototaxites loganii|5|3|2|0|.08|0|0|.42|0|3
Amanita muscaria|5|-1|2|0|.01|0|0|.005|1|3
Penicillium notatum|5|-9|2|0|.42|0|0|.07|1|3
Aurelia aurita|6|-.7|0|0|.6|.02|8|.5|1|2
Dickinsonia costata|6|0|0|0|.9|0|0|.56|0|3
Hydra vulgaris|6|-6|1|0|.3|.01|0|.06|1|2
Lumbricus terrestris|6|-2.3|2|0|.98|.04|0|.05|1|3
Anomalocaris|7|0|0|6|.05|.1|2|.51|0|2
Elrathia kingii|7|-2.5|0|6|.08|.05|2|.505|0|3
Limulus polyphemus|7|.5|0|6|.1|.06|8|.02|1|2
Apis mellifera|7|-4|3|3|.12|.2|5|.003|1|1
Danaus plexippus|7|-3.3|3|3|.07|.1|2|.002|1|1
Meganeura monyi|7|-.8|3|3|.4|.1|5|.3|0|2
Arthropleura armata|7|1.7|2|6|.06|.05|2|.33|0|1
Scorpio maurus|7|-2|2|4|.12|.06|8|.02|1|2
Homarus gammarus|7|.3|0|5|.6|.1|2|.05|1|4
Octopus vulgaris|8|.9|0|4|.04|.55|2|.02|1|2
Architeuthis dux|8|2.3|0|5|.99|.4|2|.02|1|2
Nautilus pompilius|8|0|0|6|.06|.12|2|.03|1|3
Helix pomatia|8|-1.6|2|0|.1|.05|2|.02|1|1
Dunkleosteus terrelli|9|3|0|1|.55|.15|2|.37|0|2
Carcharodon carcharias|9|3|0|2|.58|.3|2|.006|1|2
Otodus megalodon|9|4.7|0|2|.58|.3|2|.023|0|2
Latimeria chalumnae|9|1.9|0|2|.62|.15|2|.08|1|2
Salmo salar|9|.7|1|2|.55|.2|2|.006|1|2
Hippocampus kuda|9|-2|0|1|.13|.15|2|.01|1|2
Tiktaalik roseae|10|1.5|1|2|.2|.15|2|.375|0|2
Rana temporaria|10|-1.6|1|2|.2|.15|2|.004|1|2
Dimetrodon limbatus|10|2.2|2|2|.05|.15|2|.29|0|2
Crocodylus niloticus|10|2.6|1|2|.2|.25|2|.005|1|2
Chelonia mydas|10|2.2|0|2|.3|.2|2|.03|1|1
Ophiophagus hannah|10|.8|2|0|.18|.25|2|.005|1|2
Tyrannosaurus rex|11|3.9|2|2|.1|.35|2|.068|0|2
Triceratops horridus|11|3.9|2|2|.09|.2|2|.068|0|1
Argentinosaurus|11|4.85|2|2|.08|.15|2|.095|0|1
Velociraptor|11|1.2|2|2|.07|.4|2|.075|0|2
Archaeopteryx|11|0|3|2|.7|.35|2|.15|0|2
Aptenodytes forsteri|12|1.5|0|2|.6|.4|2|.003|1|2
Corvus corax|12|.1|3|2|.7|.75|2|.002|1|4
Raphus cucullatus|12|1.1|2|2|.1|.35|2|.02|0|1
Balaenoptera musculus|13|5.1|0|1|.6|.65|2|.0015|1|2
Loxodonta africana|13|3.7|2|2|.08|.8|2|.0015|1|1
Panthera tigris|13|2.3|2|2|.07|.55|2|.002|1|2
Canis lupus|13|1.6|2|2|.1|.6|2|.0008|1|2
Pan troglodytes|13|1.7|2|2|.05|.88|2|.002|1|4
Mammuthus primigenius|13|3.8|2|2|.06|.75|2|.0004|0|1
Ornithorhynchus|13|.2|1|2|.07|.35|2|.0001|1|2
Homo sapiens|13|1.8|2|2|.07|1|2|.0003|1|4`;
export const parseLife = () => LIFE.split('\n').map((l) => { const [name, ...n] = l.split('|'); const v = n.map(Number); return { name, kind: v[0], logM: v[1], hab: v[2], limbs: v[3], hue: v[4], brain: v[5], eyes: v[6], first: v[7], alive: v[8], diet: v[9] }; });
// Two human genes, coding strands: insulin (INS) and cytochrome c (CYCS)
export const GENES = {
  INS: 'ATGGCCCTGTGGATGCGCCTCCTGCCCCTGCTGGCGCTGCTGGCCCTCTGGGGACCTGACCCAGCCGCAGCCTTTGTGAACCAACACCTGTGCGGCTCACACCTGGTGGAAGCTCTCTACCTAGTGTGCGGGGAACGAGGCTTCTTCTACACACCCAAGACCCGCCGGGAGGCAGAGGACCTGCAGGTGGGGCAGGTGGAGCTGGGCGGGGGCCCTGGTGCAGGCAGCCTGCAGCCCTTGGCCCTGGAGGGGTCCCTGCAGAAGCGTGGCATTGTGGAACAATGCTGTACCAGCATCTGCTCCCTCTACCAGCTGGAGAACTACTGCAACTAG',
  CYCS: 'ATGGGTGATGTTGAGAAAGGCAAGAAGATTTTTATTATGAAGTGTTCCCAGTGCCACACCGTTGAAAAGGGAGGCAAGCACAAGACTGGGCCAAATCTCCATGGTCTCTTTGGGCGGAAGACAGGTCAGGCCCCTGGATACTCTTACACAGCCGCCAATAAGAACAAAGGCATCATCTGGGGAGAGGATACACTGATGGAGTATTTGGAGAATCCCAAGAAGTACATCCCTGGAACAAAAATGATCTTTGTCGGCATTAAGAAGAAGGAAGAAAGGGCAGACTTAATAGCTTATCTCAAAAAAGCTACTAATGAGTAA',
};
// Standard code, codons ordered ACGT
const TCAG = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG', ORD = 'TCAG', ACGT = 'ACGT';
export const standardCode = () => Array.from({ length: 64 }, (_, i) => { const t = [i >> 4, i >> 2 & 3, i & 3].map((x) => ORD.indexOf(ACGT[x])), a = TCAG[t[0] * 16 + t[1] * 4 + t[2]]; return a === '*' ? 20 : AAS.indexOf(a); });
export const translate = (dna, code = standardCode()) => { let s = ''; for (let i = 0; i + 2 < dna.length; i += 3) { const c = ACGT.indexOf(dna[i]) * 16 + ACGT.indexOf(dna[i + 1]) * 4 + ACGT.indexOf(dna[i + 2]), a = code[c]; if (a === 20) break; s += AAS[a]; } return s; };

const base = { puff: 1, env: 0.1, Ms: 1, age: 4.543, O2: 0.0001, CO2: 1e-6, water: 1e-7, obliq: 0, ecc: 0, moon: 1e-10, cmf: 0.3, CH4: 1e-7 };
const giantEnv = (e) => 0.35 + 0.65 * e;
export const SHEETS = {
  earth: { name: 'Earth', phys: { m: 1, S: 1, P: 1.013, O2: 0.2095, CO2: 4.2e-4, CH4: 1.9e-6, water: 2.6e-4, rot: 23.934, obliq: 23.44, ecc: 0.0167, moon: 0.0123, cmf: 0.325 }, r: 1, relief: true, life: true },
  jupiter: { name: 'Jupiter', phys: { m: 317.83, S: 0.03697, P: 1000, env: giantEnv(0.92), CH4: 3e-3, water: 5e-3, rot: 9.925, obliq: 3.13, ecc: 0.0489, moon: 7.8e-5, cmf: 0.02 }, r: 10.973, giant: 'jupiter' },
  saturn: { name: 'Saturn', phys: { m: 95.16, S: 0.01088, P: 1000, env: giantEnv(0.8), CH4: 4.5e-3, water: 1e-2, rot: 10.656, obliq: 26.73, ecc: 0.0565, moon: 2.4e-4, cmf: 0.05 }, r: 9.14, giant: 'saturn' },
  mars: { name: 'Mars', phys: { m: 0.10745, S: 0.4307, P: 0.0061, O2: 0.0017, CO2: 0.95, water: 5e-6, rot: 24.623, obliq: 25.19, ecc: 0.0934, moon: 1.65e-8, cmf: 0.24 }, r: 0.532 },
  venus: { name: 'Venus', phys: { m: 0.815, S: 1.911, P: 92, CO2: 0.965, water: 1e-7, rot: 5832.5, obliq: 177.36, ecc: 0.0068, cmf: 0.31 }, r: 0.95 },
  mercury: { name: 'Mercury', phys: { m: 0.0553, S: 6.674, P: 1e-6, water: 1e-7, rot: 1407.6, obliq: 0.03, ecc: 0.2056, cmf: 0.7 }, r: 0.3829 },
  uranus: { name: 'Uranus', phys: { m: 14.54, S: 0.00272, P: 1000, env: giantEnv(0.14), CH4: 0.023, water: 0.55, rot: 17.24, obliq: 97.77, ecc: 0.0457, moon: 4e-5, cmf: 0.03 }, r: 3.98, giant: 'uranus' },
  neptune: { name: 'Neptune', phys: { m: 17.15, S: 0.001106, P: 1000, env: giantEnv(0.13), CH4: 0.015, water: 0.55, rot: 16.11, obliq: 28.32, ecc: 0.0113, moon: 2.1e-4, cmf: 0.03 }, r: 3.865, giant: 'neptune' },
};
// Jets (m/s) at latitude, spots and moons for the giants
const GIANT = {
  jupiter: { wind: [[-90, 0], [-52, 30], [-37, 30], [-32, -20], [-27, 40], [-20, -60], [-12, 60], [-6, 130], [0, 85], [6, 105], [13, 0], [17, -25], [23, 165], [30, -20], [35, 30], [48, 25], [90, 0]], poly: 0,
    spots: [[-22.4, -60, 12, 0.62, 205, 105, 70], [-33, 95, 5, 0.75, 226, 170, 130], [-41, -150, 2.6, 0.9, 240, 235, 225], [-41, -110, 2.4, 0.9, 240, 235, 225], [-41, -70, 2.5, 0.9, 240, 235, 225], [19, 40, 2.2, 0.6, 110, 70, 50], [-15, -40, 4, 0.35, 235, 225, 210]],
    moons: [['Io', 8.93e22, 421.7, 1821.6, .15, .63], ['Europa', 4.8e22, 670.9, 1560.8, .1, .67], ['Ganymede', 1.48e23, 1070.4, 2634.1, .09, .43], ['Callisto', 1.08e23, 1882.7, 2410.3, .08, .2], ['Amalthea', 2.1e18, 181.4, 83.5, .02, .09], ['Himalia', 4.2e18, 11461, 70, .1, .06], ['Thebe', 4.3e17, 221.9, 49.3, .04, .05], ['Elara', 8.7e17, 11741, 43, .1, .05]], M: 1.898e27, R: 69911 },
  saturn: { wind: [[-90, 0], [-70, 90], [-58, 5], [-48, 80], [-38, 10], [-25, 200], [-10, 380], [0, 370], [10, 390], [25, 170], [35, 0], [42, 90], [55, 0], [62, 90], [70, 5], [77, 100], [90, 0]], poly: 6, ring: true, spots: [[78, 0, 3, 0.9, 210, 190, 140], [-89, 0, 3.5, 1, 180, 150, 110]],
    moons: [['Titan', 1.345e23, 1221.9, 2574.7, .1, .22], ['Rhea', 2.31e21, 527.1, 763.8, .1, .95], ['Iapetus', 1.81e21, 3560.9, 734.5, .08, .3], ['Dione', 1.1e21, 377.4, 561.4, .1, .99], ['Tethys', 6.17e20, 294.7, 531.1, .1, 1], ['Enceladus', 1.08e20, 238, 252.1, .55, 1], ['Mimas', 3.75e19, 185.5, 198.2, .1, .96], ['Hyperion', 5.6e18, 1481, 135, .06, .3]], M: 5.683e26, R: 58232 },
  uranus: { wind: [[-90, 0], [-60, 180], [-30, 20], [0, -60], [30, 20], [60, 200], [90, 0]], poly: 0, spots: [], moons: [['Titania', 3.4e21, 435.9, 788, .06, .35], ['Oberon', 3.08e21, 583.5, 761, .05, .31], ['Umbriel', 1.28e21, 266, 584.7, .08, .21], ['Ariel', 1.25e21, 191, 578.9, .1, .53], ['Miranda', 6.4e19, 129.9, 235.8, .1, .32]], M: 8.681e25, R: 25362 },
  neptune: { wind: [[-90, 0], [-70, 230], [-45, 0], [-20, -350], [0, -400], [20, -350], [45, 0], [70, 230], [90, 0]], poly: 0, spots: [[-20, 20, 9, 0.55, 40, 70, 160], [-55, -100, 4, 0.7, 45, 80, 170]], moons: [['Triton', 2.14e22, 354.8, 1353.4, .03, .76], ['Proteus', 4.4e19, 117.6, 210, .08, .1], ['Nereid', 3.1e19, 5513, 178, .1, .16]], M: 1.024e26, R: 24622 },
};
const lerpT = (tab, x) => { for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [a, b] = [tab[i - 1], tab[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 0; };

/**
 * Compile a fact sheet into what each 16-bit word must decode to.
 * lo/hi hold, per word, which low and high byte values are acceptable. need: 0 anything goes, 1 must match.
 */
export function compile(sheet, ref, reliefBytes) {
  const W = Lib.WORDS, S = Lib.SECTIONS, need = new Uint8Array(W), ok = new Uint8Array(W * 64), want = new Uint16Array(W);
  // ok: 256-bit set for the low byte followed by a 256-bit set for the high byte
  const allow = (w, hi, v) => { ok[w * 64 + (hi ? 32 : 0) + (v >> 3)] |= 1 << (v & 7); };
  const setByte = (sec, i, test) => { const w = S[sec].at + (i >> 1); need[w] = 1; for (let v = 0; v < 256; v++) if (test(v)) allow(w, i & 1, v); };
  const free = (sec, i) => setByte(sec, i, () => true), exact = (sec, i, v) => setByte(sec, i, (x) => x === v), word = (w, v) => { need[w] = 1; want[w] = v; allow(w, 0, v & 255); allow(w, 1, v >> 8); };
  const phys = { ...base, ...sheet.phys };
  { const f = { ...phys, puff: 1 }, r1 = Lib.physical(f).r; phys.puff = clamp(sheet.r / r1, 0.71, 1.39); }
  const u = Lib.TRAIT.map((t) => Lib.toU(t, phys[t.k])), raw = u.map((x) => Math.min(65535, Math.floor(x * 65536))), pw = new Uint16Array(Lib.PWORDS);
  Lib.SCHED.forEach(([t, b], i) => { if (raw[t] >> b & 1) pw[i >> 4] |= 1 << (15 - (i & 15)); }); pw.forEach((v, i) => word(i, v));
  const name = (sec, o, s, n) => { let p = 0; const t = s.toLowerCase() + '.'; for (let i = 0; i < n; i++) { if (i >= t.length) { free(sec, o + i); continue; } const c = Lib.letterIndex(t[i]), q = p; setByte(sec, o + i, (v) => Lib.letterAfter(q, v) === c); p = c; } };
  if (sheet.relief && reliefBytes) {
    const A = S.reliefA.at, B = S.reliefB.at, at = (i) => (i < 256 ? A + i : B + i - 256); let i = 0, o = 0;
    for (; i < 1024; i++, o += 2) word(at(i), reliefBytes[o] | reliefBytes[o + 1] << 8);
    for (; o < reliefBytes.length; o += 2, i++) { if (o + 1 < reliefBytes.length) word(at(i), reliefBytes[o] | reliefBytes[o + 1] << 8); else { need[at(i)] = 1; allow(at(i), 0, reliefBytes[o]); for (let v = 0; v < 256; v++) allow(at(i), 1, v); } }
  }
  if (sheet.life) {
    [[0, 6, 0], [1, 7, 0], [2, 10, 0], [3, 7, 0]].forEach(([i, m, v]) => setByte('origin', i, (x) => x % m === v));
    standardCode().forEach((a, i) => setByte('code', i, (x) => x % 21 === a));
    const g = GENES.INS + GENES.CYCS; for (let w = 0; w < S.genes.n; w++) { let v = 0; for (let k = 0; k < 8; k++) v |= Math.max(0, ACGT.indexOf(g[w * 8 + k] ?? 'A')) << (2 * k); word(S.genes.at + w, v); }
    parseLife().slice(0, Lib.NSP).forEach((s, k) => { const o = k * Lib.SPB; name('species', o, s.name, Lib.NAMELEN); Lib.FIELDS.forEach(([f, m], i) => { const v = f === 'mass' ? Math.round((s.logM + 16) / 21.5 * 255) : f === 'first' ? Math.max(1, Math.round(Math.sqrt(s.first / 4.3) * 255)) : m ? s[f] : Math.round(s[f] * 255); m ? setByte('species', o + Lib.NAMELEN + i, (x) => x % m === v) : exact('species', o + Lib.NAMELEN + i, clamp(v, 0, 255)); }); });
  }
  if (sheet.giant) {
    const g = GIANT[sheet.giant], R = ref[sheet.giant]; R.bands.forEach((v, i) => exact('bands', i, v));
    for (let i = 0; i < Lib.BANDS; i++) exact('wind', i, clamp(Math.round(lerpT(g.wind, -90 + (i + 0.5) / Lib.BANDS * 180) / 4) + 128, 0, 255));
    setByte('ring', 0, (v) => (g.ring ? v < 128 : v >= 128)); setByte('ring', 1, (v) => v % 9 === g.poly);
    for (let i = 0; i < 128; i++) if (g.ring) { exact('ring', 2 + i, R.ring.opacity[i]); exact('ring', 130 + i, R.ring.light[i]); }
    for (let k = 0; k < 12; k++) { const s = g.spots[k], o = k * 8; if (!s) { setByte('spots', o, (v) => v >= 128); for (let i = 1; i < 8; i++) free('spots', o + i); continue; } setByte('spots', o, (v) => v < 128); [(s[0] + 90) / 180 * 255, (s[1] + 180) / 360 * 255, s[2] / 25 * 255, (s[3] - 0.3) / 0.7 * 255, s[4], s[5], s[6]].forEach((v, i) => exact('spots', o + 1 + i, clamp(Math.round(v), 0, 255))); }
    for (let k = 0; k < Lib.NMOON; k++) { const m = g.moons[k], o = k * 20; if (!m) { setByte('moons', o + 14, (v) => v >= 128); for (let i = 0; i < 20; i++) if (i !== 14) free('moons', o + i); continue; } name('moons', o, m[0], 14); setByte('moons', o + 14, (v) => v < 128); [[Math.log10(m[1] / g.M / 1e-9) / 8], [Math.log10(m[2] * 1000 / g.R / 1.5) / 2.6], [Math.log10(m[3] / g.R / 1e-3) / 3], [m[4]], [m[5]]].forEach(([v], i) => exact('moons', o + 15 + i, clamp(Math.round(v * 255), 0, 255))); }
  }
  return { name: sheet.name, need, ok, want, u, phys, sheet };
}

/** Grade a planet against the sheet using the real reference data, not the compiled codes. */
export function grade(planet, sheet, ref, comp) {
  const Q = { ...base, ...sheet.phys }, parts = [], traits = [];
  { const p = planet.phys; let e = 0, W = 0; const add = (n, a, b, w, ln, sc = 1, u = '') => { const x = Math.min(1, ln ? Math.abs(Math.log(Math.max(a, 1e-12) / Math.max(b, 1e-12))) : Math.abs(a - b) / sc); e += w * x; W += w; traits.push({ n, got: a, want: b, err: x, u }); };
    add('Mass', p.m, Q.m, 1, 1, 1, 'Earths'); add('Radius', p.r, sheet.r, 1, 1, 1, 'Earths'); add('Gravity', p.g / 9.81, Q.m / sheet.r ** 2, 1, 1, 1, 'g'); add('Starlight', p.S, Q.S, 1, 1, 1, '× Earth'); add('Star mass', p.Ms, Q.Ms, 1, 1, 1, 'Suns'); add('Age', p.age, Q.age, 1, 0, 13.8, 'Gyr'); add('Day length', p.rot, Q.rot, 1, 1, 1, 'h'); add('Axis tilt', p.obliq, Q.obliq, 1, 0, 180, '°'); add('Orbit stretch', p.ecc, Q.ecc, 0.6, 0, 0.9);
    if (!sheet.giant) { add('Air pressure', p.P, Q.P, 1, 1, 1, 'bar'); add('Oxygen', p.O2, Q.O2, 1, 0, 1); add('Carbon dioxide', p.CO2, Q.CO2, 0.5, 1); add('Water', p.water, Q.water, 0.6, 1); }
    add('Largest moon', p.moon, Q.moon, 0.35, 1);
    parts.push({ n: 'Body, orbit and air', v: 1 - e / W, w: sheet.relief || sheet.giant ? 0.34 : 1 }); }
  if (sheet.relief) {
    const c = Lib.reliefCoef(planet.words), g = Lib.synthesise(c, 360, 180), G = ref.earthGrid; let hit = 0, W = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, n = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 180; x++) { const w = Math.cos((y + 0.5 - 45) * 2 * Math.PI / 180), a = g[2 * y * 360 + 2 * x], b = g[2 * y * 360 + 2 * x + 1], cc = g[(2 * y + 1) * 360 + 2 * x], d = g[(2 * y + 1) * 360 + 2 * x + 1], v = (Lib.unsquash(a) + Lib.unsquash(b) + Lib.unsquash(cc) + Lib.unsquash(d)) / 4, t = G.data[y * 180 + x] * G.unit, near = Math.abs(t) < 50; W += w; if ((v > 0) === (t > 0) || near) hit += w; sx += w * v; sy += w * t; sxx += w * v * v; syy += w * t * t; sxy += w * v * t; n += w; }
    const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)); parts.push({ n: 'Land and sea', v: hit / W, w: 0.33 }); parts.push({ n: 'Mountains and trenches', v: Math.max(0, r), w: 0.08 });
  }
  if (sheet.life || sheet.giant) {
    const words = planet.words, S = Lib.SECTIONS, share = (list) => { let a = 0, b = 0; for (const sec of list) for (let i = 0; i < S[sec].n; i++) { const w = S[sec].at + i; if (!comp.need[w]) continue; for (const h of [0, 1]) { const v = h ? words[w] >> 8 : words[w] & 255; b++; if (comp.ok[w * 64 + h * 32 + (v >> 3)] >> (v & 7) & 1) a++; } } return a / b; };
    if (sheet.life) { parts.push({ n: 'Life: species', v: share(['species']), w: 0.17 }); parts.push({ n: 'Life: genetic code and genes', v: share(['origin', 'code', 'genes']), w: 0.08 }); }
    if (sheet.giant) { const g = planet.giant.bands, R = ref[sheet.giant].bands; let e = 0; for (let i = 0; i < R.length; i++) e += Math.abs(g[i] - R[i]) / 255; parts.push({ n: 'Cloud bands', v: 1 - Math.min(1, 2 * e / R.length), w: 0.33 }); parts.push({ n: 'Winds, storms, rings and moons', v: share(['wind', 'ring', 'spots', 'moons']), w: 0.33 }); }
  }
  let a = 0, b = 0; for (const p of parts) { a += p.v * p.w; b += p.w; } return { total: a / b, parts, traits };
}
