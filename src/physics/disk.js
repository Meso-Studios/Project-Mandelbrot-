// SYSTEM 17 - Planet birth. A gas-and-dust disk around every young star: oligarchic growth to isolation mass
// (Kokubo & Ida), a snow line, runaway gas capture onto big cores, orbital migration, then an age of giant
// impacts that ends only when neighbours sit far enough apart to be stable.
import { Rng, hash2, hash3 } from '../core/rng.js';
import { clamp, smooth, lerp, MSUN, MEARTH, AU, YR, GYR, G } from '../core/units.js';
import { starState } from './stars.js';
import { planetRadius, gravity, insolation, radiogenic } from './planet.js';
import { period, grAdvance, lockTime, hill, roche } from './orbits.js';

const V = 'a e i o u ae ia ei or an en is'.split(' '), CN = 'b c d f g h k l m n p r s t v z th sh kr tr vel dr st ph qu ny x'.split(' ');
export function properName(r, n = 0) { let s = ''; const k = n || 2 + r.int(2); for (let i = 0; i < k; i++) s += r.pick(CN) + r.pick(V); if (r.chance(0.5)) s += r.pick(['n', 's', 'r', 'l', 'th', 'x', 'm']); return s[0].toUpperCase() + s.slice(1); }

export function formSystem({ seed, M, Z, birth, laws, d, matter }) {
  const r = new Rng(seed), zams = starState(M, 0.05 * GYR * d.life, d), Ms = M;
  const feh = Math.log10(Math.max(Z, 1e-5) / 0.014);
  const name = properName(r), sys = { seed, name, M, Z, birth, planets: [], belts: [], log: [] };
  // Companion star (multiplicity rises with mass)
  if (r.chance(clamp(0.28 + 0.22 * Math.log10(Math.max(M / d.M0, 0.1)) + 0.1, 0.1, 0.8))) {
    const a = r.lognormal(45, 1.3); sys.companion = { M: M * r.range(0.15, 1), a: clamp(a, 0.05, 2e4), e: r.next() * 0.7, M0: r.range(0, 6.28) };
  }
  const aMax = sys.companion && sys.companion.a > 1 ? sys.companion.a * 0.25 : 1e9;
  const sigma0 = 7 * r.lognormal(1, 0.28) * Math.pow(10, feh) * Math.pow(Ms / d.M0, 1) * (matter ? matter.density : 1);     // solids g/cm² at 1 AU
  const snow = 2.7 * Math.pow(Ms / d.M0, 1.1) * r.range(0.85, 1.15), rc = r.lognormal(45, 0.25) * Math.sqrt(Ms), rin = Math.max(0.03, 0.04 * Math.sqrt(zams.L || 0.01)) * r.lognormal(2.2, 0.35);
  const tgas = clamp(r.lognormal(3.2, 0.22), 0.8, 12);                             // Myr until the gas is gone
  const slope = r.range(1.2, 1.6), gasZ = 0.014 * Math.pow(10, feh);
  const pebble = 3.4 * r.lognormal(1.2, 0.2);                                      // ice plus drifting pebbles pile up past the snow line
  sys.snow = snow; sys.disk = sigma0;
  // Embryos ten Hill radii apart
  let emb = [], a = rin * r.range(1, 1.6);
  while (a < Math.min(rc * 1.1, aMax) && emb.length < 90) {
    const sig = sigma0 * Math.pow(a, -slope) * (a > snow ? pebble : 1) * Math.exp(-((a / rc) ** 2)) * r.lognormal(1, 0.1);
    const Miso = 0.16 * Math.pow(sig / 10, 1.5) * a ** 3 * Math.pow(Ms, -0.5) * 1.3;
    const tg = 0.12 * Math.pow(Math.max(sig, 1e-3) / 10, -1) * Math.pow(a, 1.9) * Math.pow(Math.max(Miso, 1e-4), 1 / 3) * Math.pow(Ms, -1 / 6) * 0.35;
    let m = Miso * Math.min(1, (tgas * 1.8 / tg) ** 3); m = Math.max(m, 1e-5);
    emb.push({ a, a0: a, m, env: 0, cmf: clamp(r.normal(0.32, 0.07), 0.05, 0.8), water: a > snow ? r.range(0.35, 0.6) : 2e-4 * r.lognormal(1, 0.5) * smooth(0.3 * snow, 0.9 * snow, a) + 2e-5, hits: 0 });
    a += Math.max(10 * hill(a, m, Ms), a * 0.035) * r.range(0.8, 1.25);
  }
  // Runaway gas, gap opening and migration while the disk lives
  for (const e of emb) {
    const born = tgas * r.range(0.35, 0.8), left = tgas - born;
    if (e.m > 5) {
      const tKH = 1000 * Math.pow(e.m, -3) * 1.6;                                  // Myr, Kelvin-Helmholtz contraction
      if (tKH < left && e.a > 0.2) {
        const h = 0.033 * Math.pow(e.a, 0.25), Mth = 3 * h ** 3 * Ms * MSUN / MEARTH;
        const local = sigma0 / gasZ * Math.pow(e.a, 2 - slope) * 0.47 * Math.exp(-((e.a / rc) ** 2));   // gas in reach, Earth masses
        const Mg = Math.min(Mth * r.lognormal(2.6, 0.42), local * 2.2) * smooth(0, 1.2, left);
        e.env = Mg / (Mg + e.m); e.m += Mg;
        if (e.m > 60) { const drift = Math.exp(-r.exponential(1.5) * left / 3); e.a = Math.max(rin * 1.2, e.a * drift); e.giant = true; }
      } else e.env = clamp(0.02 * Math.pow(e.m / 5, 1.1) * r.lognormal(1, 0.3), 0, 0.25);
    } else if (e.m > 1.4) e.env = clamp(0.008 * Math.pow(e.m / 2, 1.4) * r.lognormal(1, 0.35), 0, 0.08);
    if (!e.giant && e.m > 0.8 && e.m < 40) e.a = Math.max(rin * r.range(1, 2.5), e.a * Math.exp(-r.exponential(1) * 0.35 * left * Math.min(e.m, 12) / 12 * Math.pow(e.a, -0.35)));
  }
  // Giant impacts: merge or eject until every pair is separated by enough mutual Hill radii
  const K = 3.46, need = r.range(17, 30), gap = r.range(1.3, 1.75) - 1;
  for (let pass = 0; pass < 600; pass++) {
    emb.sort((x, y) => x.a - y.a); let w = -1, worst = 1;
    for (let i = 0; i + 1 < emb.length; i++) {
      const p = emb[i], q = emb[i + 1], RH = Math.cbrt((p.m + q.m) * MEARTH / (3 * Ms * MSUN)) * (p.a + q.a) / 2;
      const big = p.giant || q.giant; let s = (q.a - p.a) / RH / (big ? K * 2.3 : need * (p.m + q.m < 0.3 ? 1.5 : 1));
      s = Math.min(s, (q.a / p.a - 1) / (q.a < 6 * snow ? gap : 0.2));
      if (s < worst) { worst = s; w = i; }
    }
    if (w < 0) break;
    const p = emb[w], q = emb[w + 1], big = p.m > q.m ? p : q, sm = big === p ? q : p;
    const vesc = 11.2 * Math.sqrt(big.m / planetRadius(big)), vorb = 29.8 * Math.sqrt(Ms / big.a);
    if (vesc > 1.1 * vorb && sm.m < big.m) {                                        // slingshot
      big.a *= 1 - 0.5 * Math.min(0.5, sm.m / big.m); big.ej = (big.ej || 0) + sm.m / big.m; sys.log.push({ k: 'eject', m: sm.m });
      if (big.giant && !sm.giant) { big.nearRubble = true; }
    } else {
      const m = p.m + q.m, core = p.m * (1 - p.env) + q.m * (1 - q.env), e2 = (p.m * p.env + q.m * q.env) * (big.giant ? 1 : 0.35);
      big.a = m / (p.m / p.a + q.m / q.a); big.cmf = clamp((p.cmf * p.m + q.cmf * q.m) / m + (sm.m / big.m > 0.3 && r.chance(0.15) ? r.range(0.05, 0.3) : 0), 0.03, 0.85);
      big.water = (p.water * p.m + q.water * q.m) / m; big.env = e2 / (core + e2); big.m = core + e2; big.giant = p.giant || q.giant;
      if (sm.m / big.m > 0.04) { big.hits = (p.hits || 0) + (q.hits || 0) + 1; big.last = sm.m / big.m; }
    }
    emb.splice(emb.indexOf(sm), 1);
  }
  // Rubble where a giant kept planets from finishing
  const giants = emb.filter((e) => e.giant);
  if (giants.length) { const g = giants[0]; const inn = emb.filter((e) => e.a < g.a && !e.giant).pop(); const lo = inn ? Math.max(inn.a * 1.35, g.a * 0.38) : g.a * 0.4, hi = g.a * 0.66; if (hi > lo * 1.1) sys.belts.push({ a0: lo, a1: hi, m: 5e-4 * r.lognormal(1, 0.6), ice: lo > snow }); emb = emb.filter((e) => !(e.a > lo && e.a < hi && e.m < 0.05)); }
  const last = emb.filter((e) => e.m > 1).pop(); const kb = Math.max(rc * 0.7, last ? last.a * 1.3 : 0);
  if (kb < aMax) sys.belts.push({ a0: kb, a1: kb * r.range(1.4, 2), m: 0.05 * r.lognormal(1, 0.6), ice: true });
  emb = emb.filter((e) => e.m > (e.a > snow * 6 ? 5e-4 : 0.01)).slice(0, 14);
  emb.forEach((e, i) => sys.planets.push(finishPlanet(e, i, sys, r, { laws, d, matter, zams, snow })));
  return sys;
}

function finishPlanet(e, i, sys, r, { laws, d, matter, zams, snow }) {
  const Ms = sys.M, F = insolation(zams.L, e.a) / 1361;
  if (!e.giant && e.env > 0) {                                                      // starlight strips thin envelopes (the radius valley)
    const keep = Math.exp(-0.6 * Math.pow(F / 60, 0.9) * Math.pow(e.m / 4, -1.6) * Math.pow(e.env / 0.02, -0.6)); e.env *= keep; if (e.env < 1.5e-3) e.env = 0;
    if (e.m < 1.6) e.env = 0;
  }
  const rho = matter ? matter.density : 1;
  const p = {
    i, id: i, seed: hash3(sys.seed, 0x9e1, i), name: `${sys.name} ${String.fromCharCode(98 + i)}`, m: e.m, a: e.a, env: e.env, cmf: e.cmf, water: e.env > 0.3 ? 0.02 : e.water, giant: !!e.giant, hits: e.hits, F,
    e: clamp(r.rayleigh(e.ej ? clamp(0.08 + 0.4 * e.ej, 0.05, 0.4) : e.m < 0.05 ? 0.08 : 0.025), 0, 0.9), inc: r.rayleigh(e.ej ? 0.06 : 0.02), O: r.range(0, 6.283), w: r.range(0, 6.283), M0: r.range(0, 6.283),
  };
  if (e.a < 0.08) p.e *= 0.08;                                                       // tides round close orbits
  p.r = planetRadius({ m: p.m, cmf: p.cmf, water: p.water, env: p.env, F }) / Math.cbrt(rho);
  p.g = gravity(p.m, p.r) * laws.G; p.rho = 5.514 * p.m / p.r ** 3;
  p.prec = grAdvance(p.a, p.e, Ms, laws) + 2e-6 * r.next();
  p.period = period(p.a, Ms, laws.G);
  p.rot0 = p.giant ? r.lognormal(10.5, 0.08) : clamp(r.lognormal(e.hits ? 14 : 22, 0.3), 2.5, 2000);
  p.obliq = p.giant ? Math.abs(r.normal(0, 0.35)) : Math.acos(r.range(e.hits ? -0.3 : 0.2, 1));
  p.lock = lockTime(p.m, p.r, p.a, Ms, !p.giant);
  // Volatile budget (bars if all outgassed) by where the building blocks formed
  const g2 = p.m * p.m / p.r ** 4;                                                  // m g / 4πr² relative to Earth
  p.vol = { N2: 1.9 * r.lognormal(1, 0.35) * g2, CO2: 75 * r.lognormal(1, 0.35) * g2, H2O: 270 * (p.water / 2.6e-4) * g2 * 1.0, Ar: 0.01 * g2 };
  p.oceans = p.water / 2.6e-4 * p.m;                                                // Earth oceans
  p.relief = clamp(8.5 * 9.81 / p.g, 1, 40);                                        // km, set by rock strength
  p.ocean = p.water < 1e-6 ? 0 : clamp(Math.pow(p.water / 2.6e-4 * p.r ** 0 * (p.m / p.r ** 2) / p.relief * 8.5, 0.5) * 0.71, 0, 1);
  p.plates = clamp(smooth(0.25, 0.9, p.m) * smooth(12, 5, p.m) * (p.water > 1e-5 ? 1 : 0.15) * (e.a ? 1 : 0), 0, 1);
  p.nplates = 5 + r.int(12);
  // Moons
  p.moons = [];
  if (!p.giant && e.hits && r.chance(0.45)) p.moons.push(moon(p, r, 0, p.m * 0.0123 * r.lognormal(1, 0.35), 60 * r.lognormal(1, 0.12), 'debris', Ms));
  if (p.giant || p.env > 0.05) {
    const n = 2 + r.int(5); let x = 5 * r.range(0.9, 1.4), total = p.m * 1e-4 * r.lognormal(1.6, 0.25);
    for (let k = 0; k < n; k++) { const m = total * r.beta(1.2, 3) * 1.1; if (m > 1e-6) p.moons.push(moon(p, r, k, m, x, 'disk', Ms)); x *= r.range(1.5, 1.75); }
  } else if (r.chance(0.3)) p.moons.push(moon(p, r, p.moons.length, 1e-8 * r.lognormal(1, 0.8), r.range(3, 12), 'captured', Ms));
  const rl = 2.44 * Math.cbrt(p.rho / (e.a > snow ? 1.0 : 2.7));
  if (p.giant || p.env > 0.05 ? r.chance(0.45) : r.chance(0.02)) p.ring = { in: 1.1 + r.next() * 0.2, out: Math.min(rl, 2.6) * r.range(0.8, 1), tau: clamp(r.lognormal(0.25, 0.6), 0.004, 1.5), seed: r.u32(), ice: e.a > snow };
  return p;
}
function moon(p, r, k, m, a, origin, Ms) {
  const icy = origin === 'disk' && p.a > 1.5, water = icy ? r.range(0.05, 0.5) * smooth(4, 14, a) : 0, cmf = origin === 'debris' ? 0.03 : r.range(0.1, 0.35);
  const M = Math.max(m, 1e-9), R = planetRadius({ m: M, cmf, water }), P = 2 * Math.PI * Math.sqrt((a * p.r * 6.371e6) ** 3 / (6.6743e-11 * p.m * MEARTH));
  const forced = k < 3 && origin === 'disk' ? 0.005 : 0.0005;
  const tide = 2.3e4 * forced ** 2 / 2.5e-5 * R ** 5 * (p.m / 318) ** 2.5 / Math.pow(a / 5.9, 7.5) / Math.max(R * R, 1e-4) * 0.1;   // W/m² relative scale, Io ≈ 2
  return { k, id: k, seed: hash2(p.seed, 0x300 + k), name: `${p.name}-${k + 1}`, m: M, r: R, a, e: forced, inc: origin === 'captured' ? r.range(0, 2) : r.rayleigh(0.02), O: r.range(0, 6.28), w: 0, M0: r.range(0, 6.28), period: P, cmf, water, env: 0, g: gravity(M, R), rho: 5.514 * M / R ** 3, origin, tide, isMoon: true, giant: false };
}
