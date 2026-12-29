import { defaultLaws, deriveLaws } from '../src/physics/laws.js'; import { Cosmology } from '../src/physics/cosmology.js';
import { climate, planetRadius, insolation } from '../src/physics/planet.js'; import { starState, imf, hawkingT, evaporation, habitableZone, msLife } from '../src/physics/stars.js';
import { NBody, grAdvance, period, orbitPos, lockTime } from '../src/physics/orbits.js'; import { formSystem } from '../src/physics/disk.js'; import { Matter, binding, MIXES } from '../src/physics/matter.js';
import { GYR, YR } from '../src/core/units.js'; import { Rng } from '../src/core/rng.js'; import { ok, near, done } from './h.mjs';
const L = defaultLaws(), d = deriveLaws(L), c = new Cosmology(L);
const sun = starState(1, 4.57 * GYR, d); near('Sun L', sun.L, 1, 0.04); near('Sun R', sun.R, 1, 0.03); near('Sun T', sun.T, 5772, 0.02);
near('Sun MS life Gyr', msLife(1, d) / GYR, 10.5, 0.1); const s10 = starState(10, 1e6 * YR, d); near('10 Msun L', s10.L, 5700, 0.2);
near('Hawking T of Msun', hawkingT(1), 6.17e-8, 0.01); near('BH evaporation yr', evaporation(1) / YR, 2.1e67, 0.05);
const hz = habitableZone(sun, d); ok('Earth in habitable zone', hz[0] < 1 && hz[1] > 1.4 && hz[1] < 1.8, hz.map((x) => x.toFixed(2)).join('-'));
const E = climate({ S: 1361, gases: { N2: 0.78, O2: 0.21, CO2: 0.0004, CH4: 1.8e-6, H2: 0, Ar: 0.0093 }, ocean: 0.71 });
near('Earth T', E.T, 288, 0.01); near('Earth albedo', E.albedo, 0.3, 0.12); ok('Earth ice caps', E.ice > 0.02 && E.ice < 0.25, `${E.ice.toFixed(2)} ${E.Tmin.toFixed(0)}..${E.Tmax.toFixed(0)}K`);
const V = climate({ S: 2601, gases: { N2: 3.2, O2: 0, CO2: 89, CH4: 0, H2: 0, Ar: 0 }, ocean: 0, water: 1e-5, grav: 8.87, rotH: 5832 }); near('Venus T', V.T, 737, 0.06);
const M = climate({ S: 586, gases: { N2: 0.00018, O2: 0, CO2: 0.0061, CH4: 0, H2: 0, Ar: 0.0001 }, ocean: 0, water: 0, grav: 3.71 }); near('Mars T', M.T, 212, 0.06);
const snow = climate({ S: 1361, gases: { N2: 0.78, O2: 0.21, CO2: 0.0004, CH4: 0, H2: 0, Ar: 0.0093 }, ocean: 0.71, T0: 215 }); ok('snowball is a second stable state', snow.snowball, snow.T.toFixed(0));
const hot = climate({ S: 1361 * 1.6, gases: { N2: 0.78, O2: 0.21, CO2: 0.0004, CH4: 0, H2: 0, Ar: 0.0093 }, ocean: 0.71, water: 1 }); ok('runaway greenhouse when too close', hot.T > 500, hot.T.toFixed(0));
for (const [n, a, r] of [['Earth', { m: 1 }, 1], ['Mars', { m: 0.107, cmf: 0.24 }, 0.532], ['Jupiter', { m: 317.8, env: 0.92, F: 0.037 }, 11], ['Saturn', { m: 95.2, env: 0.8, F: 0.011 }, 9.3], ['Neptune', { m: 17.1, env: 0.12, water: 0.5, F: 0.001 }, 3.88]]) near(`${n} radius`, planetRadius(a), r, 0.12);
near('Mercury precession ″/century', grAdvance(0.3871, 0.2056, 1) * 206265 * 100 * YR / period(0.3871, 1), 42.98, 0.005);
ok('Mercury locks, Earth does not', lockTime(0.055, 0.383, 0.387, 1) < 4.5 * GYR && lockTime(1, 1, 1, 1) > 10 * GYR);
{ const nb = new NBody([{ m: 1, r: 0.004, x: [0, 0, 0], v: [0, 0, 0] }, { m: 3e-6, r: 4e-5, x: [1, 0, 0], v: [0, 0, 6.2832] }, { m: 9.5e-4, r: 4.6e-4, x: [5.2, 0, 0], v: [0, 0, 2.755] }], L); nb.recentre(); const e0 = nb.energy(); for (let i = 0; i < 20000; i++) nb.step(0.005); near('N-body energy drift after 100 yr (ratio)', nb.energy() / e0, 1, 1e-5); ok('Earth still bound', Math.hypot(...nb.b[1].x) > 0.9 && Math.hypot(...nb.b[1].x) < 1.1); }
{ const nb = new NBody([{ m: 1, r: 0.004, x: [0, 0, 0], v: [0, 0, 0] }, { m: 3e-6, r: 4e-5, x: [1, 0, 0], v: [0, 0, 6.2832 * 1.01] }], { ...L, D: 4 }); let far = 1; for (let i = 0; i < 40000 && nb.b.length > 1; i++) { nb.step(0.002); far = Math.max(far, Math.hypot(...(nb.b[1]?.x || [99]))); } ok('4D orbits are unstable', nb.b.length === 1 || far > 3, far); }
{ const r = new Rng(3); let n = 0, m = 0, big = 0; for (let i = 0; i < 1e5; i++) { const x = imf(r.next()); m += x; n++; if (x > 8) big++; } near('IMF mean mass', m / n, 0.6, 0.35); ok('about 1% above 8 Msun', big / n > 0.003 && big / n < 0.02, big / n); }
near('Fe-56 binding MeV/A', binding(56, 26, L) / 56, 8.79, 0.02); const mt = new Matter(L, d, c.bbn, 42); near('U-238 half life log yr', mt.table[91].logHalf, 9.65, 0.25); ok('lead stable-ish', mt.table[81].logHalf > 15, mt.table[81].logHalf);
{ let s = 0; for (let i = 0; i < 1e5; i++) if (mt.atom(9, i, MIXES.rock).strange) s++; ok('exactly 1 in 5 atoms strange', Math.abs(s - 2e4) <= 1, s); }
const cnt = {}; let hzr = 0, np = 0, gi = 0; for (let i = 0; i < 400; i++) { const S = formSystem({ seed: i * 77 + 1, M: 1, Z: 0.014, birth: 0, laws: L, d, matter: mt }); np += S.planets.length; if (S.planets.some((p) => p.giant)) gi++; for (const p of S.planets) { const k = p.giant ? 'giant' : p.env > 0.03 ? 'neptune' : p.env > 0 ? 'mini' : p.m > 0.3 ? 'rocky' : 'small'; cnt[k] = (cnt[k] || 0) + 1; if (p.a > hz[0] && p.a < hz[1] && p.env === 0 && p.m > 0.3 && p.m < 5) hzr++; } }
console.log(cnt, 'planets/star', np / 400, 'giant hosts', gi / 400, 'HZ rocky/star', hzr / 400);
const S = formSystem({ seed: 5, M: 1, Z: 0.02, birth: 0, laws: L, d, matter: mt }); console.log(S.planets.map((p) => `${p.name} a=${p.a.toFixed(2)} m=${p.m.toPrecision(3)} r=${p.r.toFixed(2)} env=${p.env.toFixed(3)} w=${p.water.toExponential(1)} oc=${p.ocean.toFixed(2)} moons=${p.moons.length}`).join('\n'));
done();
