import { defaultLaws, deriveLaws, nucleosynthesis } from '../src/physics/laws.js'; import { Matter } from '../src/physics/matter.js'; import { history, civAt } from '../src/life/evolution.js'; import { Heredity, bodyPlan } from '../src/life/dna.js';
import { lockTime, period } from '../src/physics/orbits.js'; import { GYR, YR } from '../src/core/units.js'; import { Rng } from '../src/core/rng.js'; import { ok, near, done } from './h.mjs';
const L = defaultLaws(), d = deriveLaws(L), m = new Matter({ ...L, strange: 0 }, d, nucleosynthesis(L, d), 1);
const earth = (seed, o = {}) => ({ name: 'Test', seed, m: 1, r: 1, a: 1, env: 0, cmf: 0.325, water: 2.6e-4, giant: false, hits: 2, g: 9.81, rho: 5.51, rot0: 15, obliq: 0.41, lock: lockTime(1, 1, 1, 1), period: period(1, 1), vol: { N2: 1.9, CO2: 75, H2O: 270, Ar: 0.01 }, ocean: 0.71, plates: 1, moons: [{ m: 0.0123 }], tide: 0, ...o });
const h = new Heredity(7, 4), r = new Rng(1); const code = h.code; ok('code uses all 20 amino acids + stop', new Set(code).size === 21, new Set(code).size);
{ let g = h.random(r), s = 0, n = 0; for (let i = 0; i < 500; i++) { const [q, t] = h.mutate(g, r, null); s += Math.abs(h.trait(q, t) - h.trait(g, t)); n++; } console.log('   mean trait jump per mutation', (s / n).toFixed(3)); }
let withLife = 0, ox = 0, multi = 0, minds = 0, tl = [], tox = [], tm = [], ms = 0; const N = 300; let exo = {}, firsts = 0;
for (let i = 0; i < N; i++) {
  const t0 = Date.now(), H = history({ planet: earth(1000 + i * 17), star: { M: 1 }, laws: L, d, matter: m, seed: 5 }); ms += Date.now() - t0;
  const f = (n) => H.events.find((e) => e.n.startsWith(n)); const a = f('Life begins'), o = f('Oxygen'), c = f('Cells hold');
  if (a) { withLife++; tl.push(a.t / GYR); } if (o) { ox++; tox.push(o.t / GYR); } if (c) { multi++; tm.push(c.t / GYR); } if (H.civ) minds++;
  for (const o of H.origins) { exo[`${o.scaffold}/${o.solvent}/${o.carrier}/${o.mind}`] = (exo[`${o.scaffold}/${o.solvent}/${o.carrier}/${o.mind}`] || 0) + 1; firsts += o.normal; }
  const at = H.frames.reduce((b, q) => (Math.abs(q.t - 4.5 * GYR) < Math.abs(b.t - 4.5 * GYR) ? q : b));
  if (i < 8) console.log(`#${i} T4.5=${at.T.toFixed(0)}K CO2=${(at.CO2 * 1e6).toFixed(0)}ppm O2=${(at.O2).toFixed(3)} N2=${at.N2.toFixed(2)} sp=${at.n} ice=${at.ice.toFixed(2)} life=${a ? (a.t / GYR).toFixed(2) : '-'} oxy=${o ? (o.t / GYR).toFixed(2) : '-'} multi=${c ? (c.t / GYR).toFixed(2) : '-'} civ=${H.civ ? H.civ.fate + ' K' + H.civ.peak.toFixed(2) + ' @' + (H.civ.start / GYR).toFixed(2) + ' y' + H.civ.years : '-'} nsp=${H.species.length} ends=${(H.events.filter((e) => e.type === 'sterile').pop()?.t / GYR || 0).toFixed(2)} fr=${H.frames.length} ext=${H.events.filter((e) => e.type === 'extinct').length}`);
}
console.log(exo);
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1]; console.log({ withLife, ox, multi, minds, N }, 'median Gyr', med(tl)?.toFixed(2), med(tox)?.toFixed(2), med(tm)?.toFixed(2), 'ms', ms / N);
ok('life is rare even on perfect Earths', withLife > N * 0.05 && withLife < N * 0.45, withLife / N); ok('minds are very rare', minds < N * 0.05, minds);
const mars = history({ planet: earth(5, { m: 0.107, r: 0.532, a: 1.52, g: 3.71, vol: { N2: 0.27 , CO2: 10, H2O: 5, Ar: 0.002 }, ocean: 0.2, plates: 0.1, water: 4e-5 }), star: { M: 1 }, laws: L, d, matter: m }); const mf = mars.frames.find((f) => f.t > 4.5 * GYR); ok('small cold planet loses its air', mf.P < 0.2, `P=${mf.P.toFixed(4)} T=${mf.T.toFixed(0)}`);
const ven = history({ planet: earth(6, { m: 0.815, r: 0.95, a: 0.723, g: 8.87, rot0: 2000 }), star: { M: 1 }, laws: L, d, matter: m }); const vf = ven.frames.find((f) => f.t > 4.5 * GYR); ok('planet at Venus distance cooks', vf.T > 500, `P=${vf.P.toFixed(1)} T=${vf.T.toFixed(0)} water=${vf.water.toExponential(1)}`);
const a1 = history({ planet: earth(77), star: { M: 1 }, laws: L, d, matter: m, seed: 1 }), a2 = history({ planet: earth(77), star: { M: 1 }, laws: L, d, matter: m, seed: 1 }), a3 = history({ planet: earth(77), star: { M: 1 }, laws: L, d, matter: m, seed: 2 });
const key = (q) => q.events.map((e) => e.n + e.t).join(); ok('same dice, same history', key(a1) === key(a2)); ok('new dice, new history', key(a1) !== key(a3));
done();
