// SYSTEM 20 - Genesis. Life starts with an anomaly: one odd event at one odd spot. The event is a bundle of numbers
// (energy, speed, reach, order, charge, field, depth, which elements it stirred). Everything about the life that follows,
// what it is built from, how it remembers and how it thinks, is worked out from those numbers and the local physics.
// Nothing is picked from a list of alien types. Carbon with a DNA-like tape wins most often because the numbers favour it.
import { Rng, hash2 } from '../core/rng.js';
import { clamp, smooth, lerp } from '../core/units.js';
import { Tape, Machine } from './dna.js';
import { NAMES_LONG } from '../physics/matter.js';

export const SOLVENTS = {   // media that flow, with the kelvin range where they do (in our chemistry), and how fast chemistry runs in them
  water: { n: 'water', lo: 258, hi: 395, T0: 250, dT: 130, k: 1, pace: 1 }, brine: { n: 'ammonia brine', lo: 176, hi: 262, T0: 170, dT: 100, k: 0.1, pace: 0.5 }, methane: { n: 'liquid methane', lo: 88, hi: 155, T0: 82, dT: 75, k: 0.02, pace: 0.25 },
  acid: { n: 'sulphuric acid mist', lo: 300, hi: 620, T0: 290, dT: 320, k: 0.03, pace: 0.7 }, scco2: { n: 'crushed carbon dioxide', lo: 306, hi: 760, T0: 300, dT: 440, k: 0.03, pace: 0.7 }, melt: { n: 'molten rock', lo: 1250, hi: 2600, T0: 1150, dT: 1400, k: 0.02, pace: 3 }, sky: { n: 'open sky', lo: 90, hi: 900, T0: 80, dT: 800, k: 0.012, pace: 0.6 },
};
// Bond energy (kJ/mol) of each element's own chains, or of its oxygen-bridged networks (o), and how many hands it has
const CHAIN = { 5: [293, 3], 6: [346, 4], 7: [167, 3], 13: [330, 3, 1], 14: [226, 4], 15: [201, 3], 16: [266, 2], 22: [380, 4, 1], 23: [340, 4, 1], 25: [290, 3, 1], 26: [300, 3, 1], 28: [260, 2, 1], 29: [240, 2, 1], 32: [188, 4], 33: [146, 3], 34: [172, 2], 42: [360, 5, 1], 50: [146, 4], 52: [138, 2], 74: [390, 5, 1] };
const MAG = new Set([26, 27, 28, 25, 24, 60, 62, 64, 66]), SEMI = new Set([14, 32, 5, 33, 34, 52, 50]), METAL = new Set([13, 22, 23, 29, 42, 74, 30, 47, 79]);

export function media({ solid, T, Tmin, Tmax, P, water, liquid, subOcean, CO2, icy }) {
  const m = {};
  if (liquid) m.water = clamp(water * 2, 0, 1);
  if (subOcean) { m.water = 0.12; m.brine = 0.25; }
  if (solid && icy && Tmin < 150 && Tmax > 90 && P > 0.25) m.methane = 0.6;
  if (solid && CO2 > 5 && T > 330 && T < 900) m.acid = 0.4;
  if (solid && CO2 > 74 && T > 306 && T < 760) m.scco2 = 1;
  if (solid && Tmax > 1300 && Tmax < 2600) m.melt = clamp((Tmax - 1300) / 300, 0, 1);
  if (!solid && T > 90 && T < 900) m.sky = 1;
  return m;
}
/** Total rate of spontaneous self-copying per Gyr, by medium */
export function sparkRate(m, Tk, lawFactor, luck) {
  const list = []; let sum = 0;
  for (const s in m) { const S = SOLVENTS[s], mid = (S.lo + S.hi) / 2, w = (S.hi - S.lo) / 2, fit = s === 'water' && m.brine ? 1 : Math.exp(-(((Tk - mid) / w) ** 2)), q = S.k * m[s] * fit * Math.max(lawFactor, s === 'water' ? 0 : 0.15) * luck; if (q > 0) { sum += q; list.push([q, s]); } }
  return { sum, list };
}
/** The odd event itself: independent draws, nudged by where it happens. */
export function rollAnomaly(r, { solvent, T, heat = 1, tide = 0, matter }) {
  const S = SOLVENTS[solvent], b = () => r.beta(1.4, 1.4);
  const a = { energy: b(), tempo: b(), reach: b(), order: clamp(b() + 0.15 * Math.min(1, tide), 0, 1), charge: b(), field: b() ** 1.6, depth: solvent === 'sky' ? 0 : b(), heat: clamp(b() + 0.1 * heat, 0, 1) };
  // It stirs up two elements. Common ones are likelier, but a rich vein of something rare can do it.
  const pick = () => { let best = 6, bv = -1; for (const z in CHAIN) { const ab = matter ? Math.max(matter.n[z], 1e-14) : 1e-5, v = Math.pow(ab, 0.12) * r.lognormal(1, 0.35); if (v > bv) { bv = v; best = +z; } } return best; };
  a.z1 = pick(); a.z2 = pick(); a.strange = matter ? r.chance(matter.share * matter.share) : false;
  // name it from its strongest numbers
  const where = a.depth > 0.66 ? 'deep in the rock' : a.depth > 0.33 ? 'on the bottom' : solvent === 'sky' ? 'high in the clouds' : 'at the surface', hits = [['bolt', a.charge * a.energy * (1.2 - a.depth)], ['blow', a.energy * a.reach], ['pulse', a.order * (1 - a.tempo) * 1.05], ['tide', a.order * a.tempo], ['spin', a.field * 0.95], ['seep', a.heat * (1 - a.energy) * a.depth * 1.3], ['freeze', (1 - a.heat) * (1 - a.energy) * 0.9]].sort((x, y) => y[1] - x[1])[0][0], el = NAMES_LONG[a.z1 - 1].toLowerCase();
  const size = ['a grain', 'a pebble', 'a pool', 'a valley', 'a whole coast'][Math.min(4, Math.floor(a.reach * 5))], beat = a.tempo < 0.25 ? 'in a blink' : a.tempo < 0.5 ? 'over days' : a.tempo < 0.75 ? 'over centuries' : 'over a million years';
  a.text = { bolt: `Lightning keeps striking ${el} ${where}, across ${size}`, blow: `A falling rock smashes ${el} into ${size} ${where}`, pulse: `Something ${where} ticks like a clock, washing ${el} back and forth over ${size}`, tide: `Tides drag ${el} over ${size} ${where}, ${beat}`, spin: `The magnetic field knots itself around ${size} of ${el} ${where}`, seep: `Hot ${el} leaks into ${size} ${where}, ${beat}`, freeze: `${S.n[0].toUpperCase() + S.n.slice(1)} freezes and thaws around ${size} of ${el}, ${beat}` }[hits] + (a.strange ? ', and the atoms are the strange kind.' : '.');
  return a;
}
/** Work out what kind of life that anomaly makes. */
export function rollOrigin(r, solvent, env, lawBases, seed) {
  const S = SOLVENTS[solvent], A = rollAnomaly(r, { ...env, solvent }), T = clamp(env.T, S.lo, S.hi), mt = env.matter;
  // 1. Scaffold: chains must be strong enough to last and weak enough to change at this temperature
  let z = 6, bv = -1; const ideal = Math.log(139);
  for (const k in CHAIN) {
    const [E, val, oxo] = CHAIN[k], tw = A.strange ? mt.table[k - 1].twin.bond : 1, kT = 8.314e-3 * T * (mt?.bond ?? 1), x = Math.log(E * tw / kT), abund = Math.pow(Math.max(mt ? mt.n[k] : 1e-5, 1e-13), 0.10);
    const fit = Math.exp(-(((x - ideal) / 0.8) ** 2)) * (val - 1) ** 1.3 * abund * (oxo && solvent === 'methane' ? 0.1 : 1) * (+k === A.z1 ? 2.1 : +k === A.z2 ? 1.5 : 1) * (+k === 14 && solvent === 'water' ? 0.25 : 1), v = fit * r.lognormal(1, 0.16); if (v > bv) { bv = v; z = +k; }
  }
  const dusty = solvent === 'sky' && A.charge > 0.55, el = NAMES_LONG[z - 1].toLowerCase(), oxo = CHAIN[z][2], val = CHAIN[z][1], carbon = z === 6 && !dusty;
  // 2. Memory: does it copy by template along a chain, or by settling back into a pattern?
  const polar = solvent === 'water' || solvent === 'brine' ? 1 : 0.35, tmpl = (carbon ? 2.4 : val >= 4 ? 0.7 : 0.3) * polar * (0.8 + 0.5 * A.order) + r.normal(0, 0.35), tape = !dusty && tmpl > 1.15, normal = tape && carbon && solvent === 'water' && r.chance(0.86);
  const bases = normal ? lawBases : [2, 4, 6, 8][clamp(Math.floor(1 + 1.6 * (A.order - 0.4) + r.normal(0, 0.8) + 0.5), 0, 3)];
  const carrier = MAG.has(z) ? 'spin' : SEMI.has(z) ? 'trapped charge' : METAL.has(z) ? 'current' : dusty ? 'charge' : A.field > 0.6 ? 'spin' : carbon ? 'shape' : 'bond angle', geo = A.reach < 0.2 ? 'knots' : A.order > 0.68 ? 'stacked sheets' : A.order > 0.42 ? 'long threads' : A.tempo < 0.35 ? 'swirling eddies' : 'loose clouds';
  const memory = normal ? 'paired letters on a double strand' : tape ? `${bases} letters strung on a ${el} ${oxo ? 'oxide ' : ''}backbone` : `${carrier} held in ${geo} of ${dusty ? 'charged dust' : el}`;
  // 3. Mind: a dynamical unit whose numbers come straight from the anomaly
  const signal = normal || (carbon && solvent !== 'sky' && A.field < 0.75) ? 'ions' : MAG.has(z) || A.field > 0.7 ? 'spin waves' : SEMI.has(z) || METAL.has(z) ? 'electrons' : A.order > 0.6 ? 'sound' : dusty ? 'sparks' : 'drifting chemicals';
  const lg = { ions: 1.1, 'spin waves': 3.2, electrons: 5, sound: 3, sparks: 4, 'drifting chemicals': -3 }[signal] + r.normal(0, 0.5), speed = 10 ** lg, size = 10 ** (normal ? r.normal(-4.8, 0.12) : -7 + 5 * A.reach + r.normal(0, 0.3));
  const K = { signal, speed, size, lively: clamp(1 - A.tempo * 0.8, 0.1, 1), edge: clamp(1 - Math.abs(A.order - 0.55) * 1.6 + r.normal(0, 0.12), 0, 1), reach: 0.15 + 0.85 * A.reach, plastic: clamp(0.3 + A.energy + r.normal(0, 0.2), 0.05, 1.6), rule: normal ? [1, -0.25, 0, 0] : [r.normal(0.5, 0.6), r.normal(0, 0.4), r.normal(0, 0.4), r.normal(0, 0.2)], unit: [r.range(0.01, 0.12), r.range(0.15, 0.28), r.range(-67, -48), r.range(1, 9)], beat: 10 ** (normal ? r.normal(1.1, 0.2) : clamp(lg - Math.log10(size) - 5.6, -4, 6)) };
  // Capacity to think at all: needs lively, near-critical units with signals quick enough to cross a body
  const cap = K.edge * smooth(-4, 0.5, lg) * smooth(-1.2, -3, Math.log10(size)) * (0.35 + 0.65 * K.lively), mindF = normal ? 1 : cap < 0.12 ? 0 : clamp(cap * 1.25, 0.15, 1.1);
  const step = size < 1e-6 ? `${(size * 1e9).toFixed(0)} nm` : size < 1e-3 ? `${(size * 1e6).toFixed(0)} µm` : `${(size * 1e3).toFixed(1)} mm`, v = speed > 3e3 ? `${(speed / 1e3).toFixed(0)} km/s` : speed > 0.1 ? `${speed.toFixed(speed < 10 ? 1 : 0)} m/s` : `${(speed * 1e3).toFixed(2)} mm/s`;
  const mind = mindF === 0 ? 'nothing here can think: signals are too slow or too messy' : `${signal} run at ${v} between nodes ${step} wide, ${K.reach > 0.7 ? 'reaching across the whole body' : K.reach > 0.35 ? 'mixing near and far' : 'mostly to neighbours'}, beating ${K.beat > 1 ? `${K.beat.toFixed(0)} times a second` : `once every ${(1 / K.beat).toFixed(0)} seconds`}`;
  const rigid = clamp(Math.log(CHAIN[z][0] / (8.314e-3 * T)) - 4.2 + (oxo ? 0.7 : 0), 0, 2), form = dusty ? 'plasma' : solvent === 'sky' ? 'floater' : carbon ? 'flesh' : rigid > 0.75 && A.order > 0.5 ? 'crystal' : A.order > 0.62 ? 'lattice' : A.reach > 0.3 ? 'fractal' : 'flesh';
  const body = dusty ? 'charged dust' : `${el}${oxo ? ' oxide' : ''}${A.strange ? ' (strange kind)' : ''}`;
  return {
    anomaly: A, z, solvent, normal, ca: !tape, hseed: hash2(seed, r.u32()), bases, mut: tape ? (normal ? 1 : r.lognormal(1.2, 0.25)) : r.lognormal(1.6, 0.3), mindF, form, hue: (z * 0.1618) % 1, kernel: K, shape: { states: 2 + Math.floor(A.charge * 3.99), steps: 6 + Math.floor(A.tempo * 14), lambda: lerp(0.35, 0.62, A.order) },
    T0: S.T0, dT: S.dT, oxygenic: carbon && solvent === 'water', pace: S.pace, frac: { k: r.range(1.55, 2.5), ax: r.range(-0.9, 0.9), ay: r.range(-0.9, 0.9), az: r.range(-0.9, 0.9), p: 2 + A.energy * 7, fold: Math.floor(A.order * 2.99) },
    names: { body, solvent: S.n, memory, mind, spark: A.text }, text: `${A.text} It becomes ${body} life in ${S.n}, remembering by ${memory}.`,
  };
}
export const makeHeredity = (o) => (o.ca ? new Machine(o.hseed, o.shape) : new Tape(o.hseed, o.bases));
