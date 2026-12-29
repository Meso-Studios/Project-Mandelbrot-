// SYSTEM 19 - Planet history. Star, air, rock, ice and life are stepped together from molten birth to stellar death.
// SYSTEM 20 - Origin of life: a chance per unit time, set by water, warmth, energy and how readily chemistry copies itself.
// SYSTEM 21 - Natural selection: Kimura fixation of real mutations under frequency-dependent ecology.
// SYSTEM 22 - Speciation, extinction and the tree of life.
// SYSTEM 23 - Catastrophe: impacts, flood volcanism, nearby supernovae, all as Poisson processes with physical rates.
// SYSTEM 24 - Civilisation: knowledge, energy, war, warming and the Kardashev climb.
import { Rng, hash2, hash3 } from '../core/rng.js';
import { clamp, smooth, lerp, GYR, MYR, YR } from '../core/units.js';
import { starState } from '../physics/stars.js';
import { climate, insolation, radiogenic, totalP, psat, escapeV, jeans, WEIGHT } from '../physics/planet.js';
import { T, GENES } from './dna.js';
import { optimum, misfit, signals } from './adapt.js';
import { groundColor, pigmentRGB } from '../gfx/look.js';
import { media, sparkRate, rollOrigin, makeHeredity } from './genesis.js';

const ROOT = 'Arch Bry Cal Cten Dros Ech Fung Gast Hal Lept Mega Nect Ophi Pter Rhiz Sten Tetr Uro Veno Xen Zyg Acro Bath Cer Derm Eury Phyl Tham Lith Pyr Chlor Cyan Rhod Mel Leuc Orth Plat Trich'.split(' ');
const MID = 'o a i osa eno ali oni ura ive era odo ico'.split(' '), GEN = 'don saurus therium phyta nema ptera morpha stoma cystis ceras lepis derma pus theca spora coccus bacter gyra vora mys'.split(' ');
const EPI = 'magna parva alba nigra rubra viridis velox tarda montana marina sylvatica borealis australis communis rara vulgaris elegans robusta gracilis ferox placida lucida obscura longa brevis'.split(' ');
export const latin = (r) => `${r.pick(ROOT)}${r.pick(MID)}${r.pick(GEN)} ${r.pick(EPI)}`;

const kimura = (s, N) => { if (Math.abs(s) < 1e-9) return 1 / (2 * N); const a = -2 * s, b = -4 * N * s; if (b > 500) return 0; return clamp(Math.expm1(a) / Math.expm1(b), 0, 1); };

export function simulateHistory({ planet: p, star: { M, birth = 0 }, laws, d, matter, seed, maxT = 2e13 * YR, tweak = {}, snRate = 0.4, probe = false, progress = () => {} }) {
  const r = new Rng(hash2(p.seed, seed ?? 0x11fe)), k = d.Tchem * (matter?.bond ?? 1), end = Math.min(maxT, starState(M, 0, d).life ?? maxT);
  // How lucky this world's mix of minerals and tides is. Spans orders of magnitude, and nobody knows the true spread.
  const luck = (tweak.seed ? 60 : 0.022) * Math.pow(10, r.normal(0, 0.8)), origins = []; let H = null, O = null;
  const frames = [], events = [], species = [], alive = [];
  const vol = { ...p.vol }, gas = { N2: 0, O2: 0, CO2: 0, CH4: 0, H2: p.env > 1e-3 ? 50 : 0.5, Ar: 0 }; let water = clamp(p.vol.H2O / 270, 0, 200);
  let bands = null, life = false, everLife = false, sub = false, euk = false, biomass = 0, civ = null, tCarbon = 0, prevSnow = false, prevLiquid = false, oxi = false, landLife = false, dead = false, lastBig = -1, prevRun = false, uid = 0, everMedia = false;
  const say = (t, type, n, x = '', mag = 0, extra) => events.push({ t, type, n, x, mag, ...extra });
  const solid = p.env < 0.003, Ve = escapeV(p.m, p.r);
  const addSp = (t, parent, genome, full = H.full(genome)) => { const s = { id: uid++, parent: parent ? parent.id : -1, born: t, died: Infinity, name: latin(r), genome, x: full.x, net: full.net, o: origins.length - 1, share: 0.01, W: 0, peak: 0, muts: parent ? parent.muts : 0, hist: [], sig: Float32Array.from(H.sig || [0, 0, 0, 0]), opt: null, nz: parent && !r.chance(0.3) ? clamp(parent.nz + r.normal(0, 0.12), 0, 1) : r.beta(1.3, 1.6) };   // nz: the size of meal this lineage has specialised in; small meals are commonest
   species.push(s); alive.push(s); return s; };
  const kill = (s, t, why) => { s.died = t; s.why = why; const i = alive.indexOf(s); if (i >= 0) alive.splice(i, 1); };
  const hist = (t) => (t < 100 * MYR ? 3 * MYR : t < 8 * GYR ? 7 * MYR : t / 140);
  let t = 5 * MYR, step = 0;
  say(t, 'birth', `${p.name} forms`, `${p.hits || 0} giant impact${p.hits === 1 ? '' : 's'} built it.`);
  const st0 = starState(M, 100 * MYR, d);

  while (t < end && step < 2600) {
    const dt = Math.min(hist(t), end - t), dG = dt / GYR, st = starState(M, t, d);
    if (st.phase >= 8 && st.phase !== 12) break;
    const S = insolation(st.L, p.a) * (tweak.S ?? 1) * (civ?.dyson ? 1 - 0.3 * civ.dyson : 1);
    const locked = p.lock < t, rot = locked ? p.period / 3600 : p.giant ? p.rot0 : p.rot0 * (1 + 0.35 * t / (4.5 * GYR) * (p.moons[0] && p.moons[0].m > 0.003 * p.m ? 2.5 : 0.3)), age = t / GYR;
    const heat = (radiogenic(age) + (matter?.heat || 0) * 0.02) * Math.pow(p.m, 0.3) + (p.tide || 0);
    // --- air ---------------------------------------------------------------
    const tec = p.plates > 0.3 ? 1 : 0.25, V = clamp(heat, 0, 30) * tec;
    const field = p.m > 0.4 && rot < 400 ? 1 : 0.2;
    const xuv = (S / 1361) * (age < 0.1 * (st0.L < 0.1 ? 8 : 1) ? 100 : 100 * Math.pow(age / (0.1 * (st0.L < 0.1 ? 8 : 1)), -1.23)) * 0.12;
    if (solid) {
      const deg = 1 - Math.exp(-dG * (age < 0.2 ? 8 : 0.35 * tec));
      gas.N2 += vol.N2 * 0.6 * deg; vol.N2 *= 1 - deg; gas.Ar += vol.Ar * deg; vol.Ar *= 1 - deg; if (!prevLiquid) { gas.CO2 += vol.CO2 * deg; vol.CO2 *= 1 - deg; }   // rain locks it back into limestone
      const Tex = clamp(700 * Math.pow(xuv + 0.05, 0.35) * Math.pow(S / 1361, 0.1), 80, 12000);
      for (const g of ['H2', 'CH4', 'N2', 'O2', 'Ar', 'CO2']) {
        const lam = jeans(p.m * laws.G, p.r, WEIGHT[g] * (g === 'CO2' ? 1 : 0.6), Tex * (g === 'CO2' ? 0.55 : 1));
        const th = 400 * Math.exp(-lam * 0.55), strip = 0.16 * xuv * Math.pow(11.2 / Ve, 5) * (g === 'H2' ? 60 : 1) / field;   // thermal + energy-limited ("cosmic shoreline")
        gas[g] *= Math.exp(-dG * Math.min(400, th + strip));
      }
    }
    // --- climate -----------------------------------------------------------
    const oc = clamp(Math.sqrt(water / Math.max(1e-6, p.vol.H2O / 270)) * p.ocean, 0, 1);
    const co2 = tweak.CO2 ?? 1, G2 = { ...gas, CO2: gas.CO2 * co2 };
    const cl = solid ? climate({ S, gases: G2, grav: p.g * 1, obliq: p.obliq, rotH: Math.min(rot, 6000), ocean: oc, water, k, starT: st.T, T0: bands || 320 * k }) : { T: 278 * Math.pow(S / 1361, 0.25), Tmin: 0, Tmax: 0, ice: 0, vap: 0, P: 1000, bands: new Float64Array(24).fill(278 * Math.pow(S / 1361, 0.25)), albedo: 0.4, liquid: false };
    bands = cl.bands; const Tk = cl.T / k, liquid = solid && cl.liquid && water > 1e-3;
    if (solid) {
      if (liquid) {                                                                  // silicate weathering thermostat (Walker, Hays & Kasting 1981)
        const land = Math.max(0.06, 1 - oc) / 0.29, W = Math.pow(gas.CO2 / 3e-4 + 1e-9, 0.35) * Math.exp((Tk - 288) / 13) * land * (landLife ? 1.6 : 1) * (1 - cl.ice * 0.96);
        const x = Math.log(Math.max(V, 0.02) / Math.max(W, 1e-9)); gas.CO2 *= Math.exp(clamp(x * Math.min(1, dG * 60) * 0.7, -3, 3)); gas.CO2 = clamp(gas.CO2, 4e-6, p.vol.CO2 + 1);
        if (cl.snowball) gas.CO2 = Math.max(gas.CO2, 1e-3) + V * 6 * dG;            // no rain, no weathering: volcanoes win in the end
      } else gas.CO2 = Math.min(gas.CO2 + V * 1.2 * dG * (vol.CO2 > 0 ? 1 : 0.02), p.vol.CO2);
      const Tw = cl.Tmin - 42 / (1 + 25 * cl.P), frost = 1.333e-3 * Math.pow(10, 9.81066 - 1347.79 / Math.max(60, Tw));                 // dry-ice cold trap at the winter pole
      if (gas.CO2 > frost) { vol.CO2 += gas.CO2 - frost; gas.CO2 = frost; }
      if (cl.vap > 0.15) water *= Math.exp(-dG * clamp(cl.vap, 0, 1) * 1.3 * clamp(xuv + 0.25, 0, 4) * Math.pow(11.2 / Ve, 2));   // hydrogen lost to space
      else if (cl.P < 0.006 && water > 0 && cl.T > 180) water *= Math.exp(-dG * 1.5);
      if (cl.snowball && !prevSnow && liquid !== prevLiquid) say(t, 'ice', 'Global freeze', 'Ice reached the equator. White ground throws the light away.', 0.6);
      if (!cl.snowball && prevSnow && t > 60 * MYR && Tk > 260) say(t, 'thaw', 'The ice breaks', 'Volcanic carbon dioxide finally melted the globe.', 0.5);
      if (cl.runaway && !prevRun && t > 200 * MYR && water > 0.01) say(t, 'boil', 'Oceans boil away', 'Steam traps heat, heat makes steam.', 1);
      if (liquid && !prevLiquid && !frames.some((f) => f.liquid)) say(t, 'rain', 'First oceans', `${(oc * 100).toFixed(0)}% of the surface drowns.`, 0.3);
      prevSnow = cl.snowball; prevLiquid = liquid; prevRun = cl.runaway;
    }
    // --- catastrophes --------------------------------------------------------
    let blow = 0, cause = '';
    const imp = laws.impact * (0.012 + 6 * Math.exp(-age / 0.09)) * dG * 1000 * p.r * p.r * 0.35, ni = r.poisson(imp);
    let big = 0; for (let i = 0; i < Math.min(ni, 40); i++) big = Math.max(big, 3 * Math.pow(1 - r.next(), -1 / 2.1));   // diameter, km
    if (ni && big > 7 && solid) {
      const kf = clamp(0.25 * Math.log(big / 6) * Math.pow(1 / p.r, 0.6), 0, 1);
      if (big > 9 || life) { const dir = r.unitVec(); say(t, 'impact', `${big.toFixed(0)}-km impact`, `Strikes at ${(Math.sqrt(Ve * Ve + 300)).toFixed(0)} km/s.`, kf, { dir, size: big }); }
      if (kf > blow) { blow = kf; cause = 'impact'; }
      if (big > 350) { water *= 0.9; blow = 1; }
    }
    if (solid && r.chance(1 - Math.exp(-dG * 22 * clamp(heat, 0, 6) / 5 * (p.m > 0.2 ? 1 : 0.1)))) { const mag = r.beta(1.3, 4.2); if (mag > 0.42) { say(t, 'volcano', 'Flood basalts', 'Lava covers a continent and the air turns foul.', mag); if (mag > blow) { blow = mag; cause = 'volcanism'; } gas.CO2 *= 1 + mag * 2; } }
    if (r.chance(1 - Math.exp(-dG * snRate * d.stars))) { const pc = 10 * Math.cbrt(r.next()); const mag = clamp(1.1 - pc / 9, 0, 0.8) * (gas.O2 > 0.01 ? 1 : 0.4); if (pc < 9) { say(t, 'supernova', 'Nearby supernova', `${pc.toFixed(1)} parsecs away. Ozone is shredded.`, mag); if (mag > blow) { blow = mag; cause = 'radiation'; } } }
    // --- spark -------------------------------------------------------------
    const subOcean = solid && !liquid && water > 0.05 && (p.tide > 0.05 || (p.m > 0.05 && heat > 0.5)) && Tk < 273;
    const med = media({ solid, T: Tk, Tmin: cl.Tmin / k, Tmax: cl.Tmax / k, P: cl.P, water, liquid, subOcean, CO2: gas.CO2, icy: p.water > 0.03, oc });
    for (const k in med) if (med[k] > 0) everMedia = true; if (probe && !everMedia && t > 1.1 * GYR) break;
    if (!life && t > 80 * MYR) {
      const sp = sparkRate(med, Tk, d.life0, luck * laws.abio * (everLife ? 0.5 : 1));
      if (sp.sum > 0 && r.chance(1 - Math.exp(-sp.sum * dG))) {
        let u = r.next() * sp.sum, so = sp.list[0][1]; for (const [q, n] of sp.list) { so = n; if ((u -= q) < 0) break; } O = rollOrigin(r, so, { T: Tk, heat, tide: (p.tide || 0) + (p.moons?.[0]?.m > 0.003 * p.m ? 0.7 : 0), matter }, laws.bases, p.seed); origins.push(O); H = makeHeredity(O); euk = false; sub = subOcean;
        life = everLife = true; let g, x, best = null, bw = 1e9;
        for (let i = 0; i < 260; i++) { g = H.random(r); x = H.express(g); const w = 3 * Math.max(0, x[T.multi] - 0.4) + 3 * Math.max(0, x[T.cell] - 0.38) + 2 * Math.max(0, x[T.photo] - 0.45) + 3 * Math.abs(O.T0 + O.dT * x[T.topt] - Tk) / O.dT; if (w < bw) { bw = w; best = g; } }
        const s = addSp(t, null, best); s.share = 1; say(t, 'life', O.normal ? 'Life begins' : 'Life begins, but strangely', O.normal ? `${O.anomaly.text} A molecule makes a copy of itself, with a mistake.` : O.text, 1);
      }
    }
    const home = O ? med[O.solvent] || 0 : 0;
    // --- evolution -------------------------------------------------------------
    if (life) {
      const tb = bands, O2 = O.oxygenic ? gas.O2 : 0.12, light = sub ? 0 : clamp(S / 1361, 0, 2.5), Pt = totalP(gas), starPeak = clamp((2898 / st.T * 1000 - 350) / 500, 0, 1), land = 1 - oc;
      const nB = alive.length, plants = alive.reduce((q, s) => q + (s.x[T.photo] > 0.5 ? s.share : 0), 0), prey = biomass;
      const env = (x, crowd, nz) => {
        const to = O.T0 + O.dT * x[T.topt], wd = O.dT * (0.046 + 0.2 * x[T.trange]); let best = -99;
        if (sub) best = -(((Math.max(Tk, O.T0 + O.dT * 0.2) - to) / wd) ** 2); else for (let b = 0; b < 24; b += 2) { const q = -(((tb[b] / k - to) / wd) ** 2) - (O.solvent === 'water' && tb[b] / k < 262 ? 1.5 : 0); if (q > best) best = q; }
        let W = 0.8 * Math.max(best, -6) - 0.25 * x[T.trange];
        const ph = smooth(0.42, 0.6, x[T.photo]), ox = x[T.oxy], cx = x[T.cell], mu = smooth(0.42, 0.58, x[T.multi]) * smooth(0.36, 0.47, cx) * (euk ? 1 : 0), br = x[T.brain], hab = x[T.habitat];
        const o2e = O.oxygenic ? smooth(5e-4, 0.03, O2) : 0.55, aer = ox * o2e;                 // other chemistries burn other things
        W += ph * (1.25 * light / (0.35 + light) * (1 - 1.1 * Math.abs(x[T.pigment] - starPeak)) - 0.35) + (1 - ph) * (0.25 + 0.75 * clamp(prey, 0, 1) * (0.4 + 0.6 * aer));
        W += aer * 0.9 - (O.oxygenic ? (1 - ox) * smooth(1e-3, 0.02, O2) * 1.3 : 0) - ox * (1 - o2e) * 0.35;
        W += euk ? cx * (1.1 * aer - 0.25) : -1.6 * Math.max(0, cx - 0.42);
        W += mu * (0.9 * aer - 0.35 + 0.2 * smooth(0.02, 0.15, O2)) + (euk ? 0 : -2 * Math.max(0, x[T.multi] - 0.45)) - (euk ? 0.5 * Math.max(0, smooth(0.42, 0.58, x[T.multi]) - mu) : 0) - (1 - ph) * mu * 1.5 * (1 - clamp(prey / 0.4, 0, 1));   // bodies need whole cells, and grazers starve when nothing grows
        const animal = mu * (1 - ph);
        // what a body is good for depends on where it lives
        const sz = x[T.size], szMax = clamp(0.35 + 1.4 * Math.pow(O2 / 0.21 + 1e-4, 0.35) * Math.pow(9.8 / (p.g + 1), 0.25) - 0.45, 0.1, 1);
        W += mu * (0.12 * szMax - 5 * (sz - (0.06 + 0.94 * nz) * szMax) ** 2 - 2.4 * Math.max(0, sz - szMax)) - (1 - mu) * 0.5 * sz;
        const ashore = smooth(0.4, 0.5, hab), air = smooth(0.82, 0.92, hab);
        W += ashore * (mu * (0.55 * smooth(0.03, 0.12, O2) * Math.min(1, land * 3) + 0.25 * plants) - 0.7 * (1 - mu) - (land < 0.03 ? 1.2 : 0) - (O2 < 0.02 ? 0.8 : 0)) + air * (0.5 * Pt / (0.6 + Pt) * (1 - sz) * x[T.limbType] * 1.6 - 0.35);
        W += animal * (0.5 * x[T.nerve] + 0.35 * x[T.eyes] * light + 0.35 * x[T.limbs] * (0.4 + 0.6 * x[T.limbLen]) + 0.25 * x[T.armor] * clamp(nB / 60, 0, 1) - 0.3 * x[T.armor] * ashore * sz);
        W += animal * (br * O.mindF * (1.5 * x[T.nerve] * (0.25 + 0.5 * x[T.social] + 0.6 * x[T.hands] * ashore) * clamp(nB / 50, 0, 1.2)) - br * 0.62 + 0.3 * x[T.social] * x[T.nerve] + x[T.hands] * (0.42 * ashore * x[T.limbs] - 0.12));
        W -= (1 - animal) * (0.5 * br + 0.35 * x[T.nerve] + 0.2 * x[T.eyes] + 0.2 * x[T.limbs]);
        W += animal * x[T.carn] * (0.5 * clamp((nB - 12) / 40, 0, 1) - 0.12) + 0.22 * x[T.repair] - 0.16 * x[T.life] * (1 - sz) + 0.15 * x[T.brood] * (1 - sz) - 0.12 * x[T.brood] * sz;
        return W - crowd;
      };
      const KEY = [T.topt, T.photo, T.size, T.habitat, T.carn, T.oxy, T.limbType, T.stretch];
      const crowd = (x, self) => { let c = 0; for (const o of alive) { if (o === self) continue; let q = 0; for (const j of KEY) { const e = x[j] - o.x[j]; q += e * e; } c += o.share * Math.exp(-q * 14); } return c * 1.6; };
      // The place itself: what an embryo senses, and which form would serve each species best
      const hunters = alive.reduce((q, s) => q + (s.x[T.carn] > 0.6 && s.x[T.multi] > 0.5 ? s.share : 0), 0), sig = signals({ Tk, T0: O.T0, dT: O.dT, S, g: p.g, P: Pt, sub }); if (!H.sig || sig.some((v, i) => Math.abs(v - H.sig[i]) > 0.12)) { H.feel(sig); for (const s of alive) { const f = H.full(s.genome); s.x = f.x; s.net = f.net; } }
      const suits = (s) => { let bt = Tk, bd = 1e9; const to = O.T0 + O.dT * s.x[T.topt]; if (!sub) for (let b = 0; b < 24; b += 3) { const d = Math.abs(tb[b] / k - to); if (d < bd) { bd = d; bt = tb[b] / k; } } return optimum({ x: s.x, g: p.g, Tk: bt, S, P: Pt, sub, hunters, T0: O.T0, dT: O.dT, fly: s.x[T.habitat] > 0.86 && s.x[T.limbType] >= 0.62 || O.solvent === 'sky', swim: s.x[T.habitat] < 0.42 }); };
      const props = 6 * O.pace, effort = clamp(laws.mut * O.mut * (matter?.muta ?? 1), 0.02, 60);
      for (const s of alive) {
        s.opt = s.x[T.multi] > 0.45 ? suits(s) : null; s.sig = H.sig; const c = crowd(s.x, s) + 0, fit = (x) => env(x, c, s.nz) - (s.opt ? misfit(x, T.form, s.opt) : 0); s.W = fit(s.x);
        // An empty world is full of openings: bodies change fastest just after they first appear (adaptive radiation)
        const Ne = 2e3 * Math.pow(10, 3 * (1 - s.x[T.multi])), n = props * Math.pow(effort, 0.5) * (1.4 - 0.8 * s.x[T.repair]) * Math.min(3, dt / (6 * MYR)) * (s.x[T.multi] > 0.5 ? 2.5 + 4 * clamp(1 - alive.length / 70, 0, 1) : 1), np = Math.floor(n) + (r.chance(n % 1) ? 1 : 0);
        for (let i = 0; i < np; i++) {
          const donor = s.x[T.cell] < 0.45 && alive.length > 1 ? r.pick(alive).genome : null, [g, ti] = H.mutate(s.genome, r, donor);
          if (ti >= GENES) {                                                                 // a switch gene moved: many traits shift at once
            const f = H.full(g), W2 = fit(f.x); if (r.chance(1 - Math.pow(1 - kimura(clamp(W2 - s.W, -1, 1), Ne), 400))) { s.genome = g; s.x = f.x; s.net = f.net; s.W = W2; s.muts++; } continue;
          }
          const v = H.quick(g, ti, s.net), old = s.x[ti];
          if (v === old) { if (r.chance(0.5)) { s.genome = g; s.muts++; } continue; }       // silent: drifts
          s.x[ti] = v; const W2 = fit(s.x), sel = W2 - s.W;
          // thousands of copies of each mutation arise per step, so the chance that one sweeps is compounded
          const pf = 1 - Math.pow(1 - kimura(clamp(sel, -1, 1), Ne), 400);
          if (r.chance(pf)) { s.genome = g; s.W = W2; s.muts++; } else { s.x[ti] = old; H.quick(s.genome, ti, s.net); }
        }
      }
      // ecology: shares follow fitness; the unfit fade
      let Wm = 0, tot = 0; for (const s of alive) { s.share *= Math.exp(clamp(s.W * 0.9, -4, 4) * Math.min(1, dt / (5 * MYR)) * 0.35); tot += s.share; }
      // Only a slice of what grows can be passed up the food chain, so bodies that eat can never outweigh what feeds them
      let eat = 0; const eats = (s) => s.x[T.multi] > 0.5 && s.x[T.photo] < 0.5; for (const s of alive) if (eats(s)) eat += s.share; const lim = 0.3 * (tot - eat); if (eat > lim && lim > 0) { for (const s of alive) if (eats(s)) s.share *= lim / eat; tot += lim - eat; }
      for (const s of alive) { s.share /= tot || 1; Wm += s.share * s.W; s.peak = Math.max(s.peak, s.share); }
      // rare inventions
      if (!euk && alive.some((s) => s.x[T.oxy] > 0.4) && O2 > 2e-3 && r.chance(1 - Math.exp(-dG * 0.42 * O.pace * clamp(alive.length / 8, 0, 2)))) { euk = true; say(t, 'leap', O.normal ? 'One cell swallows another' : 'Two kinds of life fuse', 'Neither is digested. One becomes the engine of the other, and complex life is possible.', 0.9); }
      if (blow > 0.05) {
        const n0 = alive.length;
        for (const s of [...alive]) { const x = s.x, frail = 0.35 + 0.6 * smooth(0.4, 0.6, x[T.multi]) + 0.5 * x[T.size] * (x[T.multi] > 0.5 ? 1 : 0) - 0.4 * x[T.trange] - 0.25 * x[T.brood] - (cause === 'radiation' && x[T.habitat] < 0.4 ? 0.4 : 0); if (alive.length > 1 && r.chance(clamp(blow * frail * 1.25 - 0.05, 0, 0.97)) || blow >= 1 && r.chance(0.6)) kill(s, t, cause); }
        const lost = 1 - alive.length / n0; if (lost > 0.3 && n0 > 8) say(t, 'extinct', `Mass extinction`, `${Math.round(lost * 100)}% of species gone after ${cause}.`, lost);
        if (!alive.length) { life = false; say(t, 'sterile', 'All life ends', `The last cell dies after ${cause}.`, 1); }
      }
      const cap = euk ? (alive.some((s) => s.x[T.multi] > 0.5) ? 96 : 34) : 14, room = clamp(1 - alive.length / (cap * (0.35 + 0.65 * Math.min(1, biomass + 0.15))), 0, 1);
      for (const s of [...alive]) {
        if (s.share < 3e-4 || s.W < -3.2 || (alive.length > 3 && r.chance((0.05 + 0.12 * smooth(0.45, 0.6, s.x[T.multi])) * smooth(0.01, 0.0005, s.share) * dt / (7 * MYR)))) { if (alive.length > 1 || s.W < -4.2) { kill(s, t, 'outcompeted'); continue; } }
        if (alive.length < 110 && r.chance(clamp((0.03 + 0.55 * room) * Math.pow(s.share, 0.25) * (0.5 + 0.5 * s.x[T.multi]) * dt / (7 * MYR), 0, 0.6))) {
          let g = s.genome; const founder = 3 + r.int(8); for (let i = 0; i < founder; i++) [g] = H.mutate(g, r, null); const c = addSp(t, s, g); c.share = s.share * 0.3; s.share *= 0.7; c.name = r.chance(0.55) ? `${s.name.split(' ')[0]} ${r.pick(EPI)}` : latin(r);
        }
      }
      if (!alive.length && life) { life = false; say(t, 'sterile', 'All life ends', 'No niche was left to hide in.', 1); }
      if (life && !home) { if (r.chance(1 - Math.exp(-dG * 25))) { for (const s of [...alive]) kill(s, t, 'no water'); life = false; say(t, 'sterile', 'All life ends', O.solvent !== 'water' ? `No ${O.names.solvent} is left.` : cl.runaway ? 'The seas are gone.' : 'The last water froze or fled.', 1); } }
      // --- the living planet feeds back on its air ---
      const pg = alive.reduce((q, s) => q + s.share * smooth(0.45, 0.6, s.x[T.photo]), 0); let Wx = -9; for (const s of alive) Wx = Math.max(Wx, s.W);
      biomass = lerp(biomass, sub ? 0.01 : clamp((0.06 + 0.95 * pg * light / (0.3 + light)) * (euk ? 1 : 0.55) * smooth(-2.5, 0.2, Wx) * (liquid ? 1 - cl.ice * 0.85 : 0.3 * home), 0, 1.3), Math.min(1, dt / (15 * MYR)));
      const bury = (O.oxygenic ? 0.8 : 0) * pg * biomass * (landLife ? 1.5 : 1), sink = 0.10 * V * Math.pow(Math.max(0.2, radiogenic(age) / 1.0), 1.4), ox0 = gas.O2;
      gas.O2 = Math.max(1e-9, gas.O2 + dG * (bury - sink * smooth(0, 0.004, gas.O2 + 1e-4) - 1.55 * gas.O2 * (1 + 2 * smooth(0.25, 0.4, gas.O2))));
      if (gas.O2 > 5e-3 && !oxi) { oxi = true; say(t, 'oxygen', 'Oxygen floods the air', 'Waste from sunlight-eaters. Poison to most, power to a few.', 0.8); }
      gas.CH4 = lerp(gas.CH4, 2e-3 * biomass * Math.exp(-gas.O2 / 4e-3), 0.3);
      if (!landLife && alive.some((s) => s.x[T.habitat] > 0.5 && s.x[T.multi] > 0.5)) { landLife = true; say(t, 'leap', 'Life climbs ashore', 'The bare continents begin to change colour.', 0.7); }
      if (!everMulti && euk && alive.some((s) => s.x[T.multi] > 0.5)) { everMulti = true; say(t, 'leap', O.form === 'flesh' ? 'Cells hold together' : 'Units lock into bodies', 'The first bodies.', 0.8); }
      if (lastEye < 0 && alive.some((s) => s.x[T.multi] > 0.5 && s.x[T.eyes] > 0.55 && s.x[T.nerve] > 0.5)) { lastEye = t; say(t, 'leap', 'The first eyes', 'For the first time, someone sees the star.', 0.6); }
      // --- minds -----------------------------------------------------------------
      if (!civ || civ.over) {
        const m = alive.find((s) => s.x[T.multi] > 0.5 && s.x[T.photo] < 0.5 && O.mindF * s.x[T.brain] * s.x[T.nerve] > 0.5 && s.x[T.social] > 0.45 && s.x[T.hands] > 0.5 && s.x[T.habitat] > 0.42);
        if (m && t > (civ?.end ?? 0) && r.chance(1 - Math.exp(-dG * 1.6 * m.x[T.brain]))) { civ = civilisation(m, t, r, { gas, land, light, laws, end, S, p }); for (const e of civ.events) events.push(e); }
      }
      if (civ && !civ.over && t >= civ.end) { civ.over = true; if (civ.fate === 'extinct') { const s = species[civ.sp]; if (s.died === Infinity) kill(s, t, 'self-inflicted'); } }
    } else { biomass *= Math.exp(-dt / (2 * MYR)); gas.O2 *= Math.exp(-dG * 1.4 * (V + 0.1)); gas.CH4 *= Math.exp(-dG * 80); }
    if (step % 2 === 0 || events.length && events[events.length - 1].t === t) for (const s of alive) if (s.hist.length < 400) s.hist.push([t, s.share]);
    frames.push({ t, T: cl.T, Tmin: cl.Tmin, Tmax: cl.Tmax, ice: cl.ice, P: solid ? cl.P : 1000, N2: gas.N2, O2: gas.O2, CO2: gas.CO2, CH4: gas.CH4, H2: gas.H2, Ar: gas.Ar, H2O: cl.vap, ocean: liquid || cl.snowball || Tk < 273 ? oc : 0, water, albedo: cl.albedo, liquid, snowball: !!cl.snowball, runaway: !!cl.runaway, biomass, landBio: landLife ? biomass : 0, n: alive.length, L: st.L, S, heat: V, rot, locked, sub, home, bands: Float32Array.from(bands) });
    t += dt; step++;
    if (step % 60 === 0) progress(Math.min(0.99, Math.log(1 + t / GYR) / Math.log(1 + end / GYR)));
  }
  for (const s of alive) { if (t >= end * 0.999) { s.died = t; s.why = 'the star died'; } }
  if (life && t >= end * 0.99) say(t, 'sterile', 'All life ends', 'The star swells and the world is ash.', 1);
  for (const s of species) { delete s.net; delete s.opt; s.sig = Float32Array.from(s.sig || [0, 0, 0, 0]); }
  events.sort((a, b) => a.t - b.t);
  return { frames, events, species, civ, origins, luck, end: t, env: { sub: !!frames[Math.floor(frames.length / 2)]?.sub, g: p.g, P: frames.at(-1)?.P, ground: groundColor(matter, p, frames[Math.floor(frames.length / 2)], 4 * GYR) } };
}
let everMulti = false, lastEye = -1;
export function history(o) { everMulti = false; lastEye = -1; return simulateHistory(o); }

/** Knowledge compounds with people and energy; so do the ways to fail. Steps of 25 years. */
function civilisation(sp, t0, r, { gas, land, light, laws, p }) {
  const ev = [], track = [], x = sp.x, name = sp.name.split(' ')[0].replace(/(a|us|um|is|on|or)$/, '') + 'an';
  let pop = 1e4, tech = 0, y = 0, co2 = 0, worlds = 1, dyson = 0, fate = 'unknown', peak = 0, war = 0; const cunning = 0.6 + 0.8 * x[T.brain], bond = x[T.social], temper = x[T.carn];
  const K0 = 3e9 * p.r * p.r * Math.max(0.05, land) / 0.3 * clamp(light, 0.2, 1.4), seen = new Set(), say = (n, d, m) => { if (!seen.has(n)) { seen.add(n); ev.push({ t: t0 + y * YR, type: 'civ', n, x: d, mag: m }); } };
  say(`${name}s learn to speak`, 'Stories outlive the ones who tell them.', 0.7);
  while (y < 6e6) {
    const dt = tech < 0.2 ? 250 : tech < 3 ? 25 : 200; y += dt;
    const cap = K0 * (0.0015 + Math.min(tech, 1) ** 2 * 0.35 + clamp(tech - 1, 0, 1) * 2.2) * Math.exp(-co2 * 0.25) * worlds, gr = 0.012 * (1 - pop / cap);
    pop = Math.max(0, pop * Math.exp(clamp(gr * dt, -0.6, 0.6)));
    tech += dt * cunning * 1.6e-6 * Math.pow(pop / 1e6, 0.33) * (0.25 + tech * 1.6) * Math.exp(-0.12 * tech) * (war > 0 ? 0.4 : 1); war = Math.max(0, war - dt);
    if (tech > 0.12) say('Ideas start to last', 'What one of them learns, all of them can use. They begin to change the land on purpose.', 0.6);
    if (tech > 1) { say('Borrowed strength', 'They learn to make heat and matter do their work.', 0.7); }
    if (tech > 1 && tech < 2.4) co2 += dt * pop / 8e9 * 0.008; else co2 *= Math.exp(-dt / 4000);
    if (tech > 1.45) say('They split the atom', 'Now they can end themselves in an afternoon.', 0.9);
    if (tech > 1.6) say('They leave the ground', 'A handful of them see their whole world at once.', 0.8);
    if (tech > 2.6 && worlds === 1) { worlds = 1.6; say('A second home', 'Children are born under a different sky.', 0.9); }
    if (tech > 4) { dyson = clamp(dyson + dt / 20000 * (tech - 4), 0, 1); say('Mirrors around the star', 'They begin to gather all of its light.', 1); }
    if (tech > 6) { say('Ships for other stars', 'Slower than light, faster than extinction.', 1); fate = 'starfaring'; }
    const hot = clamp((tech - 1.4) * 2, 0, 1) * clamp(3 - tech, 0.02, 1), pw = 1 - Math.exp(-dt * (5e-4 + 2.6e-3 * hot) * (0.35 + temper) * (1.5 - bond));
    if (r.chance(pw) && tech > 0.3) { const sev = r.beta(1.1, 5) * (0.5 + hot); pop *= 1 - clamp(sev, 0, 0.995); tech *= 1 - 0.35 * sev; war = 80; if (sev > 0.45) ev.push({ t: t0 + y * YR, type: 'war', n: tech > 1.3 ? 'Nuclear war' : 'Great war', x: `${Math.round(clamp(sev, 0, 0.995) * 100)}% of them die.`, mag: sev }); }
    if (r.chance(1 - Math.exp(-dt * 3e-4))) { const sev = r.beta(1, 6) * (tech > 1.6 ? 0.4 : 1); pop *= 1 - sev; if (sev > 0.4) ev.push({ t: t0 + y * YR, type: 'war', n: 'Plague', x: `${Math.round(sev * 100)}% of them die.`, mag: sev }); }
    if (co2 > 1.2) { pop *= Math.exp(-dt / 400); if (co2 > 1.6) say('Their own heat', 'The harvests fail year after year.', 0.8); }
    const pw10 = pop * 100 * Math.pow(10, clamp(tech - 0.8, 0, 9) * 1.55), kard = Math.log10(Math.max(pw10, 1)) / 10 - 0.6; peak = Math.max(peak, kard); if (track.length < 3000 && (track.length < 400 || y % 2000 < dt)) track.push([y, pop, tech, kard, co2]);
    if (pop < 800) { fate = 'extinct'; ev.push({ t: t0 + y * YR, type: 'war', n: `The ${name}s are gone`, x: `After ${Math.round(y).toLocaleString('en-US')} years.`, mag: 1 }); break; }
    if (kard > 2.05 && tech > 6.5) { fate = 'ascended'; ev.push({ t: t0 + y * YR, type: 'civ', n: 'They outgrow their star', x: 'Nobody left behind can say where they went.', mag: 1 }); break; }
  }
  if (fate === 'unknown') fate = 'settled';
  return { sp: sp.id, name, start: t0, end: t0 + y * YR + (fate === 'starfaring' || fate === 'settled' ? 40 * MYR : 0), years: y, fate, peak, track, dyson, events: ev, over: false };
}
export function civAt(civ, t) {
  if (!civ || t < civ.start || t > civ.end) return null; const y = (t - civ.start) / YR, tr = civ.track; if (!tr.length) return null;
  let lo = 0, hi = tr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m][0] <= y) lo = m; else hi = m; } const q = tr[lo]; return { pop: q[1], tech: q[2], kard: q[3], co2: q[4], dyson: q[2] > 4 ? civ.dyson : 0 };
}
