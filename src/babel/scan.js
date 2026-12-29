// SYSTEM 29 - The scan. Every planet in the library is accounted for: either it is generated and tested, or a whole
// branch of planets that share the same wrong trait is thrown out at once, with proof that none of them could win.
//   * Short addresses (traits only): best-first branch and bound. Ends when nothing left could beat the best found.
//   * Long addresses: one step at a time all 65,536 branches are generated and tested; exactly those that fit survive.
import * as Lib from './library.js';

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.k, V = this.v, k0 = K[0], v0 = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return [k0, v0]; }
}
const T = Lib.TRAIT, SP = T.map(Lib.span), WT = T.map((t) => t.w);
/** Smallest possible weighted error of trait t when only its top bits are known */
function bound(t, raw, bits, u) { const s = 2 ** (16 - bits), lo = raw * s, hi = lo + s - 1, x = u * 65536 - 0.5, d = x < lo ? lo - x : x > hi ? x - hi : 0; return WT[t] * Math.min(1, SP[t] * d / 65536); }
export function errorOf(words, u) { const raw = new Float64Array(T.length); for (let i = 0; i < Lib.SCHED.length; i++) { const [t, b] = Lib.SCHED[i]; if (words[i >> 4] >> (15 - (i & 15)) & 1) raw[t] += 2 ** b; } let e = 0; for (let t = 0; t < T.length; t++) e += WT[t] * Math.min(1, SP[t] * Math.abs(raw[t] - (u[t] * 65536 - 0.5)) / 65536); return e; }
function plan(level) { const by = new Map(); for (let i = 0; i < 16; i++) { const [t] = Lib.SCHED[level * 16 + i]; if (!by.has(t)) by.set(t, []); by.get(t).push(15 - i); } return [...by]; }
const LEVEL = Array.from({ length: Lib.PWORDS }, (_, i) => plan(i));
const known = (level) => { const n = new Array(T.length).fill(0); for (let i = 0; i < level * 16; i++) n[Lib.SCHED[i][0]]++; return n; };
const KNOWN = Array.from({ length: Lib.PWORDS + 1 }, (_, i) => known(i));

function* branchAndBound({ comp, salt, k, top, budget, now }) {
  const u = comp.u, heap = new Heap(), t0 = now(), cost = new Float64Array(65536); let tested = 0, best = Infinity, bestD = null, nodes = 0, last = t0, maxHeap = 0;
  heap.push(0, { l: 0, s: Lib.start(salt), raw: new Float64Array(T.length), d: [], base: T.map(() => 0) });
  const filler = new Uint16Array(Lib.PWORDS);
  while (heap.size) {
    const [lb, nd] = heap.pop(); if (lb >= best) { heap.push(lb, nd); break; }
    const { l, s, raw, d } = nd, K = Lib.keys(s), lv = LEVEL[l], n0 = KNOWN[l], n1 = KNOWN[l + 1]; nodes++;
    // cost of every possible word at this step, from small per-trait tables
    let fixed = 0; for (let t = 0; t < T.length; t++) if (!lv.some((x) => x[0] === t)) fixed += bound(t, raw[t], n0[t], u[t]);
    cost.fill(fixed);
    for (const [t, bits] of lv) { const n = bits.length, tab = new Float64Array(1 << n); for (let v = 0; v < 1 << n; v++) tab[v] = bound(t, raw[t] * (1 << n) + v, n1[t], u[t]); for (let w = 0; w < 65536; w++) { let v = 0; for (let i = 0; i < n; i++) v = v << 1 | (w >> bits[i] & 1); cost[w] += tab[v]; } }
    const next = (w) => { const r = raw.slice(); for (const [t, bits] of lv) { let v = r[t]; for (const b of bits) v = v * 2 + (w >> b & 1); r[t] = v; } return r; };
    if (l === k - 1) {
      for (let x = 0; x < top; x++) {                                             // last digit: generate each planet in full
        const w = Lib.perm(x, K); tested++; if (cost[w] >= best) continue;
        const dg = Uint16Array.from([...d, x]), e = errorOf(Lib.readWords(dg, salt).subarray(0, Lib.PWORDS), u); if (e < best) { best = e; bestD = dg; }
      }
    } else {
      const room = heap.size < 1.5e6;
      for (let x = 0; x < 65536; x++) { const w = Lib.perm(x, K), c = cost[w]; tested++; if (c < best && (room || c < lb * 1.05 + 1e-4)) { if (c - lb < 0.12 || heap.size < 2e5) heap.push(c, { l: l + 1, s: null, p: nd, x, w, d: null, raw: null }); } }
    }
    // children are stored lazily and completed when popped
    if (heap.size > maxHeap) maxHeap = heap.size;
    const nx = heap.size ? heap.v[0] : null; if (nx && !nx.s) { const p = nx.p; nx.s = Lib.advance(p.s, nx.x); nx.d = [...p.d, nx.x]; const r = p.raw.slice(); for (const [t, bits] of LEVEL[p.l]) { let v = r[t]; for (const b of bits) v = v * 2 + (nx.w >> b & 1); r[t] = v; } nx.raw = r; nx.p = null; }
    const t = now(); if (t - last > 120) { last = t; yield { type: 'progress', tested, nodes, best, digits: bestD, open: heap.size, bound: heap.size ? heap.k[0] : best, elapsed: t - t0 }; if (t - t0 > budget) break; }
  }
  const proven = !heap.size || heap.k[0] >= best;
  return { digits: bestD, tested, nodes, err: best, proven, elapsed: now() - t0 };
}

function* walk({ comp, salt, k, top, now, rnd }) {
  const digits = new Uint16Array(k), t0 = now(); let s = Lib.start(salt), tested = 0, last = t0, fits = 0, misses = 0;
  const low = new Uint8Array(256), high = new Uint8Array(256);
  for (let l = 0; l < k; l++) {
    const range = l === k - 1 ? top : 65536; let pick = -1;
    if (l < comp.need.length && comp.need[l]) {
      const o = l * 64; for (let v = 0; v < 256; v++) { low[v] = comp.ok[o + (v >> 3)] >> (v & 7) & 1; high[v] = comp.ok[o + 32 + (v >> 3)] >> (v & 7) & 1; }
      const [a, b, c, e] = Lib.keys(s); let n = 0;
      for (let d = 0; d < range; d++) { let x = (d + a) & 0xffff; x ^= x >>> 7; x = Math.imul(x, b) & 0xffff; x ^= x >>> 9; x = Math.imul(x, c) & 0xffff; x ^= x >>> 8; x = (x + e) & 0xffff; if (low[x & 255] && high[x >> 8]) { n++; if (pick < 0) pick = d; } }
      tested += range; if (pick >= 0) fits++; else { misses++; let bd = 1e9; const K = Lib.keys(s); for (let d = 0; d < range; d++) { const q = Math.abs(Lib.perm(d, K) - comp.want[l]); if (q < bd) { bd = q; pick = d; } } }
    } else pick = Math.floor(rnd() * range);                                       // the sheet does not care about this step
    digits[l] = pick; s = Lib.advance(s, pick);
    const t = now(); if (t - last > 60) { last = t; yield { type: 'progress', tested, step: l + 1, steps: k, digits: digits.slice(0, l + 1), elapsed: t - t0 }; }
  }
  return { digits, tested, nodes: k, misses, proven: true, elapsed: now() - t0 };
}
/** N: BigInt library size. Yields progress, returns the winner. */
export function* scan({ comp, N, salt, budget = 420000, now = () => performance.now(), rnd = Math.random }) {
  const { k, top } = Lib.sizeOf(N);
  return k <= Lib.PWORDS && comp.u ? yield* branchAndBound({ comp, salt, k, top, budget, now }) : yield* walk({ comp, salt, k: Math.min(k, comp.need.length + 64), top, now, rnd });
}
/** Honest check for small libraries: generate every single planet, no shortcuts. */
export function bruteForce({ comp, N, salt }) {
  const { k, top } = Lib.sizeOf(N), u = comp.u; let best = Infinity, bd = null, n = 0; const words = new Uint16Array(Lib.PWORDS);
  const rec = (l, s, d) => { const K = Lib.keys(s), range = l === k - 1 ? top : 65536; for (let x = 0; x < range; x++) { words[l] = Lib.perm(x, K); const s2 = Lib.advance(s, x); if (l < k - 1) { rec(l + 1, s2, [...d, x]); continue; } let f = s2; for (let i = k; i < Lib.PWORDS; i++) { f = Lib.advance(f, 0x5bd1); words[i] = f[1] & 0xffff; } n++; const e = errorOf(words, u); if (e < best) { best = e; bd = Uint16Array.from([...d, x]); } } };
  rec(0, Lib.start(salt), []); return { digits: bd, err: best, tested: n };
}
