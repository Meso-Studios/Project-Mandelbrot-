// SYSTEM 38 - Deciding. Every animal acts on the output of its own small network. Genes set the wiring, the instincts
// and what feels good; trying things out changes the weights. No action is scripted to happen.
// SYSTEM 39 - Making. A creature can lift, carry, stack, dig, smear or ignore what lies around it. What it can shift
// depends on its limbs and the weight of the stuff; what stays up depends on how the stuff sticks, breaks and weighs.
// Heaps, rings, walls, pits, towers or nothing at all come out of that. There is no list of buildings here.
import { hash2, hash3, u01, Rng } from '../core/rng.js';
import { clamp, smooth, lerp } from '../core/units.js';
import { T } from './dna.js';
import { NAMES_LONG } from '../physics/matter.js';

export const ACTS = ['rest', 'feed', 'roam', 'seek others', 'flee', 'hunt', 'lift', 'set down', 'smear', 'climb', 'follow a scent'], [REST, FEED, ROAM, KIN, FLEE, HUNT, LIFT, PUT, SMEAR, CLIMB, SCENT] = ACTS.map((_, i) => i), NA = 11, NS = 20, NF = 7;
const gs = (h) => { const a = u01(h), b = u01(hash2(h, 1)); return Math.sqrt(-2 * Math.log(a + 1e-9)) * Math.cos(6.2832 * b); };

/** What lies on the ground here, worked out from the crust's own elements, the heat and what grows */
export function materials(el, { T: Tk = 288, wet = 0.4, bio = 0, tech = 0, matter, ground, leaf }) {
  const c = el.crust, out = [], rank = [...Array(92).keys()].map((i) => i + 1).filter((z) => z > 2 && c[z] > 0 && ![7, 8, 10, 18, 36, 54, 86].includes(z)).sort((a, b) => c[b] - c[a]), top = rank[0] || 14, nm = (z) => NAMES_LONG[z - 1].toLowerCase(), hue = (z) => (z * 0.137) % 1, bond = matter?.bond ?? 1, A = ground?.rockA || [0.3, 0.22, 0.15], B = ground?.rockB || [0.2, 0.18, 0.17];
  const second = rank.find((z) => z > 12 && z !== top && z !== 14) || 26, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  out.push({ n: `${nm(second)} clay`, z: second, hard: 0.10, dens: 1.7, stick: clamp(0.15 + 0.75 * wet + 1.2 * c[13], 0.05, 0.95), rgb: mix(A, B, 0.25), at: 0.52 });
  out.push({ n: `${nm(top)} rock`, z: top, hard: 0.46 * bond, dens: 2.7, stick: 0.10, rgb: mix(B, [0.34, 0.33, 0.32], 0.35), at: 0.2 });
  const gem = rank.find((z) => [14, 20, 12, 16, 38, 56, 9, 17].includes(z) && z !== top) || 20; out.push({ n: `${nm(gem)} crystal`, z: gem, hard: 0.34 * bond, dens: 2.4, stick: 0.03, rgb: mix([0.62, 0.64, 0.66], hslish(hue(gem)), 0.4), shine: 1, at: 0.08 });
  if (bio > 0.05) out.push({ n: 'stems', z: 6, hard: 0.16, dens: 0.6, stick: 0.42, rgb: leaf ? leaf.map((v) => v * 1.3 + 0.03) : [0.2, 0.15, 0.07], at: 0.14 + 0.2 * bio, fibre: 1 });
  if (Tk < 268) out.push({ n: 'packed ice', z: 8, hard: 0.24, dens: 0.92, stick: 0.62, rgb: [0.62, 0.74, 0.84], shine: 0.7, at: 0.4 });
  if (tech > 0.45) { const metal = [29, 26, 50, 13, 30, 47, 79, 22, 74, 28].sort((a, b) => c[b] * EASE(b) - c[a] * EASE(a))[tech > 1.4 ? 1 : 0]; out.push({ n: `worked ${nm(metal)}`, z: metal, hard: 0.8 * bond, dens: 7.5, stick: 0.9, rgb: metalRGB(metal), shine: 1, at: 0.05 + 0.10 * clamp(tech - 0.45, 0, 2), made: 1 }); }
  if (tech > 0.8) out.push({ n: `${nm(gem)} glass`, z: gem, hard: 0.5, dens: 2.5, stick: 0.7, rgb: [0.10, 0.14, 0.17], shine: 1.6, at: 0.08 * clamp(tech, 0, 2), made: 1 });
  const s = out.reduce((q, m) => q + m.at, 0); out.forEach((m) => (m.at /= s)); return out;
}
const EASE = (z) => ({ 29: 40, 50: 60, 26: 0.6, 13: 0.01, 30: 3, 47: 300, 79: 900, 22: 0.004, 74: 0.05, 28: 1 }[z] || 1), hslish = (h) => [0, 4, 2].map((k) => clamp(Math.abs(((h * 6 + k) % 6) - 3) - 1, 0, 1) * 0.6 + 0.2), metalRGB = (z) => ({ 29: [0.55, 0.24, 0.12], 26: [0.33, 0.33, 0.35], 50: [0.5, 0.5, 0.48], 13: [0.58, 0.59, 0.61], 30: [0.42, 0.45, 0.5], 47: [0.66, 0.65, 0.62], 79: [0.72, 0.5, 0.16], 22: [0.4, 0.38, 0.4], 74: [0.36, 0.36, 0.35], 28: [0.5, 0.47, 0.41] }[z] || [0.4, 0.4, 0.4]);

/** The deciding network one species shares. Each individual keeps its own activity; what is learned spreads with contact. */
export class Policy {
  constructor(b, C) {
    const x = b.x, u = (k) => u01(hash2(b.hash, 0x900 + k)), g = (k) => gs(hash2(b.hash, 0xa00 + k)); this.b = b; this.n = C?.units ? clamp(Math.round(5 + 2.3 * Math.log10(C.units)), 6, 34) : 4; this.wise = C?.units ? clamp(Math.log10(C.units) / 11, 0, 1.2) * (0.35 + 0.65 * x[T.brain]) : 0;
    const n = this.n, k = Math.min(n, 7); this.k = k; this.src = new Uint8Array(n * k); this.W = new Float32Array(n * k); this.I = new Float32Array(n * NS); this.R = new Float32Array(NA * (n + 1)); this.S = new Float32Array(NF * n);
    for (let i = 0; i < n; i++) { for (let j = 0; j < k; j++) { const h = hash3(b.hash, i + 31, j); this.src[i * k + j] = h % n; this.W[i * k + j] = gs(h) * 0.62; } for (let s = 0; s < NS; s++) this.I[i * NS + s] = u01(hash3(b.hash, i + 77, s)) < 0.42 ? gs(hash3(b.hash, i + 99, s)) * 0.9 : 0; for (let q = 0; q < NF; q++) this.S[q * n + i] = gs(hash3(b.hash, i + 7, q)) * 0.55; }
    for (let a = 0; a < NA; a++) for (let i = 0; i <= n; i++) this.R[a * (n + 1) + i] = gs(hash3(b.hash, a + 201, i)) * (i === n ? 0.25 : 0.42);
    // Body: what it is able to do at all
    const limb = b.segs?.some((s) => s.limb) ? 1 : 0; this.grip = clamp(0.9 * x[T.hands] * limb + 0.35 * limb * x[T.limbs] + 0.22 * (b.carn > 0.4 ? 1 : 0.6) + 0.35 * x[T.feel ?? T.hands] * 0, 0, 1.2); this.glue = u(1) < 0.24 ? 0.35 + 0.6 * u(2) : 0;
    // What feels good: warmth and safety for everyone, height, order and play by the luck of the genes
    this.val = { hide: 0.35 + 0.9 * u(3), high: 0.7 * (u(4) - 0.45), order: this.wise * (0.2 + 1.1 * u(5)), play: this.wise * 0.6 * u(6), hoard: 0.9 * (u(7) - 0.55), kin: x[T.social] };
    this.urge = clamp(0.9 * (this.grip - 0.42) + 1.3 * (u(8) - 0.62) + 0.35 * this.wise, -1.6, 1.4); this.taste = [g(1), g(2), g(3), g(4)]; this.calm = 0.75 + 0.6 * u(9); this.shy = x[T.armor]; this.reach = 1 + Math.round(5 * u(10)); this.lr = 0.03 * (0.25 + this.wise); this.bar = 0;
    // Where a piece looks right to it: beside others, on top, where it smells of work, along a path, at some distance from home, at a dug edge
    this.eye = Float32Array.of(0.2 + 1.5 * g(11), 0.9 * g(12), 0.4 + 1.1 * g(13), u(16) < 0.45 ? 1.8 * Math.abs(g(14)) : 0.2 * g(14), u(17) < 0.55 ? 1.5 + 3.5 * u(18) : 0, 0.8 * g(15), 0.7 * g(16)); this.homeAt = 0.12 + 0.75 * u(19); this.homes = 1 + Math.floor((1 - x[T.social]) * 5 * u(20)); this.homeR = 3 + 8 * u(21); this.pull = 0.9 + 2.9 * u(22);
    this.sides = 3 + Math.floor(u(11) * 6); this.taper = u(12) < 0.4 ? 1 : lerp(0.45, 1.15, u(13)); this.round = u(14); this.twist = (u(15) - 0.5) * 0.9;
  }
  mind() { return { y: new Float32Array(this.n), z: new Float32Array(this.n), p: new Float32Array(NA), a: ROAM, r: 0 }; }
  /** One decision. s: senses. can: which acts are possible right now. Returns the act chosen. */
  decide(m, s, can, rnd, N, here = 0, best = 0) {
    const { n, k, src, W, I, R, b } = this, { y, z, p } = m;
    for (let i = 0; i < n; i++) { let q = 0; for (let j = 0, o = i * k; j < k; j++, o++) q += W[o] * y[src[o]]; for (let j = 0, o = i * NS; j < NS; j++, o++) q += I[o] * s[j]; z[i] = Math.tanh(q); } m.y = z; m.z = y;
    let mx = -1e9; for (let a = 0; a < NA; a++) { let q = R[a * (n + 1) + n]; for (let i = 0; i < n; i++) q += R[a * (n + 1) + i] * z[i]; p[a] = q * 0.55 / Math.sqrt(n / 8); }
    // Instincts, also from genes
    p[REST] += 2.4 * N.tired - 0.7; p[FEED] += 2.6 * N.hunger - 0.4; p[ROAM] += 0.5; p[KIN] += 1.7 * b.social * N.lonely - 0.5; p[FLEE] += 4.5 * N.fear - 1.5; p[HUNT] += (b.carn - 0.5) * 3 + 2.2 * N.hunger - 1.5; p[LIFT] += this.urge + 0.35 - this.pull * here; p[PUT] += this.urge * 0.4 + 0.1 + this.pull * best; p[SMEAR] += this.urge + (this.glue ? 0.3 : -0.8); p[CLIMB] += this.val.high * 1.6 - 0.6; p[SCENT] += 0.6 * b.social - 0.4;
    let tot = 0; for (let a = 0; a < NA; a++) { if (!can[a]) p[a] = -99; mx = Math.max(mx, p[a]); } for (let a = 0; a < NA; a++) tot += p[a] = Math.exp((p[a] - mx) / this.calm); let u = rnd() * tot, act = 0; for (let a = 0; a < NA; a++) { p[a] /= tot; } u /= tot; while (act < NA - 1 && (u -= p[act]) > 0) act++; m.a = act; return act;
  }
  /** How right a place looks (F: its features) to this mind in its present mood */
  looks(m, F) { const n = this.n; let q = 0; for (let j = 0; j < NF; j++) { if (!F[j]) continue; let w = this.eye[j]; for (let i = 0; i < n; i++) w += this.S[j * n + i] * m.y[i] * 0.22; q += w * F[j]; } return q; }
  /** Things that felt better than usual get likelier. Feelings, not instructions. */
  learn(m, r, F) { const e = clamp(r - this.bar, -1, 1); this.bar += 0.01 * (r - this.bar); m.r = r; if (!this.wise) return; const o = m.a * (this.n + 1), lr = this.lr * e; for (let i = 0; i < this.n; i++) this.R[o + i] = clamp(this.R[o + i] + lr * m.y[i], -3, 3); this.R[o + this.n] = clamp(this.R[o + this.n] + lr * 0.5, -2.5, 2.5); if (F && m.a === PUT) for (let j = 0; j < NF; j++) this.eye[j] = clamp(this.eye[j] + lr * 1.5 * F[j], -5, 5); }
}

const DIR = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
/** A patch of ground and the animals busy on it */
export class Works {
  constructor({ pol, mats, seed, n = 44, crew = 26, g = 9.81, unit = 0.3, tech = 0, cold = 0, danger = 0 }) {
    Object.assign(this, { pol, mats, n, g, unit, tech, cold, danger }); this.r = new Rng(hash2(seed, 0x4d4b)); const N = n * n; this.h = new Float32Array(N); this.fuse = new Float32Array(N); this.scent = new Float32Array(N); this.tread = new Float32Array(N); this.cells = Array.from({ length: N }, () => []); this.vein = new Uint8Array(N); this.steps = 0; this.moved = 0; this.dirty = true;
    const cum = []; let s = 0; mats.forEach((m) => cum.push((s += m.at))); const o = this.r.range(0, 99); for (let i = 0; i < N; i++) { const x = i % n, z = (i / n) | 0; let u = smoothNoise(x / 6 + o, z / 6 + o * 2, seed) * 0.72 + 0.28 * this.r.next(); u = clamp((u - 0.2) / 0.6, 0, 0.999); let k = 0; while (k < cum.length - 1 && u > cum[k]) k++; this.vein[i] = k; }
    this.home = new Float32Array(N); for (let k = 0; k < pol.homes; k++) { const hx = this.r.range(0.28, 0.72) * n, hz = this.r.range(0.28, 0.72) * n; for (let i = 0; i < N; i++) this.home[i] = Math.max(this.home[i], Math.exp(-Math.hypot(i % n - hx, ((i / n) | 0) - hz) / pol.homeR)); }
    this.F = new Float32Array(NF); this.G = new Float32Array(NF); this.limit = 0.12 + 0.3 * pol.grip + 0.12 * clamp(Math.log10(Math.max(pol.b.mass, 1e-4)) + 2, 0, 4) / 4 + 0.35 * clamp(tech, 0, 1.4); this.crew = Array.from({ length: crew }, () => ({ x: this.r.range(0.3, 0.7) * n, z: this.r.range(0.3, 0.7) * n, d: this.r.int(8), hold: -1, m: pol.mind(), N: { hunger: this.r.next() * 0.6, tired: this.r.next() * 0.5, fear: 0, lonely: 0.3 }, s: new Float32Array(NS), was: 0 }));
    this.can = new Uint8Array(NA).fill(1); this.able = pol.grip > 0.16; this.repose = (m) => 0.8 + 5.5 * m.stick * 9.81 / (g + 2) + (m.fibre ? 1.5 : 0); this.crush = (m) => clamp((3 + 34 * m.hard) * (1 + 3.2 * clamp(tech, 0, 2.5)) * 2.4 / m.dens * 9.81 / (g + 1), 2, 90);
  }
  at(x, z) { const n = this.n; return clamp(Math.floor(z), 0, n - 1) * n + clamp(Math.floor(x), 0, n - 1); }
  shelter(i) { const n = this.n, x = i % n, z = (i / n) | 0; let c = 0; for (const [a, b] of DIR) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < n && Z < n && this.h[Z * n + X] - this.h[i] > 1.4) c++; } return c / 8; }
  /** How evenly the neighbours match across the middle: a taste for order, if it has one */
  order(i) { const n = this.n, x = i % n, z = (i / n) | 0; if (x < 1 || z < 1 || x > n - 2 || z > n - 2) return 0; let s = 0, m = 0; for (let k = 0; k < 4; k++) { const [a, b] = DIR[k], p = this.h[(z + b) * n + x + a], q = this.h[(z - b) * n + x - a]; s += Math.exp(-Math.abs(p - q)); m += Math.abs(p) + Math.abs(q); } return m > 0.5 ? s / 4 : 0; }
  /** What a place is like, as the network sees it */
  feat(i, F) {
    const { n, h, tread } = this, x = i % n, z = (i / n) | 0; let nb = 0, tr = 0, ed = 0; for (const [a, b] of DIR) { const X = x + a, Z = z + b; if (X < 0 || Z < 0 || X >= n || Z >= n) continue; const j = Z * n + X; if (h[j] > 0.5) nb++; if (h[j] < -0.5) ed++; tr = Math.max(tr, tread[j]); }
    const own = Math.min(1, tread[i] / 14), H = Math.max(0, h[i]); F[0] = nb / 4 - 0.35; F[1] = Math.min(1.6, H / 5); F[2] = Math.tanh(this.scent[i] * 0.6) - 0.3; F[3] = Math.min(1, tr / 14) - 1.7 * own; F[4] = this.home[i] > 0.02 ? 0.35 - Math.min(1, 7 * Math.abs(this.home[i] - this.pol.homeAt)) : -0.65; F[5] = ed / 4; F[6] = H > 0.5 ? 0.6 : 0; return F;
  }
  topple(i, depth = 0) {   // too steep for this stuff: the top piece slides to the lowest neighbour
    const n = this.n, x = i % n, z = (i / n) | 0, st = this.cells[i]; if (!st.length || depth > 14) return; const m = this.mats[st[st.length - 1]]; let low = i; for (const [a, b] of DIR) { const X = x + a, Z = z + b; if (X < 0 || Z < 0 || X >= n || Z >= n) continue; const j = Z * n + X; if (this.h[j] < this.h[low]) low = j; }
    if (low !== i && this.h[i] - this.h[low] > this.repose(m) + this.fuse[i] * 4 || this.h[i] > this.crush(m) * (1 + this.fuse[i])) { if (low === i) { st.pop(); this.h[i]--; return; } st.pop(); this.h[i]--; this.cells[low].push(this.mats.indexOf(m)); this.h[low]++; this.topple(low, depth + 1); }
  }
  /** One animal looks, decides, does it and notices how that felt. Returns the act. */
  step(q, live) {
    const { pol, h, n, r, can } = this, s = q.s, i = this.at(q.x, q.z), H = h[i], N = q.N; for (let k = 0; k < 8; k++) { const [a, b] = DIR[(q.d + k) % 8], X = Math.floor(q.x) + a, Z = Math.floor(q.z) + b; s[k] = X < 0 || Z < 0 || X >= n || Z >= n ? 0 : clamp((h[Z * n + X] - H) / 3, -1, 1); }
    const [ax, az] = DIR[q.d], [lx, lz] = DIR[(q.d + 6) % 8], [rx, rz] = DIR[(q.d + 2) % 8], sc = this.scent, A = sc[this.at(q.x + ax * 2, q.z + az * 2)], L = sc[this.at(q.x + lx * 2, q.z + lz * 2)], Rr = sc[this.at(q.x + rx * 2, q.z + rz * 2)], sh = this.shelter(i);
    s[8] = clamp(H / 6, -1, 1); s[9] = Math.tanh(sc[i]); s[10] = Math.tanh(A - (L + Rr) / 2); s[11] = q.hold < 0 ? -0.5 : 1; s[12] = this.mats[this.top(i)].stick; s[13] = sh; s[14] = N.hunger; s[15] = N.tired; s[16] = N.fear; s[17] = this.cold; s[18] = this.order(i); s[19] = q.m.r;
    can.fill(1); if (!live) { N.hunger = clamp(N.hunger + 0.012, 0, 1); N.tired = clamp(N.tired + 0.006, 0, 1); N.fear = Math.max(this.danger * (1 - sh) * (r.next() < 0.03 ? 1 : 0), N.fear * 0.8); N.lonely = clamp(N.lonely + 0.01, 0, 1); }
    const t = this.top(i), mt = this.mats[t], like = this.like(mt) + r.normal(0, 0.45); can[LIFT] = this.able && q.hold < 0 && h[i] > -5 && mt.hard <= this.limit && like > -0.4 && !(this.fuse[i] > 0.5) ? 1 : 0; let here = 0, best = 0, bj = i; if (can[LIFT]) here = pol.looks(q.m, this.feat(i, this.F)); if (q.hold >= 0) { best = -9; const lift = this.pol.b.x[T.limbLen]; for (let k = 0; k < 9; k++) { let j = i; if (k) { const [a, b] = DIR[k - 1], X = Math.floor(q.x) + a, Z = Math.floor(q.z) + b; if (X < 0 || Z < 0 || X >= n || Z >= n) continue; j = Z * n + X; if (h[j] - H > 2 + 5 * lift + 4 * clamp(this.tech, 0, 2)) continue; } const v = pol.looks(q.m, this.feat(j, this.F)) + r.normal(0, 0.14); if (v > best) { best = v; bj = j; } } } can[PUT] = q.hold >= 0 ? 1 : 0; can[SMEAR] = this.able && (pol.glue > 0 || this.tech > 0.1 || q.hold >= 0 && this.mats[q.hold].stick > 0.5) && this.cells[i].length > 0 && this.fuse[i] < 3 ? 1 : 0; can[HUNT] = pol.b.carn > 0.4 ? 1 : 0; can[FLEE] = N.fear > 0.05 ? 1 : 0;
    const a = pol.decide(q.m, s, can, () => r.next(), N, here, best); let cost = 0.02, turn = 0;
    if (a === LIFT) { const st = this.cells[i]; q.hold = t; if (st.length) { st.pop(); h[i]--; } else h[i] -= 0.36; this.moved++; this.dirty = true; cost = 0.03 * mt.dens / 2.5 * this.g / 9.81; if (h[i] < 0) for (const [x, z] of DIR) { const X = Math.floor(q.x) + x, Z = Math.floor(q.z) + z; if (X >= 0 && Z >= 0 && X < n && Z < n) this.topple(Z * n + X, 9); } }
    else if (a === PUT) { const j = bj; this.feat(j, this.G); this.cells[j].push(q.hold); h[j] = Math.max(h[j], 0) + 1; q.hold = -1; sc[j] += 1.2; this.topple(j); this.moved++; this.dirty = true; }
    else if (a === SMEAR) { this.fuse[i] = Math.min(3, this.fuse[i] + 0.25 + 0.5 * pol.glue + 0.4 * clamp(this.tech, 0, 1)); if (q.hold >= 0) { this.cells[i].push(q.hold); h[i]++; q.hold = -1; this.moved++; } sc[i] += 0.8; this.dirty = true; }
    else if (a === FEED) { N.hunger *= 0.55; } else if (a === REST) { N.tired *= 0.5; sc[i] += 0.15; } else if (a === KIN) { N.lonely *= 0.6; const o = this.crew[r.int(this.crew.length)]; q.d = Math.round(Math.atan2(o.x - q.x, o.z - q.z) / 0.7854 + 8) % 8; } else if (a === CLIMB) { let b = 0, bv = -9; for (let k = 0; k < 8; k++) if (s[k] > bv) { bv = s[k]; b = k; } q.d = (q.d + b) % 8; } else if (a === SCENT) { if (L > A && L >= Rr) turn = -1; else if (Rr > A) turn = 1; } else if (a === ROAM && q.hold >= 0 && r.next() < 0.5) turn = L > A && L >= Rr ? -1 : Rr > A ? 1 : 0; else turn = r.next() < 0.45 ? (r.next() < 0.5 ? -1 : 1) : 0;
    if (a >= ROAM && a !== LIFT && a !== PUT && a !== SMEAR || a === FEED) { q.d = (q.d + turn + 8) % 8; const [x, z] = DIR[q.d], X = q.x + x, Z = q.z + z; if (X < 1 || Z < 1 || X > n - 1 || Z > n - 1) q.d = (q.d + 3 + r.int(3)) % 8; else if (h[this.at(X, Z)] - H < 3.2 + 6 * pol.b.x[T.limbLen]) { q.x = X; q.z = Z; this.tread[this.at(X, Z)] += 1; N.tired = clamp(N.tired + 0.004, 0, 1); } else q.d = (q.d + (r.next() < 0.5 ? 2 : 6)) % 8; }
    // How it feels now
    const j = this.at(q.x, q.z), s2 = this.shelter(j), V = pol.val, feel = -(this.cold * 0.8 + this.danger * 0.8) * (1 - s2) * V.hide - 0.3 * N.hunger - 0.25 * N.tired - 0.8 * N.fear + V.high * clamp(h[j] / 8, -0.5, 1) + V.order * this.order(j) * 0.7 + V.play * (a === LIFT || a === PUT || a === SMEAR ? 0.35 : 0) + V.hoard * (q.hold >= 0 ? 0.3 : 0) - cost; pol.learn(q.m, clamp((feel - q.was) * 2.2 + feel * 0.25, -1, 1), this.G); q.was = feel;
    if (++this.steps % (this.crew.length * 4) === 0) this.fade(); return a;
  }
  top(i) { const st = this.cells[i]; return st.length ? st[st.length - 1] : this.vein[i]; }
  like(m) { const t = this.pol.taste; return (t[0] * (m.hard - 0.3) * 1.6 + t[1] * (m.stick - 0.4) + t[2] * (m.dens - 2) * 0.3 + t[3] * ((m.shine || 0) - 0.3)) * 0.8; }
  fade() { const { scent, n } = this, k = 0.05 * this.pol.reach; for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) { const i = z * n + x; scent[i] += k * ((scent[i - 1] + scent[i + 1] + scent[i - n] + scent[i + n]) / 4 - scent[i]); scent[i] *= 0.982; this.tread[i] *= 0.994; } }
  run(k) { for (let i = 0; i < k; i++) this.step(this.crew[i % this.crew.length], false); return this; }
  /** Numbers about what stands here, for words and tests */
  stats() {
    const { h, n } = this; let up = 0, dn = 0, hi = 0, vol = 0, steep = 0, e = 0, cx = 0, cz = 0; const use = new Float32Array(this.mats.length); for (let i = 0; i < n * n; i++) { if (h[i] > 0.5) { up++; vol += h[i]; hi = Math.max(hi, h[i]); cx += (i % n) * h[i]; cz += ((i / n) | 0) * h[i]; this.cells[i].forEach((k) => use[k]++); } if (h[i] < -0.5) dn++; if (i % n < n - 1) { const d = Math.abs(h[i] - h[i + 1]); if (h[i] > 0.5 || h[i + 1] > 0.5) { e++; if (d > 2.5) steep++; } } }
    cx /= vol || 1; cz /= vol || 1; let ring = 0, spread = 0; for (let i = 0; i < n * n; i++) if (h[i] > 0.5) { const d = Math.hypot(i % n - cx, ((i / n) | 0) - cz); spread += d * h[i]; if (d < 3) ring -= h[i]; } let lab = new Int16Array(n * n), nb = 0; for (let i = 0; i < n * n; i++) if (h[i] > 0.5 && !lab[i]) { nb++; const q = [i]; lab[i] = nb; while (q.length) { const j = q.pop(), x = j % n; for (const o of [j - 1, j + 1, j - n, j + n]) if (o >= 0 && o < n * n && Math.abs(o % n - x) < 2 && h[o] > 0.5 && !lab[o]) { lab[o] = nb; q.push(o); } } }
    const fav = [...use.keys()].sort((a, b) => use[b] - use[a])[0]; let rs = 0; const mr = spread / (vol || 1); for (let i = 0; i < n * n; i++) if (h[i] > 0.5) { const d = Math.hypot(i % n - cx, ((i / n) | 0) - cz); if (Math.abs(d - mr) < mr * 0.42) rs += h[i]; } return { up, dn, hi, vol, ring: mr > 3.5 && ring > -vol * 0.03 ? rs / (vol || 1) : 0, steep: e ? steep / e : 0, parts: nb, spread: spread / (vol || 1), fav: vol ? this.mats[fav] : null, use };
  }
  /** Plain words for it. Read from the shape, so a new shape gets a new description. */
  words() {
    const s = this.stats(), m = (v) => { const x = v * this.unit; return x < 1 ? `${Math.round(x * 100)} cm` : `${x < 10 ? x.toFixed(1) : Math.round(x)} m`; }; if (!this.able) return 'It has nothing to grip with, so it leaves only tracks.'; if (s.vol < 12 && s.dn < 12) return this.moved > 40 ? 'It picks things up and drops them. Nothing it makes lasts.' : 'It can lift things. It mostly chooses not to.';
    const cover = s.up / this.n ** 2, shape = s.vol < 14 ? null : s.ring > 0.62 && s.parts < 16 ? 'a ring wall' : s.hi > 9 && s.steep > 0.28 ? (s.parts > 12 ? 'separate pillars' : 'steep, joined towers') : s.steep > 0.3 ? (s.parts < 7 ? 'long walls' : 'short walls and stacks') : cover > 0.42 ? 'a rough pavement' : s.parts > 55 && s.hi < 5 ? 'a wide scatter of placed pieces' : s.parts > 22 ? 'many small heaps' : s.hi < 3 ? 'low spreading beds' : s.parts < 5 ? 'one broad mound' : 'rounded mounds'; const dig = s.dn > s.up * 0.8 ? `It digs: ${s.dn} pits here` : null;
    return [shape && `Its kind makes ${shape} of ${s.fav.n}, up to ${m(s.hi)} high.`, dig && (shape ? `It also leaves ${s.dn} pits.` : `${dig}.`)].filter(Boolean).join(' ');
  }
  /** Runs of like stuff become single pieces to draw: [cx, cz, base, height, material, fused] in cells and units */
  pieces(cap = 4000) { const o = [], { h, n, cells } = this; for (let i = 0; i < n * n && o.length < cap; i++) { const x = i % n - n / 2 + 0.5, z = ((i / n) | 0) - n / 2 + 0.5, st = cells[i], f = this.fuse[i]; if (h[i] < -0.5) { o.push([x, z, 0, 0.06, -1, 0]); continue; } if (!st.length) continue; const base = 0; if (f > 0.4) { let k = 0; while (k < st.length) { let e = k; while (e < st.length && st[e] === st[k]) e++; o.push([x, z, base + k, e - k, st[k], 1]); k = e; } } else for (let k = Math.max(0, st.length - 14); k < st.length; k++) o.push([x, z, base + k, 1, st[k], 0]); } return o; }
}
const smoothNoise = (x, z, s) => { const X = Math.floor(x), Z = Math.floor(z), f = x - X, g = z - Z, q = (t) => t * t * (3 - 2 * t), v = (a, b) => u01(hash3(s ^ 0x77, (X + a) >>> 0, (Z + b) >>> 0)); return lerp(lerp(v(0, 0), v(1, 0), q(f)), lerp(v(0, 1), v(1, 1), q(f)), q(g)); };
