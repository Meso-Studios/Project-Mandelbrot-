// SYSTEM 1 - Law engine. Every constant of nature is a knob. The consequences (which atoms hold,
// which stars burn, whether carbon can be cooked) follow from scaling relations, not from a script.
import { G, C, HBAR, MP, ME, EV, KB, MSUN, clamp, smooth } from '../core/units.js';

export const LAW_DEFS = {
  // multipliers of our own universe's values
  G:      { g: 'Forces', n: 'Gravity', d: 1, lo: 1e-3, hi: 1e3, log: 1, u: '× ours', h: 'Newton’s constant. Strong gravity makes stars small, fierce and brief.' },
  alpha:  { g: 'Forces', n: 'Electromagnetism', d: 1, lo: 0.1, hi: 10, log: 1, u: '× 1/137', h: 'Fine-structure constant. Sets chemistry, light and the size of atoms.' },
  alphaS: { g: 'Forces', n: 'Strong force', d: 1, lo: 0.7, hi: 1.4, u: '× ours', h: 'Below 0.91 deuterium falls apart. Above 1.06 two protons can stick.' },
  weak:   { g: 'Forces', n: 'Weak force', d: 1, lo: 0.05, hi: 20, log: 1, u: '× ours', h: 'Sets when neutrons freeze out, and so how much helium the bang makes.' },
  c:      { g: 'Forces', n: 'Speed of light', d: 1, lo: 0.05, hi: 20, log: 1, u: '× ours', h: 'The speed limit. Lower it and black holes grow, stars dim.' },
  hbar:   { g: 'Forces', n: 'Quantum grain', d: 1, lo: 0.1, hi: 10, log: 1, u: '× ours', h: 'Planck’s constant. Bigger grain means bigger, softer atoms.' },
  me:     { g: 'Matter', n: 'Electron mass', d: 1, lo: 0.05, hi: 20, log: 1, u: '× ours', h: 'Heavy electrons shrink atoms and can be swallowed by protons.' },
  mq:     { g: 'Matter', n: 'Quark mass gap', d: 1, lo: 0.1, hi: 6, log: 1, u: '× ours', h: 'Why neutrons outweigh protons. Too small and hydrogen decays.' },
  strange:{ g: 'Matter', n: 'Strange atoms', d: 0.2, lo: 0, hi: 1, u: 'share', h: 'One atom in five is not like ours. Each universe rolls its own kinds.' },
  // cosmology
  H0:     { g: 'Expansion', n: 'Expansion rate', d: 67.4, lo: 10, hi: 300, log: 1, u: 'km/s/Mpc', h: 'How fast space stretches at scale factor 1.' },
  Om:     { g: 'Expansion', n: 'All matter', d: 0.315, lo: 0.01, hi: 4, u: 'Ωm', h: 'Too much and the universe falls back in.' },
  Ob:     { g: 'Expansion', n: 'Ordinary matter', d: 0.0493, lo: 0.001, hi: 0.5, u: 'Ωb', h: 'The part of matter made of atoms.' },
  OL:     { g: 'Expansion', n: 'Dark energy', d: 0.685, lo: -1, hi: 3, u: 'ΩΛ', h: 'Negative values always end in a crunch.' },
  w0:     { g: 'Expansion', n: 'Dark energy stiffness', d: -1, lo: -2, hi: -0.3, u: 'w₀', h: 'Below −1 the universe rips itself apart.' },
  wa:     { g: 'Expansion', n: 'Dark energy drift', d: 0, lo: -1.5, hi: 1.5, u: 'wₐ', h: 'How the stiffness changed over cosmic time.' },
  Tcmb:   { g: 'Expansion', n: 'Relic heat', d: 2.7255, lo: 0.3, hi: 30, log: 1, u: 'K', h: 'Temperature of the afterglow at scale factor 1.' },
  Neff:   { g: 'Expansion', n: 'Neutrino families', d: 3.046, lo: 0, hi: 12, u: '', h: 'More families, faster early expansion, more helium.' },
  s8:     { g: 'Seeds', n: 'Clumpiness', d: 0.811, lo: 0.02, hi: 4, log: 1, u: 'σ₈', h: 'Size of the first quantum ripples.' },
  ns:     { g: 'Seeds', n: 'Ripple tilt', d: 0.965, lo: 0.4, hi: 1.6, u: 'nₛ', h: 'Above 1 favours small lumps, below 1 favours large.' },
  wdm:    { g: 'Seeds', n: 'Dark matter mass', d: 1000, lo: 0.05, hi: 1000, log: 1, u: 'keV', h: 'Light particles stream freely and erase small galaxies.' },
  D:      { g: 'Space', n: 'Dimensions of space', d: 3, lo: 2, hi: 5, int: 1, u: '', h: 'Gravity weakens as 1/r^(D−1). Above 3, no orbit is stable.' },
  mut:    { g: 'Life', n: 'Mutation rate', d: 1, lo: 0.01, hi: 100, log: 1, u: '× ours', h: 'Copying errors per base per generation.' },
  abio:   { g: 'Life', n: 'Spark of life', d: 1, lo: 1e-4, hi: 1e4, log: 1, u: '× ours', h: 'How readily chemistry starts copying itself.' },
  bases:  { g: 'Life', n: 'Genetic letters', d: 4, lo: 2, hi: 8, int: 2, u: '', h: 'Size of the alphabet that heredity is written in.' },
  impact: { g: 'Life', n: 'Falling rocks', d: 1, lo: 0, hi: 50, u: '× ours', h: 'Asteroid and comet strike rate.' },
};
export const defaultLaws = () => Object.fromEntries(Object.entries(LAW_DEFS).map(([k, v]) => [k, v.d]));

/** Consequences of a set of laws, all relative to our own universe unless stated. */
export function deriveLaws(L) {
  const { G: g, alpha: al, alphaS: as, me, c, hbar: h } = L;
  const Lq = {};
  // Atomic scales: Bohr radius ħ/(mₑ c α), Rydberg α² mₑ c²
  Lq.bohr = h / (me * c * al);
  Lq.rydberg = al * al * me * c * c;
  Lq.rho = 1 / Lq.bohr ** 3;                           // density of ordinary solids
  Lq.Tchem = clamp(Lq.rydberg, 1e-4, 1e4);             // melting / boiling points follow bond energy
  // Characteristic stellar mass α_G^(-3/2) m_p (Chandrasekhar)
  const aG = g / (h * c);
  Lq.M0 = Math.pow(aG, -1.5);
  Lq.Mch = 1.44 * Lq.M0;
  Lq.Mmin = clamp(0.075 * Lq.M0 * Math.pow(al, 1.5) * Math.pow(me, -0.75) / as, 1e-6, 1e6);
  Lq.Mmax = clamp(150 * Lq.M0, 1e-4, 1e8);
  // Homology scalings with electron-scattering opacity (Adams 2008): L ∝ G⁴M³mₑ²/(ħ⁵α²)
  Lq.lum = g ** 4 * me * me / (h ** 5 * al * al);
  Lq.rad = g / (al * al * c * c);                      // core pinned at the Gamow temperature
  Lq.sigma = 1 / (h ** 3 * c * c);
  Lq.teff = Math.pow(Lq.lum / (Lq.rad ** 2 * Lq.sigma), 0.25);
  // Nuclear physics
  Lq.eps = clamp(1 + 6 * (as - 1), 0, 2.2);            // fusion yield from binding energy
  Lq.life = Lq.eps * c * c / Lq.lum;                   // main-sequence lifetime at fixed mass
  Lq.deuteron = smooth(0.89, 0.925, as);               // bound deuterium opens the p-p chain
  Lq.diproton = smooth(1.05, 1.08, as);                // bound diproton burns hydrogen in the bang
  Lq.dmnp = 2.05 * L.mq - 0.757 * al;                  // MeV, neutron minus proton
  Lq.hydrogen = smooth(-0.05, 0.12, Lq.dmnp - 0.511 * me * c * c);   // H stable against electron capture
  const hoyle = Math.hypot((as - 1) / 0.022, (al - 1) / 0.13, (L.mq - 1) / 0.45);
  Lq.carbon = 1 / (1 + hoyle ** 4);                    // triple-alpha through the Hoyle resonance
  Lq.Zmax = 92 * as * as / al;                         // fission limit Z²/A ∝ α_s²/α
  Lq.stars = Lq.deuteron * (Lq.Mmin < Lq.Mmax ? 1 : 0) * smooth(0.0, 0.3, Lq.eps);
  Lq.orbits = L.D <= 3 ? 1 : 0;                        // Ehrenfest 1917: no stable orbits for D > 3
  Lq.atoms = L.D <= 3 ? 1 : 0;
  Lq.chem = Lq.hydrogen * (1 - Lq.diproton) * Lq.atoms * smooth(6, 26, Lq.Zmax) * smooth(8, 3, al * 1.0);
  Lq.life0 = Lq.chem * Lq.stars * Lq.orbits * clamp(Lq.carbon * 1.05, 0, 1);
  return Lq;
}

/** SYSTEM 2 - Primordial nucleosynthesis: freeze-out of n/p, neutron decay, deuterium bottleneck. */
export function nucleosynthesis(L, d) {
  const gstar = 5.5 + 1.75 * L.Neff;
  const Tf = 0.741 * Math.cbrt(Math.sqrt(gstar / 10.75) * Math.sqrt(L.G) / (L.weak * L.weak));  // MeV
  let np = Math.exp(-d.dmnp / Tf);
  const Q = d.dmnp / (0.511 * L.me * L.c * L.c);
  const f = (q) => (q <= 1 ? 0 : Math.sqrt(q * q - 1) * (2 * q ** 4 - 9 * q * q - 8) / 60 + q * Math.log(q + Math.sqrt(q * q - 1)) / 4);
  const tau = Q > 1 ? 879.4 * f(1.293 / 0.511) / (f(Q) * L.weak * L.weak * (L.me * L.c * L.c) ** 5) : Infinity;
  const tD = 200 * Math.sqrt(10.75 / gstar) / Math.sqrt(L.G) / Math.max(0.05, d.deuteron) ** 2;
  if (Number.isFinite(tau)) np *= Math.exp(-tD / tau);
  let Y = clamp(2 * np / (1 + np), 0, 1) * smooth(0.02, 0.5, d.deuteron);
  const h = L.H0 / 100, eta10 = 273.9 * L.Ob * h * h;
  Y = clamp(Y + (Y > 0.01 ? 0.0096 * Math.log(Math.max(eta10, 1e-3) / 6.1) : 0), 0, 1);
  if (d.diproton > 0) Y = Y + (1 - Y) * d.diproton;
  const DH = 2.53e-5 * Math.pow(Math.max(eta10, 1e-3) / 6.1, -1.62) * d.deuteron;
  const Li = 4.7e-10 * Math.pow(Math.max(eta10, 1e-3) / 6.1, 2.1);
  return { Y, X: 1 - Y, DH, Li, tau, np, Tf, eta: eta10 * 1e-10 };
}

/** One-number habitability of a set of laws, with the reason when it fails. Used by the landscape map. */
export function verdict(L, cosmo) {
  const d = deriveLaws(L), why = [];
  if (!d.orbits) why.push('no stable orbits or atoms above 3 dimensions');
  if (d.hydrogen < 0.5) why.push('hydrogen collapses into neutrons');
  if (d.diproton > 0.5) why.push('all hydrogen burned in the first minutes');
  if (d.deuteron < 0.5) why.push('deuterium is unbound, so stars cannot start');
  if (d.carbon < 0.2) why.push('stars cannot make carbon');
  if (d.Mmin >= d.Mmax) why.push('no mass can shine as a star');
  const sunLife = 1e10 * d.life * Math.pow(1 / d.M0, 2) ** 0.5;
  const tl = clamp((Math.log10(Math.max(1e10 * d.life, 1)) - 7.5) / 2, 0, 1);
  if (tl < 0.3) why.push('stars burn out before life can begin');
  let grow = 1;
  if (cosmo) {
    grow = cosmo.structure;
    if (grow < 0.3) why.push('matter never clumps into galaxies');
    if (cosmo.tEnd < 2e9 * 3.15576e7) { grow *= 0.1; why.push('the universe ends too soon'); }
  }
  return { score: d.life0 * tl * grow, why, d, sunLife };
}
