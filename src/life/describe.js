// Words for living things, derived from what they are.
import { T, GENES } from './dna.js';
export function kindOf(x, O) {
  const multi = x[T.multi] > 0.5 && x[T.cell] > 0.42, plant = x[T.photo] > 0.5, h = x[T.habitat];
  if (O.form === 'plasma') return 'Dust spiral'; if (!multi) return plant ? 'Light-eating microbe' : 'Microbe'; if (O.form === 'crystal') return 'Living crystal'; if (O.form === 'fractal') return 'Folded growth'; if (O.form === 'lattice') return 'Lattice body'; if (O.form === 'floater') return 'Sky floater';
  if (plant) return h > 0.42 ? 'Plant' : 'Water plant'; if (x[T.stretch] < 0.3) return h > 0.42 ? 'Round crawler' : 'Bell or star swimmer';
  return h < 0.42 ? (x[T.carn] > 0.6 ? 'Sea hunter' : 'Swimmer') : h > 0.86 && x[T.limbType] >= 0.62 ? 'Flyer' : x[T.hands] > 0.62 ? 'Upright walker' : x[T.carn] > 0.6 ? 'Land hunter' : x[T.limbs] < 0.2 ? 'Crawler' : 'Walker';
}
export const massText = (kg) => (kg < 1e-9 ? `${(kg * 1e15).toPrecision(2)} picograms` : kg < 1e-3 ? `${(kg * 1e6).toPrecision(2)} mg` : kg < 1 ? `${(kg * 1e3).toPrecision(2)} g` : kg < 1e3 ? `${kg.toPrecision(2)} kg` : `${(kg / 1e3).toPrecision(2)} tonnes`);
export const lenText = (m) => (m < 1e-4 ? `${(m * 1e6).toPrecision(2)} µm` : m < 0.01 ? `${(m * 1e3).toPrecision(2)} mm` : m < 1 ? `${(m * 100).toPrecision(2)} cm` : `${m.toPrecision(2)} m`);
export function bio(x, O, home) {
  const s = []; const multi = x[T.multi] > 0.5 && x[T.cell] > 0.42;
  s.push(x[T.photo] > 0.5 ? 'It lives on starlight.' : x[T.carn] > 0.6 ? 'It hunts.' : multi ? 'It grazes on what others make.' : 'It feeds on rock and leftovers.');
  s.push(`It does best at ${Math.round(O.T0 + O.dT * x[T.topt] - 273)} °C.`); if (multi && x[T.social] > 0.6) s.push('It lives in groups.'); if (x[T.armor] > 0.65) s.push('It is well armoured.'); if (multi && x[T.brain] > 0.7 && O.mindF > 0.4) s.push('It solves problems.'); if (x[T.repair] > 0.75) s.push('It copies its genes with great care.'); else if (x[T.repair] < 0.2) s.push('Its genes change fast.'); return s.join(' ');
}
