// SYSTEM 32 - Brains from genes. The regulatory network that builds the body also lays out the mind: how many units,
// which areas exist, who talks to whom, how fast signals run and how links change with use.
// SYSTEM 33 - Procedural wiring. A big brain has more links than any computer can store, so none are stored. Link k of
// unit i is a pure function of genome, i and k (Izhikevich 2005; Knight & Nowotny 2021). All of them exist; the ones
// you look at, or that the live simulation is running, are worked out on the spot.
import { Rng, hash2, hash3, hash4, u01 } from '../core/rng.js';
import { clamp, lerp, smooth } from '../core/units.js';
import { T, GENES } from './dna.js';
import { settle, NREG } from './regulation.js';

const JOB = ['sight', 'touch', 'taste of the air', 'hearing', 'movement', 'balance', 'hunger', 'fear', 'memory', 'mapping', 'others’ faces', 'planning', 'speech', 'self'];
export function connectome(body, origin) {
  const { x, net, hash } = body, K = origin.kernel, r = new Rng(hash ^ 0xb7a1), think = origin.mindF > 0 && body.multi && !body.plant && x[T.nerve] > 0.3;
  if (!think) return { units: 0, links: 0, per: 0, areas: [], P: [], K, hash, exc: 0.8 };
  // Brain mass from body mass (Jerison's 2/3 law) times a lift set by the brain gene; packing falls slowly with size
  const grams = body.mass * 1000, bm = 0.12 * Math.pow(Math.max(grams, 1e-9), 2 / 3) * Math.pow(10, 2.4 * (x[T.brain] - 0.6)) * clamp(origin.mindF, 0.1, 1), unitVol = Math.pow(K.size / 1.6e-5, 3), units = clamp(bm * 6.4e7 * Math.pow(Math.max(bm, 1e-6), -0.03) / unitVol, 12, 1e15);
  const per = clamp(Math.pow(10, 1.2 + 2.6 * x[T.brain] * (0.6 + 0.4 * x[T.nerve])), 6, Math.min(3e4, units / 2)), nA = clamp(Math.round(2 + 0.9 * Math.log10(units) * (0.4 + x[T.brain])), 2, 16), areas = [];
  for (let a = 0; a < nA; a++) {
    const f = new Float32Array(NREG); for (let j = 0; j < NREG; j++) f[j] = net.reg[j] * (0.3 + 1.7 * u01(hash3(hash, 0x40 + j, a))); const e = settle(net, f), id = Array.from(e.subarray(GENES)), job = JOB[a < 8 ? a : a];
    areas.push({ job: job || 'self', id, share: 0.3 + e[T.brain] + (a === 0 ? x[T.eyes] : 0) + (a > 8 ? 2 * x[T.brain] : 0), inh: clamp(0.12 + 0.22 * e[T.nerve], 0.1, 0.4), pos: r.unitVec().map((v, i) => v * (i === 0 ? 0.9 : 0.65) * Math.cbrt(r.next())) });
  }
  const S = areas.reduce((q, a) => q + a.share, 0); areas.forEach((a) => (a.share /= S));
  // Axons follow matching surface labels: areas with alike switch patterns find each other, distance costs
  const P = areas.map((a) => { const row = areas.map((b) => { let d = 0; for (let j = 0; j < NREG; j++) d += (a.id[j] - 0.5) * (b.id[j] - 0.5); const dist = Math.hypot(...a.pos.map((v, i) => v - b.pos[i])); return Math.exp(6 * d - dist / (0.25 + 1.6 * K.reach)) * b.share; }), s = row.reduce((p, q) => p + q, 0); return row.map((v) => v / s); });
  return { units, links: units * per, per, areas, P, K, hash, grams: bm, exc: 1 - areas.reduce((q, a) => q + a.share * a.inh, 0), learn: 0.02 * (0.3 + x[T.brain]) * K.plastic };
}
/** Link k of unit i (i may be any integer up to `units`): who it listens to and how strongly. */
export function link(C, i, k) {
  const hi = Math.floor(i / 4294967296) >>> 0, lo = i >>> 0, h = hash4(C.hash, lo, hi, k), h2 = hash2(h, 77), h3 = hash2(h, 78); let a = 0, f = i / C.units; while (a < C.areas.length - 1 && f > C.areas[a].share) { f -= C.areas[a].share; a++; }
  let b = 0, u = u01(h); while (b < C.areas.length - 1 && u > C.P[a][b]) { u -= C.P[a][b]; b++; } let o = 0; for (let q = 0; q < b; q++) o += C.areas[q].share;
  const from = Math.floor((o + u01(h2) * C.areas[b].share) * C.units), inh = u01(hash3(C.hash, from >>> 0, 5)) < C.areas[b].inh; return { from, w: (inh ? -1.9 : 0.5) * Math.exp(0.7 * (u01(h3) + u01(hash2(h3, 1)) - 1) * 2), a, b, delay: Math.hypot(...C.areas[a].pos.map((v, q) => v - C.areas[b].pos[q])) * Math.cbrt(C.grams || 1) * 0.01 / C.K.speed };
}

/** SYSTEM 34 - A working slice of that mind. A recurrent network drawn from the same wiring rule, small enough to run in
 *  real time, large enough to learn. It is tested, not declared, clever. */
export class LiveMind {
  constructor(C, n) {
    this.C = C; n = this.n = n ?? clamp(Math.round(14 * Math.max(0, Math.log10(Math.max(C.units, 10)) - 1) ** 1.55), 8, 420); const nA = C.areas.length, k = Math.min(n - 1, 4 + Math.round(Math.log2(C.per + 1) * 1.6)); this.k = k;
    this.area = new Uint8Array(n); { let a = 0, acc = C.areas[0]?.share ?? 1; for (let i = 0; i < n; i++) { while (a < nA - 1 && (i + 0.5) / n > acc) acc += C.areas[++a].share; this.area[i] = a; } }
    this.src = new Uint16Array(n * k); this.w = new Float32Array(n * k); const S = Math.max(1, Math.floor(C.units / n));
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const l = link(C, i * S, j); this.src[i * k + j] = Math.min(n - 1, Math.floor(l.from / C.units * n)); this.w[i * k + j] = l.w; }
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.trace = new Float32Array(n); this.leak = clamp(0.25 + 0.6 * C.K.lively, 0.15, 0.95); this.bias = Float32Array.from({ length: n }, (_, i) => (u01(hash3(C.hash, 9, i)) - 0.5) * 0.3); this.scale(0.96 * lerp(0.75, 1.02, C.K.edge));
  }
  scale(target) { let v = Float32Array.from({ length: this.n }, (_, i) => Math.sin(i * 12.9898) + 0.1), l = 1; for (let t = 0; t < 40; t++) { const q = new Float32Array(this.n); for (let i = 0; i < this.n; i++) for (let j = 0; j < this.k; j++) q[i] += this.w[i * this.k + j] * v[this.src[i * this.k + j]]; let s = 0; for (const z of q) s += z * z; l = Math.sqrt(s) || 1; v = q.map((z) => z / l); } for (let i = 0; i < this.w.length; i++) this.w[i] *= target / l; }
  /** input: values pushed into units by area index -> number, or a flat array spread by hashing */
  step(input, gain = 1) {
    const { n, k, src, w, x, y, leak, bias } = this;
    for (let i = 0; i < n; i++) { let s = bias[i]; for (let j = 0, p = i * k; j < k; j++, p++) s += w[p] * x[src[p]]; for (let q = 0; q < input.length; q++) { const h = hash3(this.C.hash, i, 100 + q); if ((h & 3) === 0) s += gain * input[q] * ((h >>> 8 & 255) / 127.5 - 1); } y[i] = (1 - leak) * x[i] + leak * Math.tanh(s); }
    this.x = y; this.y = x; for (let i = 0; i < n; i++) this.trace[i] += 0.1 * (this.x[i] - this.trace[i]); return this.x;
  }
  /** Hebbian change with the biosphere's own learning rule, gated by reward */
  learn(reward) { const { n, k, src, w, x, trace } = this, [a, b, c, d] = this.C.K.rule, e = this.C.learn * reward; if (!e) return; for (let i = 0; i < n; i++) for (let j = 0, p = i * k; j < k; j++, p++) { const pre = trace[src[p]], post = x[i]; w[p] = clamp(w[p] + e * (a * pre * post + b * pre * 0.2 + c * post * 0.2 + d * 0.02) - 0.0005 * w[p], -3, 3); } }
}
const ridge = (X, Y, lam = 1e-3) => { const n = X[0].length, A = Array.from({ length: n }, () => new Float64Array(n + 1)); for (let t = 0; t < X.length; t++) for (let i = 0; i < n; i++) { const v = X[t][i]; for (let j = i; j < n; j++) A[i][j] += v * X[t][j]; A[i][n] += v * Y[t]; } for (let i = 0; i < n; i++) { A[i][i] += lam * X.length; for (let j = 0; j < i; j++) A[i][j] = A[j][i]; } for (let i = 0; i < n; i++) { const p = A[i][i] || 1e-9; for (let j = i + 1; j < n; j++) { const f = A[j][i] / p; if (f) for (let q = i; q <= n; q++) A[j][q] -= f * A[i][q]; } } const w = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * w[j]; w[i] = s / (A[i][i] || 1e-9); } return w; };
/** Give the live slice real tasks and report real scores. Remembering, combining, and telling patterns apart. */
export function mindTest(C, seed = 1) {
  if (!C.units) return { memory: 0, logic: 0, patterns: 0, score: 0, n: 0 };
  const m = new LiveMind(C, Math.min(150, clamp(Math.round(9 * Math.max(0.3, Math.log10(Math.max(C.units, 10)) - 1) ** 1.35), 6, 150))), r = new Rng(seed), T0 = 420, u = Array.from({ length: T0 }, () => (r.chance(0.5) ? 1 : -1)), X = []; for (let t = 0; t < T0; t++) X.push([1, ...m.step([u[t]], 0.7)]);
  const tr = [60, 300], te = [300, T0], fit = (f) => { const w = ridge(X.slice(...tr), Array.from({ length: tr[1] - tr[0] }, (_, i) => f(tr[0] + i))); let ok = 0; for (let t = te[0]; t < te[1]; t++) { let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * X[t][i]; if (Math.sign(s) === f(t)) ok++; } return ok / (te[1] - te[0]); };
  let mem = 0; for (let d = 1; d <= 24; d += d < 6 ? 1 : 3) { const a = fit((t) => u[t - d]); if (a > 0.8) mem = d; else break; } const logic = fit((t) => u[t - 1] * u[t - 2]);
  const protos = Array.from({ length: 5 }, () => Array.from({ length: 6 }, () => r.normal())), trial = (p) => { m.x.fill(0); let o; for (let t = 0; t < 6; t++) o = m.step([p[t] + r.normal(0, 0.55), p[(t + 2) % 6]], 0.8); return Float32Array.from(o); }, mean = protos.map((p) => { const s = new Float32Array(m.n); for (let k = 0; k < 6; k++) trial(p).forEach((v, i) => (s[i] += v / 6)); return s; }); let hit = 0; for (let k = 0; k < 100; k++) { const c = k % 5, o = trial(protos[c]); let b = -1, bd = 1e9; mean.forEach((q, j) => { let d = 0; for (let i = 0; i < m.n; i++) d += (q[i] - o[i]) ** 2; if (d < bd) { bd = d; b = j; } }); if (b === c) hit++; }
  return { memory: mem, logic, patterns: hit / 100, n: m.n, score: Math.round(100 * (0.4 * Math.min(1, mem / 12) + 0.35 * clamp((logic - 0.5) * 2, 0, 1) + 0.25 * clamp((hit / 100 - 0.2) / 0.8, 0, 1))) };
}
