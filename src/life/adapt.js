// SYSTEM 36 - Adaptation of form. Ten genes write the body's proportions. The world acts on them twice: at once, through
// signals that press on gene switches (regulation.js), and over ages, because bodies that suit the place leave more young.
import { clamp, smooth, lerp } from '../core/units.js';
export const Z = { load: 0, warm: 1, reach: 2, eye: 3, armor: 4, camo: 5, stream: 6, lung: 7, sail: 8, feel: 9 }, NZ = 10;
/** What form would do best for a species with traits x in this place */
export function optimum({ x, g, Tk, S, P, sub, hunters, T0, dT, fly, swim, dry }) {
  const load = clamp(Math.log2(g / 9.81) * 0.9, -1, 1) * (swim ? 0.15 : 1), cold = clamp(((T0 + dT * 0.42) - Tk) / (dT * 0.22), -1, 1), dim = sub ? -1 : clamp(0.55 - 0.9 * S / 1361, -0.3, 1);
  return [load, cold, clamp(-cold * 0.65 - load * 0.45, -1, 1), dim, clamp(hunters * 2.6 - 0.45, -0.5, 1), clamp(0.25 + hunters * 1.8, 0, 1), swim ? 1 : fly ? 0.7 : clamp(Math.log10(P + 0.01) * 0.5 - 0.3, -1, 0.8), clamp(-Math.log10(Math.max(P, 0.02)) * 0.8, -0.6, 1), clamp((fly ? 0.4 : -0.3) + Math.log10(Math.max(P, 0.05)) * 0.5 + Math.max(0, -cold) * 0.5, -1, 1), sub ? 1 : clamp(dim * 0.7, 0, 0.7)];
}
/** Cost of a body that does not suit the place. Enters fitness directly, so only mutations in real letters can fix it. */
const WT = [0.5, 0.4, 0.25, 0.45, 0.35, 0.25, 0.3, 0.2, 0.25, 0.2];
export function misfit(x, at, opt) { let s = 0; for (let i = 0; i < NZ; i++) { const d = (x[at + i] - 0.5) * 2.4 - opt[i]; s += WT[i] * d * d; } return s * 0.42; }
/** What the embryo can sense: heat, light, weight, air */
export const signals = ({ Tk, T0, dT, S, g, P, sub }) => [clamp((Tk - (T0 + dT * 0.42)) / (dT * 0.25), -1, 1), sub ? -1 : clamp(S / 1361 - 0.8, -1, 1), clamp(Math.log2(g / 9.81), -1, 1), clamp(Math.log10(P + 0.01), -1, 1)];
/** Why it looks the way it does, in plain words. Only says what is strong enough to see. */
export function reasons(z, env) {
  const o = []; if (!z) return o; const g = (env.g / 9.81).toFixed(1);
  if (z[0] > 0.35) o.push(`Thick, low limbs carry it under ${g} times Earth’s gravity.`); if (z[0] < -0.35) o.push(`Weak gravity, ${g} times Earth’s, lets it stand tall and thin.`);
  if (z[1] > 0.4) o.push('A round body and short limbs hold in heat.'); if (z[1] < -0.4) o.push('Long, bare limbs shed heat.');
  if (z[3] > 0.4) o.push('Large eyes drink in the weak starlight.'); if (z[3] < -0.6) o.push(env.sub ? 'No light ever reaches it, so its line lost its eyes.' : 'It finds its way without eyes worth the name.'); if (z[9] > 0.5) o.push('Long feelers read the dark by touch.');
  if (z[4] > 0.35) o.push('Hunters are common here, so it grew armour.'); if (z[5] > 0.5) o.push('Its skin has drifted toward the colours around it.');
  if (z[6] > 0.6) o.push('A smooth, long shape slips through the current.'); if (z[7] > 0.4) o.push('A deep chest pulls what it can from thin air.'); if (z[8] > 0.45) o.push('Broad sails work well in this thick or hot air.'); return o.slice(0, 5);
}
